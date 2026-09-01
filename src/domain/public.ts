/**
 * Astral — Unit C public-serving domain logic.
 *
 * Implements the minimal public-serving path (§5.8): direct VPS hosting + DNS
 * addressing + TLS-at-host. Custom domains map via DNS (A/CNAME) to the VPS;
 * TLS terminates at Astral itself (Let's Encrypt for public, self-signed for
 * intranet). Custom-domain config + TLS cert management are
 * security-configuration features, GUI-only per D4-CARVEOUT-SCOPE (§5.9) — they
 * have NO MCP tool. Astral surfaces the active domain + TLS status read-only
 * through `getPublicStatus()` (§5.9: `astral_get_public_status`). The Firmament
 * bridge is DEFERRED.
 *
 * The `getPublicStatus()` state machine (§5.8, §7.14):
 *   1. no domain, no TLS            -> unavailable (domain not configured)
 *   2. domain set, no TLS           -> unavailable (no cert issued)
 *   3. domain + TLS lets-encrypt   -> available
 *   4. domain + TLS self-signed    -> available
 *   5. TLS configured, cert expired -> unavailable (expired cert)
 */

/** The TLS termination modes Astral supports (§5.8). */
export type TlsMode = 'lets-encrypt' | 'self-signed';

/** A configured TLS certificate (§5.8). */
export interface TlsConfig {
  mode: TlsMode;
  /** ISO timestamp at which the certificate expires (optional). */
  certExpiresAt?: string;
}

/**
 * The TLS status of the public-serving path (§5.8, §7.14). Discriminated union:
 * `configured` when a valid cert is in place, `unavailable` otherwise.
 */
export type TlsStatus =
  | { state: 'configured'; mode: TlsMode }
  | { state: 'unavailable'; reason?: string };

/** The read-only public-serving status surfaced by `astral_get_public_status` (§5.9). */
export interface PublicStatus {
  /** The active custom domain, when configured (§5.8). */
  domain?: string;
  /** The TLS status of the public path (§5.8). */
  tlsStatus: TlsStatus;
  /** Whether the public-serving path is currently available (§7.14). */
  available: boolean;
  /** A human-readable reason when the path is unavailable (§7.14). */
  reason?: string;
}

/** Options for constructing a `PublicStore`. */
export interface PublicStoreOptions {
  /** The initial custom domain (validated on construction). */
  domain?: string;
  /** The initial TLS configuration. */
  tls?: TlsConfig;
}

/** Thrown when a custom domain is malformed (→ HTTP 400 on the config route). */
export class MalformedDomainError extends Error {
  constructor(message = 'Malformed domain') {
    super(message);
    this.name = 'MalformedDomainError';
  }
}

/** Thrown when a TLS mode is not a supported `TlsMode` (→ HTTP 400). */
export class InvalidTlsModeError extends Error {
  constructor(message = 'Invalid TLS mode') {
    super(message);
    this.name = 'InvalidTlsModeError';
  }
}

/** Thrown when a TLS config field (e.g. `certExpiresAt`) is malformed (→ HTTP 400). */
export class InvalidTlsConfigError extends Error {
  constructor(message = 'Invalid TLS config') {
    super(message);
    this.name = 'InvalidTlsConfigError';
  }
}

/**
 * The MCP-exposed public-serving tools (§5.9). Only the read-only status tool is
 * exposed; the security-configuration tools are GUI-only (D4 carve-out).
 */
export const MCP_PUBLIC_SERVING_TOOLS: readonly string[] = ['astral_get_public_status'];

/**
 * The security-configuration tools that are GUI-only and have NO MCP tool
 * (§5.9 D4-CARVEOUT-SCOPE, §7.8).
 */
export const GUI_ONLY_SECURITY_CONFIG_TOOLS: readonly string[] = [
  'astral_set_custom_domain',
  'astral_configure_tls',
  'astral_configure_bridge',
];

/**
 * In-memory store for the public-serving configuration (custom domain + TLS).
 * The config methods are GUI-only (§5.8); `getPublicStatus()` is the read-only
 * surface shared by both the GUI and MCP (§5.9).
 */
export class PublicStore {
  private domain?: string;
  private tls?: TlsConfig;

  constructor(options: PublicStoreOptions = {}) {
    if (options.domain !== undefined) {
      this.setCustomDomain(options.domain);
    }
    if (options.tls !== undefined) {
      this.configureTls(options.tls.mode, options.tls.certExpiresAt);
    }
  }

  /**
   * §5.8/§7.14 — report the read-only public-serving status. The path is
   * unavailable until a domain AND a valid (non-expired) TLS cert are in place.
   */
  getPublicStatus(): PublicStatus {
    if (this.domain === undefined) {
      return {
        tlsStatus: { state: 'unavailable', reason: 'domain not configured' },
        available: false,
        reason: 'domain not configured',
      };
    }
    if (this.tls === undefined) {
      return {
        domain: this.domain,
        tlsStatus: { state: 'unavailable', reason: 'no cert issued' },
        available: false,
        reason: 'no cert issued',
      };
    }
    if (this.tls.certExpiresAt !== undefined) {
      const t = new Date(this.tls.certExpiresAt).getTime();
      // H1 (§7.14) — a present-but-unparseable `certExpiresAt` must NOT report
      // the path as available: `new Date(...).getTime()` is `NaN` for an
      // invalid date, and `NaN < Date.now()` is `false`, which would otherwise
      // treat the cert as not-expired. Treat an unparseable expiry as
      // unavailable.
      if (Number.isNaN(t)) {
        return {
          domain: this.domain,
          tlsStatus: { state: 'unavailable', reason: 'invalid cert expiry' },
          available: false,
          reason: 'invalid cert expiry',
        };
      }
      if (t < Date.now()) {
        return {
          domain: this.domain,
          tlsStatus: { state: 'unavailable', reason: 'cert expired' },
          available: false,
          reason: 'cert expired',
        };
      }
    }
    return {
      domain: this.domain,
      tlsStatus: { state: 'configured', mode: this.tls.mode },
      available: true,
    };
  }

  /**
   * §5.8 — set the custom domain (GUI-only). Rejects malformed domains.
   *
   * H2 (§5.8) — the spec does not pin a domain grammar (S1), so a reasonable
   * one is enforced here: a domain must be a non-empty string of dot-separated
   * ASCII hostname labels. Rejected: control characters, whitespace (including
   * internal), `/` (path ambiguity), `:` (port), `..` / leading / trailing dot
   * (empty labels), single-label (no-dot) domains, `_`-prefixed or otherwise
   * non-alphanumeric labels, and non-ASCII (IDN) labels.
   */
  setCustomDomain(domain: string): PublicStatus {
    if (!isValidDomain(domain)) {
      throw new MalformedDomainError();
    }
    this.domain = domain.trim();
    return this.getPublicStatus();
  }

  /**
   * §5.8 — configure TLS (GUI-only). `mode` must be `lets-encrypt` or
   * `self-signed`; an optional `certExpiresAt` ISO timestamp is recorded.
   * H3 (§5.4.1) — an invalid mode throws a typed `InvalidTlsModeError`.
   * H1 (§7.14) — a non-string `certExpiresAt` is rejected with a typed
   * `InvalidTlsConfigError` rather than stored unvalidated.
   */
  configureTls(mode: TlsMode, certExpiresAt?: string): PublicStatus {
    if (mode !== 'lets-encrypt' && mode !== 'self-signed') {
      throw new InvalidTlsModeError();
    }
    if (certExpiresAt !== undefined && typeof certExpiresAt !== 'string') {
      throw new InvalidTlsConfigError();
    }
    this.tls = { mode, certExpiresAt };
    return this.getPublicStatus();
  }
}

/**
 * H2 (§5.8) — validate a custom-domain grammar. See `setCustomDomain` for the
 * policy. Returns true only for a well-formed multi-label ASCII hostname.
 */
function isValidDomain(domain: unknown): domain is string {
  if (typeof domain !== 'string') return false;
  const d = domain.trim();
  if (d.length === 0) return false;
  // Reject whitespace anywhere (including internal) and control characters.
  if (/\s/.test(d)) return false;
  for (const ch of d) {
    const code = ch.charCodeAt(0);
    if (code < 0x20 || code === 0x7f) return false;
  }
  // Reject path (`/`) and port (`:`) separators.
  if (d.includes('/') || d.includes(':')) return false;
  // Reject single-label (no-dot) domains.
  if (!d.includes('.')) return false;
  // Reject leading/trailing dot and empty labels (`..`).
  if (d.startsWith('.') || d.endsWith('.') || d.includes('..')) return false;
  // Each label must be a valid ASCII hostname label: alphanumeric, with
  // internal hyphens only (no leading/trailing hyphen, no `_`).
  for (const label of d.split('.')) {
    if (!/^[a-zA-Z0-9]([a-zA-Z0-9-]*[a-zA-Z0-9])?$/.test(label)) return false;
  }
  return true;
}
