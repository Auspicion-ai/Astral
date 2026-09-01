import { describe, it, expect } from 'vitest';
import http from 'node:http';
import { AddressInfo } from 'node:net';
import { createAstralServer } from '../src/server/index';
import { HostedUnitStore } from '../src/domain/store';
import { AssetStore } from '../src/domain/assets';
import { SiteStore } from '../src/domain/site';
import { AUTH_TOKEN, makePush, makeStore } from './helpers';

/**
 * Unit B — §5.4.1 HTTP surface extension (asset + home routes).
 *
 * Extends `createAstralServer` with:
 *   - GET /<slug>/<asset-path>  asset serving (§5.6, PUBLISHED only)
 *   - GET /                     site-level home (§5.7)
 *   - POST/GET /_astral/units/<unitId>/assets  asset upload/list (§5.6, auth-gated)
 *
 * Fail-states covered:
 *   - §7.7  asset under a non-PUBLISHED unit -> 404
 *   - §7.6  path-traversal asset request -> 400
 *   - §7.13 asset upload for an unknown unit -> 404
 *   - §5.3  unauthenticated asset management call -> 401
 *   - derived: missing asset under a PUBLISHED unit -> 404
 */
function startServer(
  store?: HostedUnitStore,
  assetStore?: AssetStore,
  siteStore?: SiteStore,
): Promise<http.Server> {
  const server = createAstralServer({
    authorizedTokens: [AUTH_TOKEN],
    store,
    assetStore,
    siteStore,
  });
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
    if (opts.body !== undefined) {
      req.write(opts.body);
    }
    req.end();
  });
}

describe('Unit B — HTTP surface extension (§5.4.1)', () => {
  describe('GET / — site-level home (§5.7)', () => {
    it('serves the home listing PUBLISHED units', async () => {
      const store = makeStore();
      store.push(
        makePush({ unitId: 'a', slug: 'about', title: 'About', state: 'PUBLISHED', contentHash: 'h1', revision: 1 }),
      );
      const server = await startServer(store);
      try {
        const res = await request(server, { path: '/' });
        expect(res.status).toBe(200);
        const home = JSON.parse(res.body);
        expect(home.units.map((u: { slug: string }) => u.slug)).toEqual(['about']);
      } finally {
        server.close();
      }
    });

    it('serves the home with the configured site title', async () => {
      const store = makeStore();
      store.push(
        makePush({ unitId: 'a', slug: 'about', title: 'About', state: 'PUBLISHED', contentHash: 'h1', revision: 1 }),
      );
      const siteStore = new SiteStore(store, { title: 'Acme Corp' });
      const server = await startServer(store, undefined, siteStore);
      try {
        const res = await request(server, { path: '/' });
        expect(res.status).toBe(200);
        expect(JSON.parse(res.body).title).toBe('Acme Corp');
      } finally {
        server.close();
      }
    });
  });

  describe('GET /<slug>/<asset-path> — asset serving (§5.6)', () => {
    it('serves an asset for a PUBLISHED unit', async () => {
      const store = makeStore();
      store.push(
        makePush({ unitId: 'u1', slug: 'about', state: 'PUBLISHED', contentHash: 'h1', revision: 1 }),
      );
      const assetStore = new AssetStore(store);
      assetStore.uploadAsset('u1', 'logo.png', 'PNGDATA', { contentType: 'image/png' });
      const server = await startServer(store, assetStore);
      try {
        const res = await request(server, { path: '/about/logo.png' });
        expect(res.status).toBe(200);
        expect(res.body).toBe('PNGDATA');
      } finally {
        server.close();
      }
    });

    it('serves an asset with its content type', async () => {
      const store = makeStore();
      store.push(
        makePush({ unitId: 'u1', slug: 'about', state: 'PUBLISHED', contentHash: 'h1', revision: 1 }),
      );
      const assetStore = new AssetStore(store);
      assetStore.uploadAsset('u1', 'style.css', 'body{}', { contentType: 'text/css' });
      const server = await startServer(store, assetStore);
      try {
        const res = await request(server, { path: '/about/style.css' });
        expect(res.status).toBe(200);
        expect(res.headers['content-type']).toContain('text/css');
      } finally {
        server.close();
      }
    });

    it('returns 404 for an asset under a non-PUBLISHED unit (§7.7)', async () => {
      const store = makeStore();
      store.push(
        makePush({ unitId: 'u1', slug: 'draft', state: 'DRAFT', contentHash: 'h1', revision: 1 }),
      );
      const assetStore = new AssetStore(store);
      assetStore.uploadAsset('u1', 'logo.png', 'A');
      const server = await startServer(store, assetStore);
      try {
        const res = await request(server, { path: '/draft/logo.png' });
        expect(res.status).toBe(404);
      } finally {
        server.close();
      }
    });

    it('returns 400 for a path-traversal asset request (§7.6)', async () => {
      const store = makeStore();
      store.push(
        makePush({ unitId: 'u1', slug: 'about', state: 'PUBLISHED', contentHash: 'h1', revision: 1 }),
      );
      const server = await startServer(store);
      try {
        const res = await request(server, { path: '/about/%2e%2e/%2e%2e/etc/passwd' });
        expect(res.status).toBe(400);
      } finally {
        server.close();
      }
    });

    it('returns 404 for a missing asset under a PUBLISHED unit', async () => {
      const store = makeStore();
      store.push(
        makePush({ unitId: 'u1', slug: 'about', state: 'PUBLISHED', contentHash: 'h1', revision: 1 }),
      );
      const server = await startServer(store);
      try {
        const res = await request(server, { path: '/about/nope.png' });
        expect(res.status).toBe(404);
      } finally {
        server.close();
      }
    });
  });

  describe('asset management routes under /_astral/* (§5.6)', () => {
    it('uploads an asset via POST /_astral/units/<unitId>/assets', async () => {
      const store = makeStore();
      store.push(
        makePush({ unitId: 'u1', slug: 'about', state: 'PUBLISHED', contentHash: 'h1', revision: 1 }),
      );
      const server = await startServer(store);
      try {
        const res = await request(server, {
          method: 'POST',
          path: '/_astral/units/u1/assets',
          headers: { Authorization: `Bearer ${AUTH_TOKEN}` },
          body: JSON.stringify({ path: 'style.css', content: 'body{}', contentType: 'text/css' }),
        });
        expect(res.status).toBe(200);
        const asset = JSON.parse(res.body);
        expect(asset.path).toBe('style.css');
        expect(asset.content).toBe('body{}');
      } finally {
        server.close();
      }
    });

    it('lists assets via GET /_astral/units/<unitId>/assets', async () => {
      const store = makeStore();
      store.push(
        makePush({ unitId: 'u1', slug: 'about', state: 'PUBLISHED', contentHash: 'h1', revision: 1 }),
      );
      const assetStore = new AssetStore(store);
      assetStore.uploadAsset('u1', 'a.css', 'A');
      assetStore.uploadAsset('u1', 'b.js', 'B');
      const server = await startServer(store, assetStore);
      try {
        const res = await request(server, {
          path: '/_astral/units/u1/assets',
          headers: { Authorization: `Bearer ${AUTH_TOKEN}` },
        });
        expect(res.status).toBe(200);
        const list = JSON.parse(res.body);
        expect(list.map((a: { path: string }) => a.path).sort()).toEqual(['a.css', 'b.js']);
      } finally {
        server.close();
      }
    });

    it('rejects an unauthenticated asset management call with 401 (§5.3)', async () => {
      const store = makeStore();
      store.push(
        makePush({ unitId: 'u1', slug: 'about', state: 'PUBLISHED', contentHash: 'h1', revision: 1 }),
      );
      const server = await startServer(store);
      try {
        const res = await request(server, {
          method: 'POST',
          path: '/_astral/units/u1/assets',
          body: JSON.stringify({ path: 'a.css', content: 'A' }),
        });
        expect(res.status).toBe(401);
      } finally {
        server.close();
      }
    });

    it('rejects an asset upload with a path-traversal path (§7.6)', async () => {
      const store = makeStore();
      store.push(
        makePush({ unitId: 'u1', slug: 'about', state: 'PUBLISHED', contentHash: 'h1', revision: 1 }),
      );
      const server = await startServer(store);
      try {
        const res = await request(server, {
          method: 'POST',
          path: '/_astral/units/u1/assets',
          headers: { Authorization: `Bearer ${AUTH_TOKEN}` },
          body: JSON.stringify({ path: '../secret.txt', content: 'x' }),
        });
        expect(res.status).toBe(400);
      } finally {
        server.close();
      }
    });

    it('rejects an asset upload for an unknown unit (§7.13)', async () => {
      const server = await startServer();
      try {
        const res = await request(server, {
          method: 'POST',
          path: '/_astral/units/nope/assets',
          headers: { Authorization: `Bearer ${AUTH_TOKEN}` },
          body: JSON.stringify({ path: 'a.css', content: 'A' }),
        });
        expect(res.status).toBe(404);
      } finally {
        server.close();
      }
    });
  });
});
