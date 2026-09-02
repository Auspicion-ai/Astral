import { describe, it, expect } from 'vitest';
import http from 'node:http';
import { AddressInfo } from 'node:net';
import { createAstralServer } from '../src/server/index';
import { HostedUnitStore } from '../src/domain/store';
import { AUTH_TOKEN, makePush, makeStore } from './helpers';

/**
 * Unit A — §5.3/§5.4 HTTP server layer.
 *
 * Exercises the `/_astral/*` management surface (auth gate, body parsing,
 * error mapping), the body-size cap, and `GET /<slug>` serving. This is the
 * umbrella suite for the server-layer adversarial findings (H2/H8/H12/H14/H15).
 */

function startServer(store?: HostedUnitStore, maxBodyBytes?: number): Promise<http.Server> {
  const server = createAstralServer({
    authorizedTokens: [AUTH_TOKEN],
    store,
    maxBodyBytes,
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

function request(server: http.Server, opts: ReqOptions): Promise<{ status: number; body: string }> {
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
        res.on('end', () => resolve({ status: res.statusCode ?? 0, body: data }));
      },
    );
    req.on('error', reject);
    if (opts.body !== undefined) {
      req.write(opts.body);
    }
    req.end();
  });
}

describe('Unit A — HTTP server layer (§5.3/§5.4)', () => {
  it('rejects an anonymous management call with 401 (§5.3)', async () => {
    const server = await startServer();
    try {
      const res = await request(server, { path: '/_astral/units' });
      expect(res.status).toBe(401);
    } finally {
      server.close();
    }
  });

  it('accepts an authorized management call (§5.3)', async () => {
    const server = await startServer();
    try {
      const res = await request(server, {
        path: '/_astral/units',
        headers: { Authorization: `Bearer ${AUTH_TOKEN}` },
      });
      expect(res.status).toBe(200);
      expect(JSON.parse(res.body)).toEqual([]);
    } finally {
      server.close();
    }
  });

  it('rejects a request body over the size cap with 413 (§5.3)', async () => {
    const server = await startServer(undefined, 16);
    try {
      const res = await request(server, {
        method: 'POST',
        path: '/_astral/push',
        headers: { Authorization: `Bearer ${AUTH_TOKEN}` },
        body: JSON.stringify(makePush({ contentHash: 'x'.repeat(200) })),
      });
      expect(res.status).toBe(413);
    } finally {
      server.close();
    }
  });

  it('reads a chunked-encoding POST body (no content-length) (§5.3)', async () => {
    const store = makeStore();
    store.push(makePush({ unitId: 'u1', contentHash: 'h1', revision: 1 }));
    const server = await startServer(store);
    try {
      const res = await request(server, {
        method: 'POST',
        path: '/_astral/units/u1/metadata',
        headers: { Authorization: `Bearer ${AUTH_TOKEN}` },
        body: JSON.stringify({ title: 'Chunked Title' }),
      });
      expect(res.status).toBe(200);
      expect(JSON.parse(res.body).title).toBe('Chunked Title');
    } finally {
      server.close();
    }
  });

  it('maps UnitNotFoundError to 404 (§7.13)', async () => {
    const server = await startServer();
    try {
      const res = await request(server, {
        path: '/_astral/units/nope',
        headers: { Authorization: `Bearer ${AUTH_TOKEN}` },
      });
      expect(res.status).toBe(404);
    } finally {
      server.close();
    }
  });

  it('maps DuplicateSlugError to 409 (§7.9)', async () => {
    const store = makeStore();
    store.push(makePush({ unitId: 'a', slug: 'x', state: 'PUBLISHED', contentHash: 'h1', revision: 1 }));
    store.push(makePush({ unitId: 'b', slug: 'y', state: 'DRAFT', contentHash: 'h2', revision: 2 }));
    const server = await startServer(store);
    try {
      const res = await request(server, {
        method: 'POST',
        path: '/_astral/units/b/metadata',
        headers: { Authorization: `Bearer ${AUTH_TOKEN}` },
        body: JSON.stringify({ slug: 'x' }),
      });
      expect(res.status).toBe(409);
    } finally {
      server.close();
    }
  });

  it('maps InvalidStateTransitionError to 409 (§7.10)', async () => {
    const store = makeStore();
    store.push(makePush({ unitId: 'u1', state: 'PUBLISHED', contentHash: 'h1', revision: 1 }));
    store.delete('u1');
    const server = await startServer(store);
    try {
      const res = await request(server, {
        method: 'POST',
        path: '/_astral/units/u1/publish',
        headers: { Authorization: `Bearer ${AUTH_TOKEN}` },
      });
      expect(res.status).toBe(409);
    } finally {
      server.close();
    }
  });

  it('returns a generic 400 for malformed percent-encoding (§5.4)', async () => {
    const server = await startServer();
    try {
      const res = await request(server, { path: '/%zz' });
      expect(res.status).toBe(400);
    } finally {
      server.close();
    }
  });

  it('serves a PUBLISHED unit at GET /<slug> as rendered HTML (SSR, §5.4)', async () => {
    const store = makeStore();
    store.push(makePush({ unitId: 'u1', slug: 'about', state: 'PUBLISHED', contentHash: 'h1', revision: 1 }));
    const server = await startServer(store);
    try {
      const res = await request(server, { path: '/about' });
      expect(res.status).toBe(200);
      expect(res.body).toMatch(/^<!DOCTYPE html>/);
      expect(res.body).toContain('<title>');
    } finally {
      server.close();
    }
  });

  it('serves a PUBLISHED unit at GET /<slug>.json as JSON (§5.4)', async () => {
    const store = makeStore();
    store.push(makePush({ unitId: 'u1', slug: 'about', state: 'PUBLISHED', contentHash: 'h1', revision: 1 }));
    const server = await startServer(store);
    try {
      const res = await request(server, { path: '/about.json' });
      expect(res.status).toBe(200);
      expect(JSON.parse(res.body).unitId).toBe('u1');
    } finally {
      server.close();
    }
  });

  it('pushes a unit through the /_astral/push endpoint (§5.2)', async () => {
    const server = await startServer();
    try {
      const res = await request(server, {
        method: 'POST',
        path: '/_astral/push',
        headers: { Authorization: `Bearer ${AUTH_TOKEN}` },
        body: JSON.stringify(
          makePush({ unitId: 'u1', state: 'PUBLISHED', contentHash: 'h1', revision: 1 }),
        ),
      });
      expect(res.status).toBe(200);
      expect(JSON.parse(res.body).outcome).toBe('created');
    } finally {
      server.close();
    }
  });
});
