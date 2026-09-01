import { describe, it, expect } from 'vitest';
import http from 'node:http';
import { AddressInfo } from 'node:net';
import { createAstralServer } from '../src/server/index';
import { PublicStore } from '../src/domain/public';
import { AUTH_TOKEN } from './helpers';

/**
 * Unit C — §5.8/§5.9 HTTP surface for public serving status + GUI-only config.
 *
 * Extends `createAstralServer` with:
 *   - GET  /_astral/public-status   read-only PublicStatus (§5.8, §5.9)
 *   - POST /_astral/domain           set custom domain (GUI-only, auth-gated)
 *   - POST /_astral/tls              configure TLS (GUI-only, auth-gated)
 *
 * All `/_astral/*` routes are gated by the Bearer token (§5.3).
 *
 * Fail-states covered:
 *   - §7.14  TLS/domain status unavailable is reported read-only (200 with
 *            `available: false`) until domain/TLS config is resolved
 *   - §5.3   unauthenticated public-status / config call -> 401
 *   - derived: invalid custom domain on the config route -> 400
 *   - derived: invalid TLS mode on the config route -> 400
 */
function startServer(publicStore?: PublicStore): Promise<http.Server> {
  const server = createAstralServer({
    authorizedTokens: [AUTH_TOKEN],
    publicStore,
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

const auth = { Authorization: `Bearer ${AUTH_TOKEN}` };

describe('Unit C — GET /_astral/public-status (§5.8, §5.9)', () => {
  it('returns the read-only PublicStatus for an authenticated caller', async () => {
    const publicStore = new PublicStore({ domain: 'example.com' });
    publicStore.configureTls('lets-encrypt');
    const server = await startServer(publicStore);
    try {
      const res = await request(server, { path: '/_astral/public-status', headers: auth });
      expect(res.status).toBe(200);
      const status = JSON.parse(res.body);
      expect(status.available).toBe(true);
      expect(status.domain).toBe('example.com');
      expect(status.tlsStatus).toEqual({ state: 'configured', mode: 'lets-encrypt' });
    } finally {
      server.close();
    }
  });

  it('rejects an unauthenticated public-status call with 401 (§5.3)', async () => {
    const server = await startServer();
    try {
      const res = await request(server, { path: '/_astral/public-status' });
      expect(res.status).toBe(401);
    } finally {
      server.close();
    }
  });
});

describe('Unit C — POST /_astral/domain (GUI-only, §5.8)', () => {
  it('sets a custom domain for an authenticated caller', async () => {
    const server = await startServer();
    try {
      const res = await request(server, {
        method: 'POST',
        path: '/_astral/domain',
        headers: auth,
        body: JSON.stringify({ domain: 'example.com' }),
      });
      expect(res.status).toBe(200);
      expect(JSON.parse(res.body).domain).toBe('example.com');
    } finally {
      server.close();
    }
  });

  it('rejects an unauthenticated domain config call with 401 (§5.3)', async () => {
    const server = await startServer();
    try {
      const res = await request(server, {
        method: 'POST',
        path: '/_astral/domain',
        body: JSON.stringify({ domain: 'example.com' }),
      });
      expect(res.status).toBe(401);
    } finally {
      server.close();
    }
  });

  it('rejects an invalid custom domain with 400', async () => {
    const server = await startServer();
    try {
      const res = await request(server, {
        method: 'POST',
        path: '/_astral/domain',
        headers: auth,
        body: JSON.stringify({ domain: 'example.com/path' }),
      });
      expect(res.status).toBe(400);
    } finally {
      server.close();
    }
  });
});

describe('Unit C — POST /_astral/tls (GUI-only, §5.8)', () => {
  it('configures TLS for an authenticated caller', async () => {
    const publicStore = new PublicStore({ domain: 'example.com' });
    const server = await startServer(publicStore);
    try {
      const res = await request(server, {
        method: 'POST',
        path: '/_astral/tls',
        headers: auth,
        body: JSON.stringify({ mode: 'self-signed' }),
      });
      expect(res.status).toBe(200);
      expect(JSON.parse(res.body).tlsStatus).toEqual({ state: 'configured', mode: 'self-signed' });
    } finally {
      server.close();
    }
  });

  it('rejects an unauthenticated TLS config call with 401 (§5.3)', async () => {
    const server = await startServer();
    try {
      const res = await request(server, {
        method: 'POST',
        path: '/_astral/tls',
        body: JSON.stringify({ mode: 'lets-encrypt' }),
      });
      expect(res.status).toBe(401);
    } finally {
      server.close();
    }
  });

  it('rejects an invalid TLS mode with 400', async () => {
    const server = await startServer();
    try {
      const res = await request(server, {
        method: 'POST',
        path: '/_astral/tls',
        headers: auth,
        body: JSON.stringify({ mode: 'bogus' }),
      });
      expect(res.status).toBe(400);
    } finally {
      server.close();
    }
  });
});

describe('Unit C — §7.14 TLS/domain status unavailable', () => {
  it('reports the unavailable state read-only (200) when nothing is configured', async () => {
    const server = await startServer();
    try {
      const res = await request(server, { path: '/_astral/public-status', headers: auth });
      expect(res.status).toBe(200);
      const status = JSON.parse(res.body);
      expect(status.available).toBe(false);
      expect(status.tlsStatus.state).toBe('unavailable');
    } finally {
      server.close();
    }
  });

  it('reports available once domain + TLS are configured', async () => {
    const publicStore = new PublicStore();
    const server = await startServer(publicStore);
    try {
      await request(server, {
        method: 'POST',
        path: '/_astral/domain',
        headers: auth,
        body: JSON.stringify({ domain: 'example.com' }),
      });
      await request(server, {
        method: 'POST',
        path: '/_astral/tls',
        headers: auth,
        body: JSON.stringify({ mode: 'lets-encrypt' }),
      });
      const res = await request(server, { path: '/_astral/public-status', headers: auth });
      expect(res.status).toBe(200);
      expect(JSON.parse(res.body).available).toBe(true);
    } finally {
      server.close();
    }
  });
});
