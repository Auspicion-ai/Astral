import { describe, it, expect } from 'vitest';
import {
  GUI_ONLY_SECURITY_CONFIG_TOOLS,
  MCP_PUBLIC_SERVING_TOOLS,
  MalformedDomainError,
  PublicStore,
  TlsMode,
} from '../src/domain/public';

/**
 * Unit C — §5.8 Direct VPS hosting + DNS addressing + TLS-at-host, §5.9 MCP
 * surface (public status), and the §7.14 TLS/domain-unavailable fail-state.
 *
 * The minimal public-serving path is direct VPS / internet-visible hosting +
 * DNS addressing + TLS-at-host. Custom domains map via DNS (A/CNAME) to the
 * VPS; TLS terminates at Astral itself (Let's Encrypt for public, self-signed
 * for intranet). Custom-domain config + TLS cert management are
 * security-configuration features, GUI-only per D4-CARVEOUT-SCOPE — they have
 * NO MCP tool. Astral surfaces the active domain + TLS status read-only through
 * both surfaces (`astral_get_public_status`). The Firmament bridge is DEFERRED.
 *
 * State machine for `getPublicStatus()` (happy-path states):
 *   1. no domain, no TLS            -> unavailable (domain not configured)
 *   2. domain set, no TLS           -> unavailable (no cert issued)
 *   3. domain + TLS lets-encrypt   -> available
 *   4. domain + TLS self-signed    -> available
 *   5. TLS configured, cert expired -> unavailable (expired cert)
 *
 * Fail-states covered:
 *   - §7.14  TLS/domain status unavailable (no cert, expired cert, no domain)
 *   - §7.8   security-config features (custom-domain, TLS, bridge) are GUI-only
 *            — no MCP tool
 *   - derived: invalid custom domain rejected (MalformedDomainError)
 *   - derived: invalid TLS mode rejected
 */

describe('PublicStore — getPublicStatus (§5.8, §7.14)', () => {
  it('reports unavailable when no domain is configured (§7.14)', () => {
    const store = new PublicStore();
    const status = store.getPublicStatus();
    expect(status.available).toBe(false);
    expect(status.domain).toBeUndefined();
    expect(status.tlsStatus.state).toBe('unavailable');
  });

  it('reports unavailable when a domain is set but no TLS cert is issued (§7.14)', () => {
    const store = new PublicStore({ domain: 'example.com' });
    const status = store.getPublicStatus();
    expect(status.available).toBe(false);
    expect(status.domain).toBe('example.com');
    expect(status.tlsStatus.state).toBe('unavailable');
  });

  it('reports available with lets-encrypt TLS', () => {
    const store = new PublicStore({ domain: 'example.com' });
    store.configureTls('lets-encrypt');
    const status = store.getPublicStatus();
    expect(status.available).toBe(true);
    expect(status.domain).toBe('example.com');
    expect(status.tlsStatus).toEqual({ state: 'configured', mode: 'lets-encrypt' });
  });

  it('reports available with self-signed TLS', () => {
    const store = new PublicStore({ domain: 'example.com' });
    store.configureTls('self-signed');
    const status = store.getPublicStatus();
    expect(status.available).toBe(true);
    expect(status.domain).toBe('example.com');
    expect(status.tlsStatus).toEqual({ state: 'configured', mode: 'self-signed' });
  });

  it('reports unavailable when the cert is expired (§7.14)', () => {
    const store = new PublicStore({ domain: 'example.com' });
    store.configureTls('lets-encrypt', '2020-01-01T00:00:00.000Z'); // in the past
    const status = store.getPublicStatus();
    expect(status.available).toBe(false);
    expect(status.tlsStatus.state).toBe('unavailable');
    expect(status.reason).toMatch(/expired/i);
  });
});

describe('PublicStore — setCustomDomain (GUI-only, §5.8)', () => {
  it('sets a custom domain and reflects it in the status', () => {
    const store = new PublicStore();
    const status = store.setCustomDomain('example.com');
    expect(status.domain).toBe('example.com');
    expect(store.getPublicStatus().domain).toBe('example.com');
  });

  it('rejects an empty domain', () => {
    const store = new PublicStore();
    expect(() => store.setCustomDomain('')).toThrow(MalformedDomainError);
  });

  it('rejects a domain containing a slash', () => {
    const store = new PublicStore();
    expect(() => store.setCustomDomain('example.com/path')).toThrow(MalformedDomainError);
  });

  it('rejects a whitespace-only domain', () => {
    const store = new PublicStore();
    expect(() => store.setCustomDomain('   ')).toThrow(MalformedDomainError);
  });
});

describe('PublicStore — configureTls (GUI-only, §5.8)', () => {
  it('configures lets-encrypt TLS', () => {
    const store = new PublicStore({ domain: 'example.com' });
    const status = store.configureTls('lets-encrypt');
    expect(status.tlsStatus).toEqual({ state: 'configured', mode: 'lets-encrypt' });
  });

  it('configures self-signed TLS', () => {
    const store = new PublicStore({ domain: 'example.com' });
    const status = store.configureTls('self-signed');
    expect(status.tlsStatus).toEqual({ state: 'configured', mode: 'self-signed' });
  });

  it('rejects an invalid TLS mode', () => {
    const store = new PublicStore();
    expect(() => store.configureTls('bogus' as TlsMode)).toThrow();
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
  });

  it('does not expose any security-config tool as an MCP tool', () => {
    for (const guiOnly of GUI_ONLY_SECURITY_CONFIG_TOOLS) {
      expect(MCP_PUBLIC_SERVING_TOOLS).not.toContain(guiOnly);
    }
  });
});
