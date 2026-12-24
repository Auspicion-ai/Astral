import { describe, it, expect } from 'vitest';
import {
  PUBLIC_VIEWER_COOKIE_NAME,
  SCOPED_SERVICE_SCOPES,
  FOUNDATION_LIMITS,
} from '../src/reference/foundation-contracts';
import { ScopedCredentialVerifier } from '../src/reference/credentials';
import {
  serializePublicViewerSessionCookie,
} from '../src/reference/viewer-auth';
import {
  resolvePublicHostConfig,
  PUBLIC_HOST_DEFAULTS,
  PUBLIC_HOST_ENV,
  PUBLIC_HOST_CLI,
} from '../src/server/hosts';
import { InsufficientPushScopeError, UnauthorizedPushError, HostOriginError } from '../src/domain/types';

/**
 * Unit M — Astral local alignment to the Provident-Node pinned contracts
 * (commit 00be67b/c3e40e1; FR-ASTRAL-11..19). Keeps fail-closed reference seams
 * while adopting canonical record names/constants/shapes. Production adoption
 * still awaits Provident-Node implementation.
 */

describe('Unit M — pinned canonical constants', () => {
  it('mirrors public viewer cookie, scoped service scopes, and viewer/ingest/scoped limits', () => {
    expect(PUBLIC_VIEWER_COOKIE_NAME).toBe('provident_public_viewer_session');
    expect(SCOPED_SERVICE_SCOPES).toContain('astral:push');
    expect(FOUNDATION_LIMITS['viewer.sessionTtlMs']).toBe(3600000);
    expect(FOUNDATION_LIMITS['viewer.sessionMaxPerHost']).toBe(64);
    expect(FOUNDATION_LIMITS['viewer.claimMaxBytes']).toBe(16384);
    expect(FOUNDATION_LIMITS['scopedService.tokenMinBytes']).toBe(32);
    expect(FOUNDATION_LIMITS['scopedService.maxCredentials']).toBe(1024);
    expect(FOUNDATION_LIMITS['ingest.maxRequestBytes']).toBe(1048576);
    expect(FOUNDATION_LIMITS['ingest.maxConcurrentRequests']).toBe(64);
  });
});

describe('Unit M — scoped service credential decision shape', () => {
  it('returns the pinned {toolId, scopes} decision on valid transport verification', () => {
    const verifier = new ScopedCredentialVerifier([
      {
        token: 'pinned-token',
        toolId: 'astrographer',
        scopes: ['astral:push'],
      },
    ]);
    expect(
      verifier.verifyTransport({
        transport: 'http-bearer',
        token: 'pinned-token',
        sourceTool: 'astrographer',
      }),
    ).toEqual({ toolId: 'astrographer', scopes: ['astral:push'] });
  });

  it('refuses sourceTool mismatch with scope-insufficient and no token leak', () => {
    const verifier = new ScopedCredentialVerifier([
      { token: 'secret-token-sentinel', toolId: 'astrographer', scopes: ['astral:push'] },
    ]);
    let err: unknown;
    try {
      verifier.verifyTransport({
        transport: 'mcp-bearer',
        token: 'secret-token-sentinel',
        sourceTool: 'other-tool',
      });
    } catch (e) {
      err = e;
    }
    expect(err).toBeInstanceOf(InsufficientPushScopeError);
    expect((err as InsufficientPushScopeError).reason).toBe('scope-insufficient');
    expect(String((err as Error).message)).not.toContain('secret-token-sentinel');
  });

  it('refuses missing token/unknown scope/expired with auth-required or scope-insufficient', () => {
    const verifier = new ScopedCredentialVerifier([
      { token: 'wrong-scope-token', toolId: 'astrographer', scopes: ['astral:read'] },
      { token: 'expired-token', toolId: 'astrographer', scopes: ['astral:push'], expiresAt: 500 },
    ]);
    expect(() =>
      verifier.verifyTransport({ transport: 'http-bearer', token: '' }),
    ).toThrow(UnauthorizedPushError);
    expect(() =>
      verifier.verifyTransport({ transport: 'http-bearer', token: 'wrong-scope-token' }),
    ).toThrow(InsufficientPushScopeError);
    expect(() =>
      verifier.verifyTransport({ transport: 'http-bearer', token: 'expired-token' }),
    ).toThrow(UnauthorizedPushError);
  });
});

describe('Unit M — public viewer session cookie', () => {
  it('serializes provident_public_viewer_session with canonical attributes', () => {
    const secure = serializePublicViewerSessionCookie('viewer-token', { secure: true });
    expect(secure).toMatch(/^provident_public_viewer_session=viewer-token;/);
    expect(secure).toMatch(/Path=\//);
    expect(secure).toMatch(/HttpOnly/);
    expect(secure).toMatch(/SameSite=Lax/);
    expect(secure).toMatch(/Secure/);
    expect(secure).toMatch(/Max-Age=3600/);
    expect(secure).not.toMatch(/Domain=/);

    const plain = serializePublicViewerSessionCookie('viewer-token', { secure: false });
    expect(plain).not.toMatch(/;\s*Secure/);
  });
});

describe('Unit M — D-44 public host config naming', () => {
  it('exposes the pinned defaults/env/CLI names and resolves defaults', () => {
    expect(PUBLIC_HOST_DEFAULTS).toMatchObject({
      origin: 'http://public.localhost:3779',
      host: 'public.localhost',
      port: 3779,
      bindHost: '127.0.0.1',
    });
    expect(PUBLIC_HOST_ENV).toEqual({
      host: 'PROVIDENT_PUBLIC_HOST',
      port: 'PROVIDENT_PUBLIC_PORT',
      bind: 'PROVIDENT_PUBLIC_BIND',
    });
    expect(PUBLIC_HOST_CLI).toEqual({
      host: '--public-host',
      port: '--public-port',
      bind: '--public-bind',
    });
    expect(resolvePublicHostConfig()).toMatchObject({
      publicHost: 'public.localhost',
      publicPort: 3779,
      publicBindHost: '127.0.0.1',
    });
  });

  it('applies CLI > env > file > defaults precedence', () => {
    const resolved = resolvePublicHostConfig({
      file: { publicHost: 'file.example.test', publicPort: 4000, publicBindHost: '127.0.0.2' },
      env: { PROVIDENT_PUBLIC_HOST: 'env.example.test', PROVIDENT_PUBLIC_PORT: '4001' },
      cli: { '--public-host': 'cli.example.test' },
    });
    expect(resolved.publicHost).toBe('cli.example.test');
    expect(resolved.publicPort).toBe(4001);
    expect(resolved.publicBindHost).toBe('127.0.0.2');
  });

  it('refuses invalid port and collapsed public/app/operator hosts or ports fail-closed', () => {
    expect(() =>
      resolvePublicHostConfig({ env: { PROVIDENT_PUBLIC_PORT: 'not-a-port' } }),
    ).toThrow(HostOriginError);
    let collapsed: unknown;
    try {
      resolvePublicHostConfig({
        file: {
          publicHost: 'same.example.test',
          appHost: 'same.example.test',
          operatorHost: 'operator.example.test',
        },
      });
    } catch (e) {
      collapsed = e;
    }
    expect(collapsed).toBeInstanceOf(HostOriginError);
    expect((collapsed as HostOriginError).reason).toBe('host-origin-refused');

    let portClash: unknown;
    try {
      resolvePublicHostConfig({
        file: { publicPort: 3779, appPort: 3779, appHost: 'app.example.test', operatorHost: 'operator.example.test' },
      });
    } catch (e) {
      portClash = e;
    }
    expect(portClash).toBeInstanceOf(HostOriginError);
    expect((portClash as HostOriginError).reason).toBe('config-invalid');
  });

  it('accepts distinct public/app/operator hosts and ports', () => {
    expect(
      resolvePublicHostConfig({
        file: {
          publicHost: 'public.example.test',
          publicPort: 3779,
          appHost: 'app.example.test',
          appPort: 3777,
          operatorHost: 'operator.example.test',
          operatorPort: 3778,
        },
      }),
    ).toMatchObject({
      publicHost: 'public.example.test',
      publicPort: 3779,
      appHost: 'app.example.test',
      operatorHost: 'operator.example.test',
    });
  });
});
