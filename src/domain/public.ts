/**
 * Astral — Unit C/F public-serving domain logic.
 *
 * Hybrid TLS reference adapter (AR-06): native TLS-at-host (bound listener +
 * per-domain vault secret refs / ACME / self-signed / SNI) and trusted-proxy
 * mode (peer allowlist + required `X-Forwarded-Proto: https`). No plaintext
 * false assurance: bare `tls:true` without a real bound native listener is
 * refused with `tls-required`. Status is read-only, exposes no secret material,
 * and is available only with a real listener/policy proof.
 */
import { HostOriginError } from './types';

export { HostOriginError } from './types';

export type TlsMode = 'disabled' | 'native' | 'trusted-proxy';

export interface TlsDomainBinding {
  domain: string;
  certificateSecretRef?: string;
  acme?: boolean;
  selfSigned?: boolean;
  certExpiresAt?: string;
}

export interface TrustedProxyPolicy {
  peerAllowlist: string[];
  requiredForwardedProto: 'https';
  maxHops?: number;
  forwardedProtoHeaderMaxBytes?: number;
}

export interface TlsConfig {
  mode: TlsMode;
  listenerBound?: boolean;
  tls?: boolean;
  domainBindings?: TlsDomainBinding[];
  hstsMaxAgeSec?: number;
  trustedProxy?: TrustedProxyPolicy;
  acme?: { enabled?: boolean; accountSecretRef?: string };
}

export interface TlsDomainStatus {
  domain: string;
  certificateRef?: string;
  state: 'active' | 'pending' | 'expired' | 'failed';
  expiresAt?: number;
  refusal?: string;
}

export interface TlsStatus {
  mode: TlsMode;
  active: boolean;
  listenerBound: boolean;
  domains: TlsDomainStatus[];
  lastErrorRefusal?: string;
}

/** Read-only public-serving status surfaced by `astral_get_public_status`. */
export interface PublicStatus {
  publicHost?: string;
  domain?: string;
  available: boolean;
  tlsStatus: TlsStatus;
  reason?: string;
  lastErrorRefusal?: string;
}

export interface PublicStoreOptions {
  domain?: string;
  tls?: TlsConfig;
  publicHost?: string;
}

export class MalformedDomainError extends Error {
  readonly reason = 'config-invalid';
  constructor(message = 'Malformed domain') {
    super(message);
    this.name = 'MalformedDomainError';
  }
}

export class InvalidTlsModeError extends Error {
  readonly reason = 'config-invalid';
  constructor(message = 'Invalid TLS mode') {
    super(message);
    this.name = 'InvalidTlsModeError';
  }
}

export class InvalidTlsConfigError extends Error {
  readonly reason: string;
  constructor(message = 'Invalid TLS config', reason = 'config-invalid') {
    super(message);
    this.name = 'InvalidTlsConfigError';
    this.reason = reason;
  }
}

export class TlsRequiredError extends Error {
  readonly reason = 'tls-required';
  constructor(message = 'TLS required: no plaintext fallback') {
    super(message);
    this.name = 'TlsRequiredError';
  }
}

export class TrustedProxyRefusedError extends Error {
  readonly reason = 'trusted-proxy-refused';
  constructor(message = 'Trusted proxy request refused') {
    super(message);
    this.name = 'TrustedProxyRefusedError';
  }
}

export const MCP_PUBLIC_SERVING_TOOLS: readonly string[] = ['astral_get_public_status'];

export const GUI_ONLY_SECURITY_CONFIG_TOOLS: readonly string[] = [
  'astral_set_custom_domain',
  'astral_configure_tls',
  'astral_configure_bridge',
  'astral_configure_offline_cache',
];

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function isValidDomain(domain: unknown): domain is string {
  if (typeof domain !== 'string') return false;
  const d = domain.trim();
  if (d.length === 0 || d !== domain) return false;
  if (/\s/.test(d)) return false;
  for (const ch of d) {
    const code = ch.charCodeAt(0);
    if (code < 0x20 || code === 0x7f) return false;
  }
  if (d.includes('/') || d.includes(':') || !d.includes('.')) return false;
  if (d.startsWith('.') || d.endsWith('.') || d.includes('..')) return false;
  for (const label of d.split('.')) {
    if (!/^[a-zA-Z0-9]([a-zA-Z0-9-]*[a-zA-Z0-9])?$/.test(label)) return false;
  }
  return true;
}

function isVaultRef(value: unknown): value is string {
  return typeof value === 'string' && /^vault:\/\/[A-Za-z0-9._/-]+$/.test(value);
}

function parseIpv4(ip: string): number[] | null {
  const parts = ip.split('.');
  if (parts.length !== 4) return null;
  const nums: number[] = [];
  for (const p of parts) {
    if (!/^\d{1,3}$/.test(p)) return null;
    const n = Number(p);
    if (n < 0 || n > 255) return null;
    nums.push(n);
  }
  return nums;
}

function ipv4ToInt(ip: number[]): number {
  return ((ip[0] << 24) | (ip[1] << 16) | (ip[2] << 8) | ip[3]) >>> 0;
}

function cidrMatches(ip: string, cidr: string): boolean {
  const [network, prefixStr] = cidr.split('/');
  const ipParts = parseIpv4(ip);
  const netParts = parseIpv4(network);
  if (!ipParts || !netParts) return false;
  const prefix = prefixStr === undefined ? 32 : Number(prefixStr);
  if (!Number.isInteger(prefix) || prefix < 0 || prefix > 32) return false;
  if (prefix === 0) return true;
  const mask = (0xffffffff << (32 - prefix)) >>> 0;
  return (ipv4ToInt(ipParts) & mask) === (ipv4ToInt(netParts) & mask);
}

export function validateTrustedProxyPolicy(policy: unknown): TrustedProxyPolicy {
  if (!isPlainObject(policy)) {
    throw new TrustedProxyRefusedError('Trusted proxy policy missing');
  }
  const allowlist = policy.peerAllowlist;
  if (!Array.isArray(allowlist) || allowlist.length === 0 || allowlist.length > 64) {
    throw new TrustedProxyRefusedError('Invalid trusted proxy allowlist');
  }
  for (const entry of allowlist) {
    if (typeof entry !== 'string' || entry.length === 0) {
      throw new TrustedProxyRefusedError('Invalid trusted proxy allowlist entry');
    }
    const [net, prefixStr] = entry.split('/');
    const parts = parseIpv4(net);
    if (!parts) throw new TrustedProxyRefusedError('Invalid trusted proxy CIDR');
    if (prefixStr !== undefined) {
      const prefix = Number(prefixStr);
      if (!Number.isInteger(prefix) || prefix < 0 || prefix > 32) {
        throw new TrustedProxyRefusedError('Invalid trusted proxy CIDR');
      }
    }
  }
  if (policy.requiredForwardedProto !== 'https') {
    throw new TrustedProxyRefusedError('Required forwarded proto must be https');
  }
  const maxHops = policy.maxHops;
  if (maxHops !== undefined) {
    if (!Number.isInteger(maxHops) || (maxHops as number) < 1 || (maxHops as number) > 8) {
      throw new TrustedProxyRefusedError('Invalid trusted proxy maxHops');
    }
  }
  const maxBytes = policy.forwardedProtoHeaderMaxBytes;
  if (maxBytes !== undefined) {
    if (!Number.isInteger(maxBytes) || (maxBytes as number) < 1 || (maxBytes as number) > 64) {
      throw new TrustedProxyRefusedError('Invalid forwarded proto header max bytes');
    }
  }
  return {
    peerAllowlist: [...(allowlist as string[])],
    requiredForwardedProto: 'https',
    ...(maxHops !== undefined ? { maxHops: maxHops as number } : {}),
    ...(maxBytes !== undefined ? { forwardedProtoHeaderMaxBytes: maxBytes as number } : {}),
  };
}

export interface TrustedProxyRequestInput {
  peerAddress: string;
  forwardedProto?: string;
  host?: string;
  origin?: string;
}

export function validateTrustedProxyRequest(
  policy: TrustedProxyPolicy,
  req: TrustedProxyRequestInput,
): void {
  if (!isPlainObject(req)) {
    throw new TrustedProxyRefusedError();
  }
  const checked = validateTrustedProxyPolicy(policy);
  const peer = req.peerAddress;
  if (typeof peer !== 'string' || !parseIpv4(peer)) {
    throw new TrustedProxyRefusedError('Invalid peer address');
  }
  if (!checked.peerAllowlist.some((cidr) => cidrMatches(peer, cidr))) {
    throw new TrustedProxyRefusedError('Peer not in trusted proxy allowlist');
  }
  const proto = req.forwardedProto;
  const maxBytes = checked.forwardedProtoHeaderMaxBytes ?? 64;
  if (
    typeof proto !== 'string' ||
    proto !== 'https' ||
    Buffer.byteLength(proto, 'utf8') > maxBytes
  ) {
    throw new TrustedProxyRefusedError('Required X-Forwarded-Proto: https missing or invalid');
  }
  if (req.host !== undefined || req.origin !== undefined) {
    if (req.host === undefined || req.origin === undefined) {
      throw new HostOriginError('Host and Origin required together');
    }
    let originUrl: URL;
    try {
      originUrl = new URL(req.origin);
    } catch {
      throw new HostOriginError('Malformed Origin');
    }
    const hostValue = req.host.toLowerCase();
    const originHost = originUrl.host.toLowerCase();
    if (originUrl.protocol !== 'https:' || originHost !== hostValue) {
      throw new HostOriginError('Host/Origin mismatch');
    }
  }
}

export class PublicStore {
  private domain?: string;
  private tls?: TlsConfig;
  private publicHost?: string;

  constructor(options: PublicStoreOptions = {}) {
    this.publicHost = options.publicHost;
    if (options.domain !== undefined) {
      this.setCustomDomain(options.domain);
    }
    if (options.tls !== undefined) {
      this.configureTls(options.tls);
    }
  }

  setPublicHost(publicHost: string): void {
    this.publicHost = publicHost;
  }

  getPublicStatus(): PublicStatus {
    const mode: TlsMode = this.tls?.mode ?? 'disabled';
    let domains: TlsDomainStatus[] = [];
    let active = false;
    let reason: string | undefined;
    let lastErrorRefusal: string | undefined;
    let listenerBound = false;

    if (mode === 'native' && this.tls) {
      listenerBound = this.tls.listenerBound === true;
      for (const binding of this.tls.domainBindings ?? []) {
        let state: TlsDomainStatus['state'] = 'active';
        let expiresAt: number | undefined;
        let refusal: string | undefined;
        if (binding.certExpiresAt !== undefined) {
          const t = new Date(binding.certExpiresAt).getTime();
          if (Number.isNaN(t)) {
            state = 'failed';
            refusal = 'invalid cert expiry';
            lastErrorRefusal = 'invalid cert expiry';
            reason = 'invalid cert expiry';
          } else {
            expiresAt = t;
            if (t < Date.now()) {
              state = 'expired';
              refusal = 'cert expired';
              lastErrorRefusal = 'tls-certificate-unavailable';
              if (!reason) reason = 'cert expired';
            }
          }
        }
        domains.push({
          domain: binding.domain,
          ...(binding.certificateSecretRef
            ? { certificateRef: binding.certificateSecretRef }
            : {}),
          state,
          ...(expiresAt !== undefined ? { expiresAt } : {}),
          ...(refusal ? { refusal } : {}),
        });
      }
      active =
        listenerBound &&
        domains.length > 0 &&
        domains.every((d) => d.state === 'active');
      if (!listenerBound && !reason) reason = 'tls-required';
    } else if (mode === 'trusted-proxy' && this.tls) {
      listenerBound = false;
      active = this.tls.trustedProxy !== undefined;
      if (!active) {
        reason = 'trusted-proxy-refused';
        lastErrorRefusal = 'trusted-proxy-refused';
      }
    } else {
      listenerBound = false;
      active = false;
    }

    const domain =
      this.domain ??
      (domains.length > 0 ? domains[0].domain : undefined);

    const tlsStatus: TlsStatus = {
      mode,
      active,
      listenerBound,
      domains,
      ...(lastErrorRefusal ? { lastErrorRefusal } : {}),
    };

    return {
      ...(this.publicHost ? { publicHost: this.publicHost } : {}),
      ...(domain ? { domain } : {}),
      available: active,
      tlsStatus,
      ...(reason ? { reason } : {}),
      ...(lastErrorRefusal ? { lastErrorRefusal } : {}),
    };
  }

  setCustomDomain(domain: string): PublicStatus {
    if (!isValidDomain(domain)) {
      throw new MalformedDomainError();
    }
    this.domain = domain.trim();
    return this.getPublicStatus();
  }

  configureTls(config: TlsConfig): PublicStatus {
    if (!isPlainObject(config)) {
      throw new InvalidTlsModeError();
    }
    const mode = (config as { mode?: unknown }).mode;
    if (mode !== 'disabled' && mode !== 'native' && mode !== 'trusted-proxy') {
      throw new InvalidTlsModeError();
    }
    const raw = config as unknown as Record<string, unknown>;
    if (raw.tls === true && !(mode === 'native' && raw.listenerBound === true)) {
      throw new TlsRequiredError();
    }

    if (mode === 'disabled') {
      this.tls = { mode: 'disabled' };
      return this.getPublicStatus();
    }

    if (mode === 'trusted-proxy') {
      if (raw.listenerBound === true) {
        throw new TrustedProxyRefusedError(
          'Trusted proxy mode must not expose a direct plaintext listener',
        );
      }
      if (raw.trustedProxy === undefined) {
        throw new TrustedProxyRefusedError('Trusted proxy policy missing');
      }
      const trustedProxy = validateTrustedProxyPolicy(raw.trustedProxy);
      this.tls = { mode: 'trusted-proxy', trustedProxy };
      return this.getPublicStatus();
    }

    // native
    if (raw.listenerBound !== true) {
      throw new TlsRequiredError('Native TLS requires a bound TLS listener');
    }
    const bindingsRaw = raw.domainBindings;
    if (!Array.isArray(bindingsRaw) || bindingsRaw.length === 0 || bindingsRaw.length > 64) {
      throw new InvalidTlsConfigError('Native TLS requires 1..64 domain bindings');
    }
    const seen = new Set<string>();
    const bindings: TlsDomainBinding[] = [];
    for (const bindingRaw of bindingsRaw) {
      if (!isPlainObject(bindingRaw)) {
        throw new InvalidTlsConfigError('Malformed TLS domain binding');
      }
      const domain = bindingRaw.domain;
      if (!isValidDomain(domain)) {
        throw new InvalidTlsConfigError('Invalid TLS domain');
      }
      const key = domain.toLowerCase();
      if (seen.has(key)) {
        throw new InvalidTlsConfigError('Duplicate TLS domain', 'tls-domain-conflict');
      }
      seen.add(key);

      const secretFields = [
        'certificate',
        'certificatePem',
        'privateKey',
        'privateKeyPem',
        'key',
        'cert',
        'private_key',
      ];
      for (const field of secretFields) {
        if (field in bindingRaw && (bindingRaw as Record<string, unknown>)[field] !== undefined) {
          throw new InvalidTlsConfigError(
            'Inline certificate/key material is refused (vault references only)',
            'secret-ref-refused',
          );
        }
      }
      const secretRef = bindingRaw.certificateSecretRef;
      if (secretRef !== undefined) {
        if (!isVaultRef(secretRef)) {
          throw new InvalidTlsConfigError(
            'Certificate secret reference is invalid',
            'secret-ref-refused',
          );
        }
      }
      const selfSigned = bindingRaw.selfSigned === true;
      const acme = bindingRaw.acme === true;
      if (secretRef === undefined && !selfSigned && !acme) {
        throw new InvalidTlsConfigError(
          'TLS binding requires a vault secret ref, ACME, or self-signed credential',
          'tls-certificate-unavailable',
        );
      }
      const expiresRaw = bindingRaw.certExpiresAt;
      if (expiresRaw !== undefined && typeof expiresRaw !== 'string') {
        throw new InvalidTlsConfigError('certExpiresAt must be a string');
      }
      bindings.push({
        domain,
        ...(secretRef !== undefined ? { certificateSecretRef: secretRef as string } : {}),
        ...(selfSigned ? { selfSigned: true } : {}),
        ...(acme ? { acme: true } : {}),
        ...(expiresRaw !== undefined ? { certExpiresAt: expiresRaw } : {}),
      });
    }
    const acmeRaw = raw.acme;
    if (acmeRaw !== undefined) {
      if (!isPlainObject(acmeRaw)) {
        throw new InvalidTlsConfigError('Malformed ACME configuration');
      }
      if (
        acmeRaw.accountSecretRef !== undefined &&
        !isVaultRef(acmeRaw.accountSecretRef)
      ) {
        throw new InvalidTlsConfigError(
          'ACME account secret reference is invalid',
          'secret-ref-refused',
        );
      }
    }
    this.tls = {
      mode: 'native',
      listenerBound: true,
      domainBindings: bindings,
      ...(acmeRaw !== undefined
        ? {
            acme: {
              ...(acmeRaw as Record<string, unknown>),
            } as TlsConfig['acme'],
          }
        : {}),
      ...(typeof raw.hstsMaxAgeSec === 'number' ? { hstsMaxAgeSec: raw.hstsMaxAgeSec } : {}),
    };
    return this.getPublicStatus();
  }
}
