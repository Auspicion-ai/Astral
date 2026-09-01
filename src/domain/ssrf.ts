/**
 * Astral — Unit B SSRF protection (§7.5).
 *
 * A served unit or asset must not trigger a server-side fetch to an
 * internal/private address (localhost, loopback, metadata endpoints, private
 * ranges, IPv6 loopback); such fetches are blocked.
 *
 * Hostnames are normalized to canonical form before the range checks so that
 * decimal/hex/octal IPv4 encodings, IPv4-mapped IPv6, full IPv6 loopback, and
 * trailing-dot FQDNs cannot bypass the blocklist.
 */

/** §7.5 — a URL or content reference targets an internal/private address. */
export class SsrfBlockedError extends Error {
  constructor(message = 'SSRF blocked: internal/private address') {
    super(message);
    this.name = 'SsrfBlockedError';
  }
}

/** §7.5 — reject a URL that resolves to an internal/private address. */
export function assertSafeUrl(url: string): void {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new SsrfBlockedError('Invalid URL');
  }
  const host = parsed.hostname.toLowerCase().replace(/\.$/, ''); // strip trailing dot
  if (host === 'localhost') throw new SsrfBlockedError();
  if (host.includes(':')) {
    // IPv6 (or IPv4-mapped IPv6).
    const expanded = expandIpv6(host);
    if (expanded === null) throw new SsrfBlockedError('Invalid IPv6 address');
    const mapped = ipv4FromExpanded(expanded);
    if (mapped !== null) {
      assertSafeIpv4(mapped);
      return;
    }
    if (isIpv6Loopback(expanded)) throw new SsrfBlockedError();
    if (isIpv6LinkLocal(expanded) || isIpv6Ula(expanded)) throw new SsrfBlockedError();
    return;
  }
  const ipv4 = parseIpv4(host);
  if (ipv4 !== null) {
    assertSafeIpv4(ipv4);
  }
}

/** §7.5 — reject content that references an internal/private address. */
export function assertSafeContent(html: string): void {
  // Matches src/href attributes with quoted, unquoted, or protocol-relative
  // values (e.g. `src=http://x`, `href=//169.254.169.254/`).
  const re = /(?:src|href)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi;
  let match: RegExpExecArray | null;
  while ((match = re.exec(html)) !== null) {
    const value = match[1] ?? match[2] ?? match[3];
    if (!value) continue;
    const candidate = /^\/\//.test(value) ? 'http:' + value : value;
    if (/^https?:\/\//i.test(candidate)) {
      assertSafeUrl(candidate);
    }
  }
}

/** Reject an IPv4 address that is loopback, metadata, or private. */
function assertSafeIpv4(ipv4: number[]): void {
  const [a, b, c, d] = ipv4;
  // Loopback 127.0.0.0/8.
  if (a === 127) throw new SsrfBlockedError();
  // Cloud metadata endpoint (and link-local 169.254.0.0/16).
  if (a === 169 && b === 254) throw new SsrfBlockedError();
  // Private 10.0.0.0/8.
  if (a === 10) throw new SsrfBlockedError();
  // Private 192.168.0.0/16.
  if (a === 192 && b === 168) throw new SsrfBlockedError();
  // Private 172.16.0.0/12.
  if (a === 172 && b >= 16 && b <= 31) throw new SsrfBlockedError();
  // 0.0.0.0/8 (unspecified) and 100.64.0.0/10 (CGNAT) are not routable publicly.
  if (a === 0) throw new SsrfBlockedError();
  if (a === 100 && b >= 64 && b <= 127) throw new SsrfBlockedError();
  void c;
  void d;
}

/**
 * Parse an IPv4 hostname, handling decimal/hex/octal encodings and shorthand
 * forms (e.g. `2130706433`, `0x7f000001`, `0177.0.0.1`, `127.1`). Returns the
 * four octets, or null if the host is not a valid IPv4 address.
 */
function parseIpv4(host: string): number[] | null {
  const parts = host.split('.');
  if (parts.length > 4) return null;
  const values: number[] = [];
  for (let i = 0; i < parts.length; i++) {
    const v = parseIpv4Part(parts[i]);
    if (v === null) return null;
    // The last part may hold the remaining bits when fewer than 4 parts.
    const maxBits = i === parts.length - 1 ? 32 - 8 * (parts.length - 1) : 8;
    if (v >= 1 << maxBits) return null;
    values.push(v);
  }
  // Expand shorthand: `127.1` -> `127.0.0.1`.
  const out = [0, 0, 0, 0];
  for (let i = 0; i < values.length; i++) {
    out[4 - values.length + i] = values[i];
  }
  return out;
}

/** Parse a single IPv4 part as decimal, hex (`0x`), or octal (leading `0`). */
function parseIpv4Part(s: string): number | null {
  if (!/^[0-9a-fA-FxX]+$/.test(s)) return null;
  if (/^0x/i.test(s)) {
    const v = parseInt(s.slice(2), 16);
    return Number.isNaN(v) ? null : v;
  }
  if (/^0[0-7]+$/.test(s)) {
    const v = parseInt(s, 8);
    return Number.isNaN(v) ? null : v;
  }
  if (/^[0-9]+$/.test(s)) {
    const v = parseInt(s, 10);
    return Number.isNaN(v) ? null : v;
  }
  return null;
}

/** Extract the IPv4 from an expanded IPv4-mapped IPv6, or null if not mapped. */
function ipv4FromExpanded(expanded: string): number[] | null {
  const groups = expanded.split(':');
  if (groups.length !== 8) return null;
  const prefix = groups.slice(0, 5);
  if (!prefix.every((g) => g === '0000') || groups[5] !== 'ffff') return null;
  const hi = parseInt(groups[6], 16);
  const lo = parseInt(groups[7], 16);
  return [(hi >> 8) & 0xff, hi & 0xff, (lo >> 8) & 0xff, lo & 0xff];
}

/** Expand an IPv6 literal to 8 groups of 4 hex digits, or null if invalid. */
function expandIpv6(host: string): string | null {
  let h = host;
  if (h.startsWith('[') && h.endsWith(']')) h = h.slice(1, -1);
  // Handle an IPv4 tail (e.g. `::ffff:127.0.0.1`).
  const ipv4Tail = /^(.*):(\d+\.\d+\.\d+\.\d+)$/.exec(h);
  if (ipv4Tail) {
    const [a, b, c, d] = ipv4Tail[2].split('.').map(Number);
    const hi = ((a << 8) | b).toString(16).padStart(4, '0');
    const lo = ((c << 8) | d).toString(16).padStart(4, '0');
    h = ipv4Tail[1] + ':' + hi + ':' + lo;
  }
  const doubleColon = h.indexOf('::');
  let groups: string[];
  if (doubleColon !== -1) {
    const left = h.slice(0, doubleColon).split(':').filter(Boolean);
    const right = h.slice(doubleColon + 2).split(':').filter(Boolean);
    const missing = 8 - left.length - right.length;
    if (missing < 1) return null;
    groups = [...left, ...Array(missing).fill('0'), ...right];
  } else {
    groups = h.split(':');
  }
  if (groups.length !== 8) return null;
  if (!groups.every((g) => /^[0-9a-fA-F]{1,4}$/.test(g))) return null;
  return groups.map((g) => g.padStart(4, '0').toLowerCase()).join(':');
}

/** True when an expanded IPv6 is the loopback `::1`. */
function isIpv6Loopback(expanded: string): boolean {
  return expanded === '0000:0000:0000:0000:0000:0000:0000:0001';
}

/** True when an expanded IPv6 is link-local (`fe80::/10`). */
function isIpv6LinkLocal(expanded: string): boolean {
  const first = parseInt(expanded.slice(0, 4), 16);
  return (first & 0xffc0) === 0xfe80;
}

/** True when an expanded IPv6 is a unique-local address (`fc00::/7`). */
function isIpv6Ula(expanded: string): boolean {
  const first = parseInt(expanded.slice(0, 4), 16);
  return (first & 0xfe00) === 0xfc00;
}
