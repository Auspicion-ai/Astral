import { describe, it, expect } from 'vitest';
import http from 'node:http';
import { AddressInfo } from 'node:net';
import { HostedUnitStore } from '../src/domain/store';
import { MalformedPushError, PushRequest } from '../src/domain/types';
import {
  AuthRequiredError,
  authenticateNonGuest,
  OAuthOidcConnector,
} from '../src/reference/viewer-auth';
import { createPublicViewerContext, isPrivilegedOperator } from '../src/reference/guest';
import { createAstralPublicServer } from '../src/server/index';
import { makeGraph, AUTH_TOKEN } from './helpers';

/**
 * Unit G — G.2 visibility + G.1 OAuth/OIDC seam (§4.1.1, §5.11, §6.13, AR-03;
 * docs/specs/astral-revision-unit-contracts.md §G.1–G.2).
 *
 * Covers HostedUnit.visibility (`public` default / `authenticated`), push and
 * metadata validation, non-enumerating 404 for guest requests to authenticated
 * units on the public surface, authenticated-viewer access through an injected
 * OIDC connector, and fail-closed non-guest authentication.
 */

const PUBLIC_HOST = 'public.example.test';

function reasonOf(err: unknown): string {
  if (err && typeof err === 'object' && 'reason' in err) {
    const r = (err as { reason?: unknown }).reason;
    if (typeof r === 'string') return r;
  }
  return err instanceof Error ? err.message : String(err);
}

function expectRefusal(fn: () => unknown, reason: string): void {
  let err: unknown;
  try {
    fn();
  } catch (e) {
    err = e;
  }
  expect(err, `expected refusal ${reason}`).toBeDefined();
  expect(reasonOf(err)).toContain(reason);
}

/** Build a push request WITHOUT contentHash so the store derives it (Unit E). */
function pushRequest(overrides: Record<string, unknown>): PushRequest {
  const { contentHash: _unused, ...rest } = {
    schemaVersion: 'provident-graph/1',
    unitId: 'unit-1',
    graph: makeGraph(),
    state: 'PUBLISHED' as const,
    revision: 1,
    sourceTool: 'astrographer',
    authToken: AUTH_TOKEN,
    ...overrides,
  };
  return rest as unknown as PushRequest;
}

function seededStore(): HostedUnitStore {
  const store = new HostedUnitStore({ authorizedTokens: [AUTH_TOKEN] });
  store.push(pushRequest({ unitId: 'public-unit', slug: 'public-page', title: 'Public Page' }));
  store.push(
    pushRequest({
      unitId: 'auth-unit',
      slug: 'members',
      title: 'Members Page',
      visibility: 'authenticated',
      graph: makeGraph({ nodes: [{ id: 'n1', type: 'text', content: 'Members only content' }] }),
    }),
  );
  return store;
}

function startPublicServer(options: Parameters<typeof createAstralPublicServer>[0] = {}): Promise<http.Server> {
  const server = createAstralPublicServer(options as never);
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve(server));
  });
}

interface ReqOptions {
  method?: string;
  path: string;
  headers?: Record<string, string>;
}

function request(
  server: http.Server,
  opts: ReqOptions,
): Promise<{ status: number; body: string; headers: http.IncomingHttpHeaders }> {
  return new Promise((resolve, reject) => {
    const addr = server.address() as AddressInfo;
    const req = http.request(
      {
        host: '127.0.0.1',
        port: addr.port,
        method: opts.method ?? 'GET',
        path: opts.path,
        headers: opts.headers ?? {},
      },
      (res) => {
        let data = '';
        res.on('data', (c) => (data += c));
        res.on('end', () =>
          resolve({ status: res.statusCode ?? 0, body: data, headers: res.headers }),
        );
      },
    );
    req.on('error', reject);
    req.end();
  });
}

describe('Unit G — HostedUnit.visibility store behavior (§4.1.1, AR-03)', () => {
  it('defaults visibility to public', () => {
    const store = new HostedUnitStore({ authorizedTokens: [AUTH_TOKEN] });
    const created = store.push(pushRequest({ unitId: 'u1', slug: 'about' }));
    expect(created.unit.visibility ?? 'public').toBe('public');
    expect(store.get('u1').visibility ?? 'public').toBe('public');
  });

  it('accepts visibility:authenticated on push and returns it from get/serve', () => {
    const store = new HostedUnitStore({ authorizedTokens: [AUTH_TOKEN] });
    store.push(
      pushRequest({
        unitId: 'u1',
        slug: 'members',
        state: 'PUBLISHED',
        visibility: 'authenticated',
      }),
    );
    expect(store.get('u1').visibility).toBe('authenticated');
    expect(store.serve('members').visibility).toBe('authenticated');
  });

  it('accepts visibility in metadata updates', () => {
    const store = new HostedUnitStore({ authorizedTokens: [AUTH_TOKEN] });
    store.push(pushRequest({ unitId: 'u1', slug: 'about', state: 'PUBLISHED' }));
    const updated = store.updateMetadata('u1', {
      visibility: 'authenticated',
    } as unknown as Parameters<HostedUnitStore['updateMetadata']>[1]);
    expect(updated.visibility).toBe('authenticated');
    expect(store.get('u1').visibility).toBe('authenticated');
  });

  it('rejects an invalid push visibility with MalformedPushError value-not-admitted', () => {
    const store = new HostedUnitStore({ authorizedTokens: [AUTH_TOKEN] });
    let err: unknown;
    try {
      store.push(pushRequest({ unitId: 'u1', slug: 'about', visibility: 'private' }));
    } catch (e) {
      err = e;
    }
    expect(err).toBeInstanceOf(MalformedPushError);
    expect(reasonOf(err)).toContain('value-not-admitted');
    expect(() => store.get('u1')).toThrow();
  });

  it('rejects an invalid metadata visibility with MalformedPushError value-not-admitted and no mutation', () => {
    const store = new HostedUnitStore({ authorizedTokens: [AUTH_TOKEN] });
    store.push(pushRequest({ unitId: 'u1', slug: 'about', state: 'PUBLISHED' }));
    let err: unknown;
    try {
      store.updateMetadata('u1', { visibility: 'secret' } as unknown as Parameters<
        HostedUnitStore['updateMetadata']
      >[1]);
    } catch (e) {
      err = e;
    }
    expect(err).toBeInstanceOf(MalformedPushError);
    expect(reasonOf(err)).toContain('value-not-admitted');
    const after = store.get('u1');
    expect(after.slug).toBe('about');
    expect(after.visibility ?? 'public').toBe('public');
  });

  it('existing serve/get still work for both public and authenticated units', () => {
    const store = seededStore();
    expect(store.get('public-unit').slug).toBe('public-page');
    expect(store.get('auth-unit').slug).toBe('members');
    expect(store.serve('public-page').unitId).toBe('public-unit');
    expect(store.serve('members').unitId).toBe('auth-unit');
  });
});

describe('Unit G — public visibility gating + non-enumerating 404 (§4.1.1, §6.13, AR-03)', () => {
  it('serves a PUBLISHED public unit to a guest', async () => {
    const store = seededStore();
    const server = await startPublicServer({ store });
    try {
      const res = await request(server, { path: '/public-page' });
      expect(res.status).toBe(200);
      expect(res.body).toContain('hello');
    } finally {
      server.close();
    }
  });

  it('returns a non-enumerating 404 for a guest requesting an authenticated unit', async () => {
    const store = seededStore();
    const server = await startPublicServer({ store });
    try {
      const authRes = await request(server, { path: '/members' });
      const missingRes = await request(server, { path: '/no-such-unit' });
      expect(authRes.status).toBe(404);
      expect(missingRes.status).toBe(404);
      // Same generic not-found response: no existence leak.
      expect(authRes.body).toBe(missingRes.body);
      expect(authRes.body).not.toContain('Members only content');
    } finally {
      server.close();
    }
  });

  it('returns 404 for guest requests to DRAFT, UNPUBLISHED, and DELETED units', async () => {
    const store = new HostedUnitStore({ authorizedTokens: [AUTH_TOKEN] });
    store.push(pushRequest({ unitId: 'draft', slug: 'draft-page', state: 'DRAFT' }));
    store.push(pushRequest({ unitId: 'unpub', slug: 'unpub-page', state: 'PUBLISHED' }));
    store.unpublish('unpub');
    store.push(pushRequest({ unitId: 'del', slug: 'deleted-page', state: 'PUBLISHED' }));
    store.delete('del');
    const server = await startPublicServer({ store });
    try {
      for (const slug of ['draft-page', 'unpub-page', 'deleted-page']) {
        const res = await request(server, { path: `/${slug}` });
        expect(res.status).toBe(404);
      }
    } finally {
      server.close();
    }
  });

  it('lets a validated authenticated viewer see an authenticated unit via OIDC connector + Bearer token', async () => {
    const store = seededStore();
    const connector: OAuthOidcConnector = {
      name: 'test-oidc',
      validate(token: string) {
        if (token === 'valid-viewer-token') {
          return {
            principalRef: 'principal-1',
            scopes: ['public:view'],
            roles: ['viewer'],
          };
        }
        return null;
      },
    };
    const server = await startPublicServer({ store, oidcConnector: connector });
    try {
      const res = await request(server, {
        path: '/members',
        headers: { Authorization: 'Bearer valid-viewer-token' },
      });
      expect(res.status).toBe(200);
      expect(res.body).toContain('Members only content');
    } finally {
      server.close();
    }
  });

  it('returns 404 for an invalid Bearer token on an authenticated unit (fail closed, no enumeration)', async () => {
    const store = seededStore();
    const connector: OAuthOidcConnector = {
      name: 'test-oidc',
      validate: () => null,
    };
    const server = await startPublicServer({ store, oidcConnector: connector });
    try {
      const res = await request(server, {
        path: '/members',
        headers: { Authorization: 'Bearer bogus-token' },
      });
      expect(res.status).toBe(404);
      expect(res.body).not.toContain('Members only content');
    } finally {
      server.close();
    }
  });
});

describe('Unit G — OAuth/OIDC non-guest authentication seam (§5.11, §6.13, G.1)', () => {
  const connector: OAuthOidcConnector = {
    name: 'test-oidc',
    validate(token: string) {
      return token === 'good-token'
        ? { principalRef: 'principal-9', scopes: ['public:view'], roles: ['viewer'] }
        : null;
    },
  };

  it('refuses a missing token with AuthRequiredError reason auth-required', () => {
    let err: unknown;
    try {
      authenticateNonGuest(undefined as unknown as string, connector);
    } catch (e) {
      err = e;
    }
    expect(err).toBeInstanceOf(AuthRequiredError);
    expect(reasonOf(err)).toContain('auth-required');
  });

  it('refuses an empty/failed token with AuthRequiredError reason auth-required', () => {
    expectRefusal(() => authenticateNonGuest('', connector), 'auth-required');
    expectRefusal(() => authenticateNonGuest('bad-token', connector), 'auth-required');
  });

  it('fails closed when no OIDC connector is configured', () => {
    expectRefusal(() => authenticateNonGuest('good-token', undefined), 'auth-required');
  });

  it('fails closed when the connector throws', () => {
    const throwing: OAuthOidcConnector = {
      name: 'broken-oidc',
      validate() {
        throw new Error('connector unavailable');
      },
    };
    let err: unknown;
    try {
      authenticateNonGuest('any-token', throwing);
    } catch (e) {
      err = e;
    }
    expect(err).toBeInstanceOf(AuthRequiredError);
    expect(reasonOf(err)).toContain('auth-required');
  });

  it('returns an AuthenticatedViewerRef for a valid token', () => {
    const viewer = authenticateNonGuest('good-token', connector);
    expect(viewer.schemaVersion).toBe(1);
    expect(viewer.kind).toBe('authenticated-viewer');
    expect(viewer.principalRef).toBe('principal-9');
    expect(typeof viewer.publicHost).toBe('string');
    expect(viewer.scopes).toEqual(['public:view']);
    expect(viewer.roles).toEqual(['viewer']);
  });

  it('builds a viewer context with authenticatedViewer and does not treat a plain viewer as operator', () => {
    const viewer = authenticateNonGuest('good-token', connector);
    const context = createPublicViewerContext({
      publicHost: PUBLIC_HOST,
      requestId: 'req-g-auth',
      authenticatedViewer: viewer,
    });
    expect(isPrivilegedOperator(context)).toBe(false);
    expect(isPrivilegedOperator(viewer)).toBe(false);
  });

  it('treats an authenticated viewer with operator role/scope as privileged only through role/scope', () => {
    const operatorConnector: OAuthOidcConnector = {
      name: 'operator-oidc',
      validate: () => ({
        principalRef: 'principal-op',
        scopes: ['operator:admin', 'astral:admin'],
        roles: ['operator', 'admin'],
      }),
    };
    const viewer = authenticateNonGuest('op-token', operatorConnector);
    expect(isPrivilegedOperator(viewer)).toBe(true);
  });
});
