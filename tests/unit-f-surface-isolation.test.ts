import { describe, it, expect } from 'vitest';
import http from 'node:http';
import { AddressInfo } from 'node:net';
import {
  createAstralAppServer,
  createAstralPublicServer,
  createAstralServer,
  validateHostSeparation,
} from '../src/server/index';
import { HostOriginError, PublicStore } from '../src/domain/public';
import { AssetStore } from '../src/domain/assets';
import { SiteStore } from '../src/domain/site';
import { HostedUnitStore } from '../src/domain/store';
import { AUTH_TOKEN, makePush, makeStore } from './helpers';

/**
 * Unit F — F.1 surface split (§4.1, §4.4, §6.14; AR-04).
 *
 * Split listener contract:
 *   - createAstralPublicServer(options): public-only routes + strict public
 *     headers; no management/MCP/operator/auth/channel/bootstrap fallthrough
 *     and no operator cookies.
 *   - createAstralAppServer(options): management/push/MCP/operator routes;
 *     never serves public unit/home/asset routes; old app-origin
 *     /_astral/domain and /_astral/tls are gone (404).
 *   - validateHostSeparation: public/app/operator hosts must all be distinct.
 *   - Host/Origin refusal when hosts are configured.
 */

const PUBLIC_HOST = 'public.astral.test';
const APP_HOST = 'app.astral.test';
const OPERATOR_HOST = 'operator.astral.test';

function listen(server: http.Server): Promise<http.Server> {
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve(server));
  });
}

interface ReqOptions {
  method?: string;
  path: string;
  headers?: Record<string, string>;
  body?: string;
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
    if (opts.body !== undefined) req.write(opts.body);
    req.end();
  });
}

function seedPublished(): {
  store: HostedUnitStore;
  assetStore: AssetStore;
  siteStore: SiteStore;
  publicStore: PublicStore;
} {
  const store = makeStore();
  store.push(
    makePush({
      unitId: 'u1',
      slug: 'about',
      title: 'About',
      state: 'PUBLISHED',
      contentHash: 'h1',
      revision: 1,
    }),
  );
  const assetStore = new AssetStore(store);
  assetStore.uploadAsset('u1', 'logo.png', 'PNGDATA', { contentType: 'image/png' });
  const siteStore = new SiteStore(store, { title: 'Acme Corp' });
  const publicStore = new PublicStore();
  return { store, assetStore, siteStore, publicStore };
}

const auth = { Authorization: `Bearer ${AUTH_TOKEN}` };

function headerValue(
  headers: http.IncomingHttpHeaders,
  name: string,
): string {
  const value = headers[name.toLowerCase()];
  if (Array.isArray(value)) return value.join('; ');
  return value ?? '';
}

describe('Unit F.1 — public listener serves only public routes (§4.1, AR-04)', () => {
  it('serves GET / as sanitized public HTML by default with strict public headers', async () => {
    const { store, assetStore, siteStore, publicStore } = seedPublished();
    const server = await listen(
      createAstralPublicServer({
        authorizedTokens: [AUTH_TOKEN],
        store,
        assetStore,
        siteStore,
        publicStore,
      }),
    );
    try {
      const res = await request(server, { path: '/' });
      expect(res.status).toBe(200);
      expect(headerValue(res.headers, 'content-type')).toMatch(/text\/html/i);
      expect(res.body).toContain('hello'); // graph node content rendered
      const csp = headerValue(res.headers, 'content-security-policy');
      expect(csp).toContain("default-src 'none'");
      expect(csp).toContain("frame-ancestors 'none'");
      expect(csp).not.toContain('unsafe-inline');
      expect(csp).not.toContain('unsafe-eval');
      expect(headerValue(res.headers, 'referrer-policy')).toBe('no-referrer');
      expect(headerValue(res.headers, 'x-content-type-options')).toBe('nosniff');
      expect(headerValue(res.headers, 'cache-control')).toContain('no-store');
      expect(headerValue(res.headers, 'set-cookie')).not.toContain('provident_operator_admin');
    } finally {
      server.close();
    }
  });

  it('serves GET / as JSON via Accept: application/json and ?format=json', async () => {
    const { store, assetStore, siteStore, publicStore } = seedPublished();
    const server = await listen(
      createAstralPublicServer({
        authorizedTokens: [AUTH_TOKEN],
        store,
        assetStore,
        siteStore,
        publicStore,
      }),
    );
    try {
      const acceptJson = await request(server, {
        path: '/',
        headers: { Accept: 'application/json' },
      });
      expect(acceptJson.status).toBe(200);
      expect(JSON.parse(acceptJson.body).units.map((u: { slug: string }) => u.slug)).toEqual([
        'about',
      ]);

      const queryJson = await request(server, { path: '/?format=json' });
      expect(queryJson.status).toBe(200);
      expect(JSON.parse(queryJson.body).units.map((u: { slug: string }) => u.slug)).toEqual([
        'about',
      ]);
    } finally {
      server.close();
    }
  });

  it('serves GET /<slug>, GET /<slug>.json, and GET /<slug>/<asset-path>', async () => {
    const { store, assetStore, siteStore, publicStore } = seedPublished();
    const server = await listen(
      createAstralPublicServer({
        authorizedTokens: [AUTH_TOKEN],
        store,
        assetStore,
        siteStore,
        publicStore,
      }),
    );
    try {
      const page = await request(server, { path: '/about' });
      expect(page.status).toBe(200);
      expect(headerValue(page.headers, 'content-type')).toMatch(/text\/html/i);
      expect(page.body).toContain('hello');
      expect(headerValue(page.headers, 'cache-control')).toContain('no-store');
      expect(headerValue(page.headers, 'x-content-type-options')).toBe('nosniff');

      const json = await request(server, { path: '/about.json' });
      expect(json.status).toBe(200);
      expect(JSON.parse(json.body).slug).toBe('about');

      const asset = await request(server, { path: '/about/logo.png' });
      expect(asset.status).toBe(200);
      expect(asset.body).toBe('PNGDATA');
      expect(headerValue(asset.headers, 'content-type')).toBe('image/png');
      expect(headerValue(asset.headers, 'x-content-type-options')).toBe('nosniff');
      expect(headerValue(asset.headers, 'cache-control')).toMatch(/public/);
    } finally {
      server.close();
    }
  });

  it('returns 404 for reserved /.well-known/acme-challenge/* and never falls through', async () => {
    const { store, assetStore, siteStore, publicStore } = seedPublished();
    const server = await listen(
      createAstralPublicServer({
        authorizedTokens: [AUTH_TOKEN],
        store,
        assetStore,
        siteStore,
        publicStore,
      }),
    );
    try {
      const res = await request(server, { path: '/.well-known/acme-challenge/token-123' });
      expect(res.status).toBe(404);
      expect(res.body).not.toContain('PNGDATA');
    } finally {
      server.close();
    }
  });

  it('refuses /mcp, /_astral/*, /_operator/*, /auth/*, /channel/*, /bootstrap/* with no unit fallthrough', async () => {
    const { store, assetStore, siteStore, publicStore } = seedPublished();
    const server = await listen(
      createAstralPublicServer({
        authorizedTokens: [AUTH_TOKEN],
        store,
        assetStore,
        siteStore,
        publicStore,
      }),
    );
    try {
      const reservedPaths = [
        '/mcp',
        '/_astral/units',
        '/_astral/public-status',
        '/_astral/push',
        '/_operator/astral/domain',
        '/auth/login',
        '/channel/anything',
        '/bootstrap/join',
      ];
      for (const path of reservedPaths) {
        const res = await request(server, { path });
        expect([401, 403, 404]).toContain(res.status);
        expect(res.body).not.toContain('PNGDATA');
        expect(res.body).not.toContain('hello');
        expect(headerValue(res.headers, 'set-cookie')).not.toContain(
          'provident_operator_admin',
        );
      }

      // A bearer credential on the public listener must not reach management.
      const push = await request(server, {
        method: 'POST',
        path: '/_astral/push',
        headers: { ...auth, 'Content-Type': 'application/json' },
        body: JSON.stringify(
          makePush({
            unitId: 'public-pushed',
            slug: 'public-pushed',
            state: 'PUBLISHED',
            contentHash: 'h9',
            revision: 1,
          }),
        ),
      });
      expect([401, 403, 404]).toContain(push.status);
      expect(store.list().map((u) => u.unitId)).not.toContain('public-pushed');
    } finally {
      server.close();
    }
  });

  it('never exposes read-only public status on the public origin', async () => {
    const { store, assetStore, siteStore, publicStore } = seedPublished();
    const server = await listen(
      createAstralPublicServer({
        authorizedTokens: [AUTH_TOKEN],
        store,
        assetStore,
        siteStore,
        publicStore,
      }),
    );
    try {
      const res = await request(server, { path: '/_astral/public-status', headers: auth });
      expect([401, 403, 404]).toContain(res.status);
      expect(res.body).not.toContain('"available"');
    } finally {
      server.close();
    }
  });
});

describe('Unit F.1 — app listener serves management/MCP/operator, not public units (AR-04)', () => {
  it('serves management and MCP with Bearer auth and refuses public unit/home/asset routes', async () => {
    const { store, assetStore, siteStore, publicStore } = seedPublished();
    const server = await listen(
      createAstralAppServer({
        authorizedTokens: [AUTH_TOKEN],
        store,
        assetStore,
        siteStore,
        publicStore,
      }),
    );
    try {
      const units = await request(server, { path: '/_astral/units', headers: auth });
      expect(units.status).toBe(200);
      expect(JSON.parse(units.body).map((u: { slug: string }) => u.slug)).toEqual(['about']);

      const status = await request(server, { path: '/_astral/public-status', headers: auth });
      expect(status.status).toBe(200);
      expect(JSON.parse(status.body)).toHaveProperty('tlsStatus');

      const mcp = await request(server, {
        method: 'POST',
        path: '/_astral/mcp',
        headers: { ...auth, 'Content-Type': 'application/json' },
        body: JSON.stringify({ tool: 'astral_list_units', args: {} }),
      });
      expect(mcp.status).toBe(200);
      expect(JSON.parse(mcp.body)).toHaveProperty('result');

      // No public unit/home/asset serving on the app listener.
      for (const path of ['/', '/about', '/about.json', '/about/logo.png']) {
        const res = await request(server, { path });
        expect(res.status).toBe(404);
      }

      // Management remains Bearer-gated.
      const noAuth = await request(server, { path: '/_astral/units' });
      expect(noAuth.status).toBe(401);
    } finally {
      server.close();
    }
  });

  it('removes old app-origin /_astral/domain and /_astral/tls routes (404)', async () => {
    const { store, assetStore, siteStore, publicStore } = seedPublished();
    const server = await listen(
      createAstralAppServer({
        authorizedTokens: [AUTH_TOKEN],
        store,
        assetStore,
        siteStore,
        publicStore,
      }),
    );
    try {
      const domain = await request(server, {
        method: 'POST',
        path: '/_astral/domain',
        headers: { ...auth, 'Content-Type': 'application/json' },
        body: JSON.stringify({ domain: 'example.com' }),
      });
      expect(domain.status).toBe(404);

      const tls = await request(server, {
        method: 'POST',
        path: '/_astral/tls',
        headers: { ...auth, 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: 'native', listenerBound: true }),
      });
      expect(tls.status).toBe(404);
      expect(publicStore.getPublicStatus().available).toBe(false);
    } finally {
      server.close();
    }
  });

  it('isolates routes when public and app servers listen on separate listeners', async () => {
    const { store, assetStore, siteStore, publicStore } = seedPublished();
    const publicServer = await listen(
      createAstralPublicServer({
        authorizedTokens: [AUTH_TOKEN],
        store,
        assetStore,
        siteStore,
        publicStore,
      }),
    );
    const appServer = await listen(
      createAstralAppServer({
        authorizedTokens: [AUTH_TOKEN],
        store,
        assetStore,
        siteStore,
        publicStore,
      }),
    );
    try {
      expect((await request(publicServer, { path: '/about' })).status).toBe(200);
      expect((await request(publicServer, { path: '/_astral/units', headers: auth })).status).not.toBe(200);

      expect((await request(appServer, { path: '/about' })).status).toBe(404);
      expect((await request(appServer, { path: '/_astral/units', headers: auth })).status).toBe(200);
    } finally {
      publicServer.close();
      appServer.close();
    }
  });
});

describe('Unit F.1 — Host separation validation and hostile Host refusal (AR-04)', () => {
  it('accepts distinct public/app/operator hosts', () => {
    expect(() =>
      validateHostSeparation({
        publicHost: PUBLIC_HOST,
        appHost: APP_HOST,
        operatorHost: OPERATOR_HOST,
      }),
    ).not.toThrow();
  });

  it('refuses equal or missing hosts with typed HostOriginError', () => {
    const cases: Array<Record<string, string | undefined>> = [
      { publicHost: APP_HOST, appHost: APP_HOST, operatorHost: OPERATOR_HOST },
      { publicHost: PUBLIC_HOST, appHost: APP_HOST, operatorHost: APP_HOST },
      { publicHost: PUBLIC_HOST, appHost: PUBLIC_HOST, operatorHost: PUBLIC_HOST },
      { publicHost: PUBLIC_HOST, appHost: APP_HOST, operatorHost: undefined },
      { publicHost: '', appHost: APP_HOST, operatorHost: OPERATOR_HOST },
    ];
    for (const input of cases) {
      let err: unknown;
      try {
        validateHostSeparation(input as never);
      } catch (e) {
        err = e;
      }
      expect(err).toBeInstanceOf(HostOriginError);
      const reason = (err as { reason?: string }).reason;
      expect(['host-origin-refused', 'config-invalid']).toContain(reason);
    }
  });

  it('refuses creating a public server whose publicHost equals appHost', () => {
    let err: unknown;
    try {
      createAstralPublicServer({
        authorizedTokens: [AUTH_TOKEN],
        publicHost: APP_HOST,
        appHost: APP_HOST,
        operatorHost: OPERATOR_HOST,
      });
    } catch (e) {
      err = e;
    }
    expect(err).toBeInstanceOf(HostOriginError);
    expect(['host-origin-refused', 'config-invalid']).toContain((err as { reason?: string }).reason);
  });

  it('accepts matching public Host and refuses mismatch/hostile Host on the public listener', async () => {
    const { store, assetStore, siteStore, publicStore } = seedPublished();
    const server = await listen(
      createAstralPublicServer({
        authorizedTokens: [AUTH_TOKEN],
        store,
        assetStore,
        siteStore,
        publicStore,
        publicHost: PUBLIC_HOST,
        appHost: APP_HOST,
        operatorHost: OPERATOR_HOST,
      }),
    );
    try {
      const ok = await request(server, { path: '/about', headers: { Host: PUBLIC_HOST } });
      expect(ok.status).toBe(200);

      for (const hostile of [APP_HOST, OPERATOR_HOST, 'evil.example']) {
        const res = await request(server, { path: '/about', headers: { Host: hostile } });
        expect(res.status).toBe(403);
        expect(res.body).not.toContain('hello');
      }
    } finally {
      server.close();
    }
  });

  it('refuses app listener requests with a non-app Host when hosts are configured', async () => {
    const { store, assetStore, siteStore, publicStore } = seedPublished();
    const server = await listen(
      createAstralAppServer({
        authorizedTokens: [AUTH_TOKEN],
        store,
        assetStore,
        siteStore,
        publicStore,
        publicHost: PUBLIC_HOST,
        appHost: APP_HOST,
        operatorHost: OPERATOR_HOST,
      }),
    );
    try {
      const ok = await request(server, {
        path: '/_astral/units',
        headers: { ...auth, Host: APP_HOST },
      });
      expect(ok.status).toBe(200);

      for (const hostile of [PUBLIC_HOST, OPERATOR_HOST, 'evil.example']) {
        const res = await request(server, {
          path: '/_astral/units',
          headers: { ...auth, Host: hostile },
        });
        expect(res.status).toBe(403);
      }
    } finally {
      server.close();
    }
  });

  it('keeps the legacy combined createAstralServer export available for the quick-start harness', () => {
    expect(typeof createAstralServer).toBe('function');
  });
});
