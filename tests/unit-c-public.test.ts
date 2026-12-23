import { describe, it, expect } from 'vitest';
import {
  GUI_ONLY_SECURITY_CONFIG_TOOLS,
  InvalidTlsConfigError,
  InvalidTlsModeError,
  MCP_PUBLIC_SERVING_TOOLS,
  MalformedDomainError,
  PublicStore,
  TlsRequiredError,
} from '../src/domain/public';

/**
 * Unit C — superseded by revised hybrid TLS/read-only status contract
 * (AR-06). Old lets-encrypt/self-signed available-without-listener behavior is
 * replaced by bound native TLS / trusted-proxy status and `tls-required`.
 */

const REF = 'vault://tls/example.com/cert';
const NATIVE = {
  mode: 'native' as const,
  listenerBound: true,
  domainBindings: [{ domain: 'example.com', certificateSecretRef: REF }],
};

describe('PublicStore — revised read-only public status (§5.8, §7.14)', () => {
  it('reports disabled/unavailable by default', () => {
    const status = new PublicStore().getPublicStatus();
    expect(status.available).toBe(false);
    expect(status.tlsStatus.mode).toBe('disabled');
    expect(status.tlsStatus.active).toBe(false);
  });

  it('reports unavailable when a domain is set but no TLS is configured', () => {
    const store = new PublicStore();
    store.setCustomDomain('example.com');
    const status = store.getPublicStatus();
    expect(status.available).toBe(false);
    expect(status.domain).toBe('example.com');
  });

  it('reports available for a bound native listener with a vault-ref domain', () => {
    const store = new PublicStore();
    store.configureTls(NATIVE);
    const status = store.getPublicStatus();
    expect(status.available).toBe(true);
    expect(status.domain).toBe('example.com');
    expect(status.tlsStatus.mode).toBe('native');
    expect(status.tlsStatus.listenerBound).toBe(true);
    expect(status.tlsStatus.domains[0].certificateRef).toBe(REF);
  });

  it('refuses bare tls:true without a real bound native listener (AR-06)', () => {
    const store = new PublicStore();
    expect(() =>
      store.configureTls({ mode: 'native', tls: true, domainBindings: NATIVE.domainBindings }),
    ).toThrow(TlsRequiredError);
    expect(store.getPublicStatus().available).toBe(false);
  });

  it('reports unavailable when the cert is expired (§7.14)', () => {
    const store = new PublicStore();
    store.configureTls({
      ...NATIVE,
      domainBindings: [
        { domain: 'example.com', certificateSecretRef: REF, certExpiresAt: '2020-01-01T00:00:00.000Z' },
      ],
    });
    const status = store.getPublicStatus();
    expect(status.available).toBe(false);
    expect(status.tlsStatus.domains[0].state).toBe('expired');
  });

  it('reports unavailable for an unparseable cert expiry (GAP-9)', () => {
    const store = new PublicStore();
    store.configureTls({
      ...NATIVE,
      domainBindings: [
        { domain: 'example.com', certificateSecretRef: REF, certExpiresAt: 'not-a-date' },
      ],
    });
    const status = store.getPublicStatus();
    expect(status.available).toBe(false);
    expect(`${status.reason ?? ''} ${status.lastErrorRefusal ?? ''}`).toMatch(/invalid cert expiry/i);
  });

  it('rejects a non-string certExpiresAt with InvalidTlsConfigError', () => {
    const store = new PublicStore();
    expect(() =>
      store.configureTls({
        ...NATIVE,
        domainBindings: [
          { domain: 'example.com', certificateSecretRef: REF, certExpiresAt: 123 as unknown as string },
        ],
      }),
    ).toThrow(InvalidTlsConfigError);
  });
});

describe('PublicStore — setCustomDomain (§5.8)', () => {
  it('sets a custom domain and rejects malformed domains', () => {
    const store = new PublicStore();
    expect(store.setCustomDomain('example.com').domain).toBe('example.com');
    for (const bad of ['', 'example.com/path', '   ', 'example..com', 'localhost']) {
      expect(() => store.setCustomDomain(bad)).toThrow(MalformedDomainError);
    }
  });
});

describe('PublicStore — configureTls validation (§5.8)', () => {
  it('accepts trusted-proxy mode with a valid policy', () => {
    const store = new PublicStore();
    const status = store.configureTls({
      mode: 'trusted-proxy',
      trustedProxy: { peerAllowlist: ['10.0.0.0/24'], requiredForwardedProto: 'https' },
    });
    expect(status.available).toBe(true);
    expect(status.tlsStatus.mode).toBe('trusted-proxy');
  });

  it('rejects an invalid TLS mode', () => {
    expect(() => new PublicStore().configureTls({ mode: 'bogus' as never })).toThrow(
      InvalidTlsModeError,
    );
  });
});

describe('§7.8 — security-configuration is GUI-only (no MCP tool)', () => {
  it('exposes the read-only public-status MCP tool', () => {
    expect(MCP_PUBLIC_SERVING_TOOLS).toContain('astral_get_public_status');
  });

  it('lists the GUI-only security-config tools (no MCP tool)', () => {
    expect(GUI_ONLY_SECURITY_CONFIG_TOOLS).toContain('astral_set_custom_domain');
    expect(GUI_ONLY_SECURITY_CONFIG_TOOLS).toContain('astral_configure_tls');
    expect(GUI_ONLY_SECURITY_CONFIG_TOOLS).toContain('astral_configure_bridge');
    expect(GUI_ONLY_SECURITY_CONFIG_TOOLS).toContain('astral_configure_offline_cache');
  });

  it('does not expose any security-config tool as an MCP tool', () => {
    for (const guiOnly of GUI_ONLY_SECURITY_CONFIG_TOOLS) {
      expect(MCP_PUBLIC_SERVING_TOOLS).not.toContain(guiOnly);
    }
  });
});
