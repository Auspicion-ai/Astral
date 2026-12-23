import { describe, it, expect } from 'vitest';
import http from 'node:http';
import { AddressInfo } from 'node:net';
import { createAstralAppServer } from '../src/server/index';
import { PublicStore } from '../src/domain/public';
import { AUTH_TOKEN } from './helpers';

/**
 * Unit C — revised HTTP surface: read-only public-status stays on the app
 * surface; security-config routes moved to operator-origin /_operator/* and
 * old app-origin /_astral/domain and /_astral/tls are removed (AR-04/AR-06).
 */

function startServer(publicStore?: PublicStore): Promise<http.Server> {
  const server = createAstralAppServer({
    authorizedTokens: [AUTH_TOKEN],
    publicStore,
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server)));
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
    if (opts.body !== undefined) req.write(opts.body);
    req.end();
  });
}

const auth = { Authorization: `Bearer ${AUTH_TOKEN}` };

describe('Unit C — GET /_astral/public-status (§5.8, §5.9)', () => {
  it('returns read-only status for an authenticated caller', async () => {
    const publicStore = new PublicStore();
    publicStore.configureTls({
      mode: 'native',
      listenerBound: true,
      domainBindings: [{ domain: 'example.com', certificateSecretRef: 'vault://tls/example.com/cert' }],
    });
    const server = await startServer(publicStore);
    try {
      const res = await request(server, { path: '/_astral/public-status', headers: auth });
      expect(res.status).toBe(200);
      const status = JSON.parse(res.body);
      expect(status.available).toBe(true);
      expect(status.tlsStatus.mode).toBe('native');
    } finally {
      server.close();
    }
  });

  it('rejects an unauthenticated public-status call with 401', async () => {
    const server = await startServer();
    try {
      const res = await request(server, { path: '/_astral/public-status' });
      expect(res.status).toBe(401);
    } finally {
      server.close();
    }
  });
});

describe('Unit C — old app-origin security-config routes are removed', () => {
  it('returns 404 for POST /_astral/domain and /_astral/tls', async () => {
    const publicStore = new PublicStore();
    const server = await startServer(publicStore);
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
        body: JSON.stringify({ mode: 'disabled' }),
      });
      expect(tls.status).toBe(404);
      expect(publicStore.getPublicStatus().available).toBe(false);
    } finally {
      server.close();
    }
  });
});

describe('Unit C — §7.14 TLS/domain status unavailable read-only', () => {
  it('reports unavailable when nothing is configured', async () => {
    const server = await startServer();
    try {
      const res = await request(server, { path: '/_astral/public-status', headers: auth });
      const status = JSON.parse(res.body);
      expect(status.available).toBe(false);
      expect(status.tlsStatus.mode).toBe('disabled');
    } finally {
      server.close();
    }
  });

  it('reports available once native domain + TLS are configured', async () => {
    const publicStore = new PublicStore();
    publicStore.configureTls({
      mode: 'native',
      listenerBound: true,
      domainBindings: [{ domain: 'example.com', selfSigned: true }],
    });
    const server = await startServer(publicStore);
    try {
      const res = await request(server, { path: '/_astral/public-status', headers: auth });
      expect(res.status).toBe(200);
      expect(JSON.parse(res.body).available).toBe(true);
    } finally {
      server.close();
    }
  });
});
