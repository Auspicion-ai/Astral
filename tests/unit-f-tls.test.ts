import { describe, it, expect } from 'vitest';
import {
  GUI_ONLY_SECURITY_CONFIG_TOOLS,
  InvalidTlsConfigError,
  InvalidTlsModeError,
  MCP_PUBLIC_SERVING_TOOLS,
  MalformedDomainError,
  PublicStore,
  TlsRequiredError,
  TrustedProxyRefusedError,
  validateTrustedProxyRequest,
} from '../src/domain/public';

/**
 * Unit F — F.3 hybrid TLS / trusted proxy / read-only status (§4.4, §6.17;
 * AR-06, GAP-8/GAP-9).
 *
 * Shapes:
 *   TlsMode = 'disabled' | 'native' | 'trusted-proxy'
 *   TlsConfig { mode, listenerBound?, tls?, domainBindings?, hstsMaxAgeSec?,
 *               trustedProxy?, acme? }
 *   TlsStatus { mode, active, listenerBound, domains[{domain, certificateRef?,
 *               state, expiresAt?, refusal?}], lastErrorRefusal? }
 *   PublicStatus { publicHost?, domain?, available, tlsStatus, lastErrorRefusal? }
 *   TrustedProxyPolicy { peerAllowlist, requiredForwardedProto:'https',
 *               maxHops?, forwardedProtoHeaderMaxBytes? }
 *
 * No false availability: available:true only with a bound native TLS listener
 * + active non-expired domain, or a valid trusted-proxy policy. Bare tls:true
 * or unbound native refuses tls-required and retains prior state. Vault secret
 * refs only (no inline key/cert material). Expired/unparseable expiry is
 * unavailable; non-string expiry is InvalidTlsConfigError. Domain grammar
 * GAP-8 preserved. Trusted-proxy request validation refuses bad peer/proto/
 * bounds/Host-Origin with trusted-proxy-refused/host-origin-refused.
 */

function expectRefusal(
  fn: () => unknown,
  allowed: string[],
): Error {
  let err: unknown;
  try {
    fn();
  } catch (e) {
    err = e;
  }
  expect(err, 'expected operation to refuse').toBeInstanceOf(Error);
  const reason = (err as { reason?: string }).reason;
  expect(reason, `expected typed reason in ${allowed.join('/')}`).toBeDefined();
  expect(allowed).toContain(reason);
  return err as Error;
}

const REF = 'vault://tls/example.com/cert';
const VALID_BINDING = { domain: 'example.com', certificateSecretRef: REF };
const VALID_PROXY = {
  peerAllowlist: ['10.0.0.0/24', '127.0.0.1/32'],
  requiredForwardedProto: 'https',
  maxHops: 2,
  forwardedProtoHeaderMaxBytes: 32,
} as const;

function configureNative(store: PublicStore, overrides: Record<string, unknown> = {}): void {
  store.configureTls({
    mode: 'native',
    listenerBound: true,
    domainBindings: [VALID_BINDING],
    ...overrides,
  } as never);
}

describe('Unit F.3 — disabled and invalid TLS modes (AR-06)', () => {
  it('disabled mode never reports available even with a domain configured', () => {
    const store = new PublicStore();
    store.setCustomDomain('example.com');
    store.configureTls({ mode: 'disabled' } as never);
    const status = store.getPublicStatus();
    expect(status.available).toBe(false);
    expect(status.tlsStatus.mode).toBe('disabled');
    expect(status.tlsStatus.active).toBe(false);
  });

  it('rejects an invalid or missing mode with InvalidTlsModeError/config-invalid', () => {
    const store = new PublicStore();
    for (const config of [{ mode: 'bogus' }, {}, { mode: '' }]) {
      const err = expectRefusal(() => store.configureTls(config as never), ['config-invalid']);
      expect(err).toBeInstanceOf(InvalidTlsModeError);
    }
  });
});

describe('Unit F.3 — native TLS config, availability, and status shape (AR-06)', () => {
  it('reports available for a bound native listener with an active vault-ref domain', () => {
    const store = new PublicStore();
    configureNative(store);
    const status = store.getPublicStatus();
    expect(status.available).toBe(true);
    expect(status.domain).toBe('example.com');
    expect(status.tlsStatus.mode).toBe('native');
    expect(status.tlsStatus.active).toBe(true);
    expect(status.tlsStatus.listenerBound).toBe(true);
    expect(status.tlsStatus.domains).toHaveLength(1);
    const binding = status.tlsStatus.domains[0];
    expect(binding.domain).toBe('example.com');
    expect(binding.certificateRef).toBe(REF);
    expect(binding.state).toBe('active');
    // Status shape exposes only the ref, never inline key/cert fields.
    for (const key of Object.keys(binding)) {
      expect(['domain', 'certificateRef', 'state', 'expiresAt', 'refusal']).toContain(key);
    }
  });

  it('accepts selfSigned and ACME bindings as valid credentials', () => {
    const selfSigned = new PublicStore();
    selfSigned.configureTls({
      mode: 'native',
      listenerBound: true,
      domainBindings: [{ domain: 'intranet.local', selfSigned: true }],
    } as never);
    expect(selfSigned.getPublicStatus().available).toBe(true);
    expect(selfSigned.getPublicStatus().tlsStatus.domains[0].state).toBe('active');

    const acme = new PublicStore();
    acme.configureTls({
      mode: 'native',
      listenerBound: true,
      acme: { enabled: true, accountSecretRef: 'vault://acme/account' },
      domainBindings: [{ domain: 'example.org', acme: true }],
    } as never);
    expect(acme.getPublicStatus().available).toBe(true);
    expect(acme.getPublicStatus().tlsStatus.domains[0].domain).toBe('example.org');
  });

  it('requires listenerBound:true for native mode (unbound is never available)', () => {
    const store = new PublicStore();
    expectRefusal(
      () =>
        store.configureTls({
          mode: 'native',
          domainBindings: [VALID_BINDING],
        } as never),
      ['tls-required', 'config-invalid'],
    );
    expect(store.getPublicStatus().available).toBe(false);
  });

  it('refuses bare tls:true without a real bound native listener with TlsRequiredError', () => {
    const store = new PublicStore();
    for (const config of [
      { mode: 'native', tls: true, listenerBound: false, domainBindings: [VALID_BINDING] },
      { mode: 'native', tls: true, domainBindings: [VALID_BINDING] },
      { mode: 'trusted-proxy', tls: true, trustedProxy: VALID_PROXY },
    ]) {
      const err = expectRefusal(() => store.configureTls(config as never), ['tls-required']);
      expect(err).toBeInstanceOf(TlsRequiredError);
    }
    expect(store.getPublicStatus().available).toBe(false);
  });

  it('retains prior valid state when a later TLS config is refused', () => {
    const store = new PublicStore();
    configureNative(store);
    expect(store.getPublicStatus().available).toBe(true);

    expectRefusal(
      () =>
        store.configureTls({
          mode: 'native',
          listenerBound: true,
          domainBindings: [{ domain: 'example.com' }],
        } as never),
      ['config-invalid', 'tls-certificate-unavailable', 'secret-ref-refused'],
    );
    expectRefusal(() => store.configureTls({ mode: 'bogus' } as never), ['config-invalid']);
    expectRefusal(
      () =>
        store.configureTls({
          mode: 'native',
          tls: true,
          listenerBound: false,
          domainBindings: [VALID_BINDING],
        } as never),
      ['tls-required'],
    );

    const status = store.getPublicStatus();
    expect(status.available).toBe(true);
    expect(status.domain).toBe('example.com');
    expect(status.tlsStatus.mode).toBe('native');
  });

  it('requires 1..64 distinct valid domains and refuses zero/too many/duplicate domains', () => {
    const store = new PublicStore();
    expectRefusal(
      () =>
        store.configureTls({
          mode: 'native',
          listenerBound: true,
          domainBindings: [],
        } as never),
      ['config-invalid'],
    );

    const tooMany = Array.from({ length: 65 }, (_, i) => ({
      domain: `d${i}.example.com`,
      certificateSecretRef: `vault://tls/d${i}.example.com/cert`,
    }));
    expectRefusal(
      () =>
        store.configureTls({
          mode: 'native',
          listenerBound: true,
          domainBindings: tooMany,
        } as never),
      ['config-invalid'],
    );

    expectRefusal(
      () =>
        store.configureTls({
          mode: 'native',
          listenerBound: true,
          domainBindings: [VALID_BINDING, { ...VALID_BINDING }],
        } as never),
      ['tls-domain-conflict'],
    );
  });

  it('preserves domain grammar GAP-8 for custom domains and TLS bindings', () => {
    const malformed = [
      '',
      '   ',
      'localhost',
      'example..com',
      'example.com/path',
      'example.com:443',
      '_example.com',
      'exa mple.com',
      'example.com\u0000',
      'example.com.',
      '.example.com',
      'bücher.de',
    ];
    for (const domain of malformed) {
      expect(() => new PublicStore().setCustomDomain(domain)).toThrow(MalformedDomainError);
      expectRefusal(
        () =>
          new PublicStore().configureTls({
            mode: 'native',
            listenerBound: true,
            domainBindings: [{ domain, certificateSecretRef: REF }],
          } as never),
        ['config-invalid'],
      );
    }
  });

  it('refuses bindings without a vault secret ref / acme / selfSigned credential', () => {
    expectRefusal(
      () =>
        new PublicStore().configureTls({
          mode: 'native',
          listenerBound: true,
          domainBindings: [{ domain: 'example.com' }],
        } as never),
      ['config-invalid', 'tls-certificate-unavailable', 'secret-ref-refused'],
    );
  });

  it('refuses inline key/certificate fields and secret-like values without echoing them', () => {
    const sentinel = '-----BEGIN PRIVATE KEY-----SENTINEL-----END PRIVATE KEY-----';
    const badBindings: Array<Record<string, unknown>> = [
      { domain: 'example.com', certificate: sentinel },
      { domain: 'example.com', privateKey: sentinel },
      { domain: 'example.com', cert: sentinel },
      { domain: 'example.com', certificateSecretRef: sentinel },
    ];
    for (const binding of badBindings) {
      const err = expectRefusal(
        () =>
          new PublicStore().configureTls({
            mode: 'native',
            listenerBound: true,
            domainBindings: [binding],
          } as never),
        [
          'secret-ref-refused',
          'secret-ref-invalid',
          'secret-value-refused',
          'value-not-admitted',
          'config-invalid',
        ],
      );
      expect(err.message).not.toContain('SENTINEL');
    }
  });

  it('reports expired and unparseable cert expiry as unavailable (GAP-9)', () => {
    const expired = new PublicStore();
    expired.configureTls({
      mode: 'native',
      listenerBound: true,
      domainBindings: [
        {
          domain: 'example.com',
          certificateSecretRef: REF,
          certExpiresAt: '2020-01-01T00:00:00.000Z',
        },
      ],
    } as never);
    const expiredStatus = expired.getPublicStatus();
    expect(expiredStatus.available).toBe(false);
    expect(expiredStatus.tlsStatus.domains[0].state).toBe('expired');

    for (const badDate of ['not-a-date', '2020-13-99T99:99:99.000Z']) {
      const unparseable = new PublicStore();
      unparseable.configureTls({
        mode: 'native',
        listenerBound: true,
        domainBindings: [
          { domain: 'example.com', certificateSecretRef: REF, certExpiresAt: badDate },
        ],
      } as never);
      const status = unparseable.getPublicStatus();
      expect(status.available).toBe(false);
      expect(`${status.reason ?? ''} ${status.lastErrorRefusal ?? ''}`).toMatch(
        /invalid cert expiry/i,
      );
    }
  });

  it('reports available for a future cert expiry with numeric expiresAt in status', () => {
    const store = new PublicStore();
    const futureMs = Date.now() + 86_400_000;
    store.configureTls({
      mode: 'native',
      listenerBound: true,
      domainBindings: [
        {
          domain: 'example.com',
          certificateSecretRef: REF,
          certExpiresAt: new Date(futureMs).toISOString(),
        },
      ],
    } as never);
    const status = store.getPublicStatus();
    expect(status.available).toBe(true);
    expect(typeof status.tlsStatus.domains[0].expiresAt).toBe('number');
    expect(status.tlsStatus.domains[0].expiresAt!).toBeGreaterThan(Date.now());
  });

  it('rejects a non-string certExpiresAt with InvalidTlsConfigError and retains prior state', () => {
    const store = new PublicStore();
    configureNative(store);
    for (const bad of [12345, null, {}, []]) {
      const err = expectRefusal(
        () =>
          store.configureTls({
            mode: 'native',
            listenerBound: true,
            domainBindings: [
              { domain: 'example.com', certificateSecretRef: REF, certExpiresAt: bad },
            ],
          } as never),
        ['config-invalid'],
      );
      expect(err).toBeInstanceOf(InvalidTlsConfigError);
    }
    expect(store.getPublicStatus().available).toBe(true);
  });

  it('reports unavailable (not available) when switching from valid native to disabled', () => {
    const store = new PublicStore();
    configureNative(store);
    expect(store.getPublicStatus().available).toBe(true);
    store.configureTls({ mode: 'disabled' } as never);
    expect(store.getPublicStatus().available).toBe(false);
    expect(store.getPublicStatus().tlsStatus.mode).toBe('disabled');
  });
});

describe('Unit F.3 — trusted-proxy config and request validation (AR-06)', () => {
  it('reports available with a valid trusted-proxy policy', () => {
    const store = new PublicStore();
    store.configureTls({ mode: 'trusted-proxy', trustedProxy: VALID_PROXY } as never);
    const status = store.getPublicStatus();
    expect(status.available).toBe(true);
    expect(status.tlsStatus.mode).toBe('trusted-proxy');
    expect(status.tlsStatus.active).toBe(true);
  });

  it('refuses invalid trusted-proxy policies with TrustedProxyRefusedError', () => {
    const invalidPolicies: Array<Record<string, unknown>> = [
      { ...VALID_PROXY, peerAllowlist: [] },
      {
        ...VALID_PROXY,
        peerAllowlist: Array.from({ length: 65 }, (_, i) => `10.0.${i}.0/24`),
      },
      { ...VALID_PROXY, peerAllowlist: ['not-a-cidr'] },
      { ...VALID_PROXY, requiredForwardedProto: 'http' },
      { peerAllowlist: VALID_PROXY.peerAllowlist },
      { ...VALID_PROXY, maxHops: 0 },
      { ...VALID_PROXY, maxHops: 9 },
      { ...VALID_PROXY, forwardedProtoHeaderMaxBytes: 0 },
      { ...VALID_PROXY, forwardedProtoHeaderMaxBytes: 65 },
    ];
    for (const trustedProxy of invalidPolicies) {
      const err = expectRefusal(
        () =>
          new PublicStore().configureTls({
            mode: 'trusted-proxy',
            trustedProxy,
          } as never),
        ['trusted-proxy-refused', 'config-invalid'],
      );
      if ((err as { reason?: string }).reason === 'trusted-proxy-refused') {
        expect(err).toBeInstanceOf(TrustedProxyRefusedError);
      }
    }
    expect(new PublicStore().getPublicStatus().available).toBe(false);
  });

  it('refuses a trusted-proxy config that exposes a direct plaintext listener', () => {
    expectRefusal(
      () =>
        new PublicStore().configureTls({
          mode: 'trusted-proxy',
          listenerBound: true,
          tls: false,
          trustedProxy: VALID_PROXY,
        } as never),
      ['trusted-proxy-refused', 'config-invalid', 'tls-required'],
    );
  });

  it('accepts an allowlisted peer with exact forwarded https proto and matching Host/Origin', () => {
    expect(() =>
      validateTrustedProxyRequest(VALID_PROXY as never, {
        peerAddress: '10.0.0.5',
        forwardedProto: 'https',
        host: 'example.com',
        origin: 'https://example.com',
      }),
    ).not.toThrow();
    expect(() =>
      validateTrustedProxyRequest(VALID_PROXY as never, {
        peerAddress: '127.0.0.1',
        forwardedProto: 'https',
      }),
    ).not.toThrow();
  });

  it('refuses non-allowlisted peers and missing/wrong/oversized forwarded proto', () => {
    const cases: Array<Record<string, unknown>> = [
      { peerAddress: '192.168.1.9', forwardedProto: 'https' },
      { peerAddress: '10.0.0.5', forwardedProto: 'http' },
      { peerAddress: '10.0.0.5' },
      { peerAddress: '10.0.0.5', forwardedProto: '' },
      { peerAddress: '10.0.0.5', forwardedProto: 'https, http' },
      { peerAddress: '10.0.0.5', forwardedProto: `https${' '.repeat(40)}` },
    ];
    for (const req of cases) {
      const err = expectRefusal(
        () => validateTrustedProxyRequest(VALID_PROXY as never, req as never),
        ['trusted-proxy-refused'],
      );
      expect(err).toBeInstanceOf(TrustedProxyRefusedError);
    }
  });

  it('refuses Host/Origin mismatches on a trusted-proxy request', () => {
    expectRefusal(
      () =>
        validateTrustedProxyRequest(VALID_PROXY as never, {
          peerAddress: '10.0.0.5',
          forwardedProto: 'https',
          host: 'example.com',
          origin: 'https://evil.example',
        }),
      ['host-origin-refused', 'trusted-proxy-refused'],
    );
  });
});

describe('Unit F.3 — security-config remains GUI-only, status read-only (AR-06)', () => {
  it('never exposes security-config tools via MCP', () => {
    for (const tool of GUI_ONLY_SECURITY_CONFIG_TOOLS) {
      expect(MCP_PUBLIC_SERVING_TOOLS).not.toContain(tool);
    }
    expect(MCP_PUBLIC_SERVING_TOOLS).toContain('astral_get_public_status');
  });

  it('status shape is read-only and carries no inline secret material', () => {
    const store = new PublicStore();
    configureNative(store);
    store.setCustomDomain('example.com');
    const status = store.getPublicStatus();
    expect(status).toHaveProperty('available');
    expect(status).toHaveProperty('tlsStatus');
    expect(status).toHaveProperty('domain');
    const serialized = JSON.stringify(status);
    expect(serialized).not.toContain('PRIVATE KEY');
    expect(serialized).not.toContain('BEGIN CERTIFICATE');
  });
});
