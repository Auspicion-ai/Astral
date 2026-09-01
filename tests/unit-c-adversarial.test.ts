import { describe, it, expect } from 'vitest';
import http from 'node:http';
import { AddressInfo } from 'node:net';
import { createAstralServer } from '../src/server/index';
import {
  InvalidTlsConfigError,
  InvalidTlsModeError,
  MalformedDomainError,
  PublicStore,
  TlsMode,
} from '../src/domain/public';
import { AUTH_TOKEN } from './helpers';

/**
 * Unit C — adversarial-fix regression tests (H1–H3).
 *
 * Each host finding from the adversarial review is fixed in `src/` and pinned
 * here with a regression test proving the fix.
 *
 *   H1 (§7.14) — a present-but-unparseable `certExpiresAt` must NOT report the
 *                public path as available; it is treated as unavailable.
 *   H2 (§5.8)  — `setCustomDomain` must reject malformed domains (control
 *                chars, `..`, no-dot, `_`-prefixed labels, ports, internal
 *                whitespace).
 *   H3 (§5.4.1) — an invalid TLS mode must yield a typed error mapped to a
 *                specific 400 message (mirroring `MalformedDomainError`).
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

describe('H1 — unparseable certExpiresAt is unavailable (§7.14)', () => {
  it('reports unavailable for an invalid-date certExpiresAt (not available)', () => {
    const store = new PublicStore({ domain: 'example.com' });
    store.configureTls('lets-encrypt', 'not-a-date');
    const status = store.getPublicStatus();
    expect(status.available).toBe(false);
    expect(status.tlsStatus.state).toBe('unavailable');
    expect(status.reason).toMatch(/invalid|expired/i);
  });

  it('reports unavailable for a malformed ISO certExpiresAt (not available)', () => {
    const store = new PublicStore({ domain: 'example.com' });
    store.configureTls('self-signed', '2020-13-99T99:99:99.000Z'); // unparseable
    const status = store.getPublicStatus();
    expect(status.available).toBe(false);
    expect(status.tlsStatus.state).toBe('unavailable');
  });

  it('rejects a non-string certExpiresAt in configureTls', () => {
    const store = new PublicStore({ domain: 'example.com' });
    expect(() =>
      store.configureTls('lets-encrypt', 12345 as unknown as string),
    ).toThrow(InvalidTlsConfigError);
  });

  it('rejects a non-string certExpiresAt on the POST /_astral/tls route with 400', async () => {
    const server = await startServer();
    try {
      const res = await request(server, {
        method: 'POST',
        path: '/_astral/tls',
        headers: auth,
        body: JSON.stringify({ mode: 'lets-encrypt', certExpiresAt: 12345 }),
      });
      expect(res.status).toBe(400);
    } finally {
      server.close();
    }
  });

  it('still reports available for a future certExpiresAt', () => {
    const store = new PublicStore({ domain: 'example.com' });
    const future = new Date(Date.now() + 86_400_000).toISOString();
    store.configureTls('lets-encrypt', future);
    expect(store.getPublicStatus().available).toBe(true);
  });
});

describe('H2 — setCustomDomain rejects malformed domains (§5.8)', () => {
  const malformed: Array<[string, string]> = [
    ['control character', 'example.com\u0000'],
    ['newline', 'exa\nmple.com'],
    ['double dot', 'example..com'],
    ['no dot (single label)', 'nodot'],
    ['underscore-prefixed label', '_example.com'],
    ['port', 'example.com:8080'],
    ['internal whitespace', 'exa mple.com'],
    ['leading dot', '.example.com'],
    ['trailing dot', 'example.com.'],
    ['non-ASCII (IDN)', 'bücher.de'],
  ];

  for (const [label, domain] of malformed) {
    it(`rejects a domain with ${label}: ${JSON.stringify(domain)}`, () => {
      const store = new PublicStore();
      expect(() => store.setCustomDomain(domain)).toThrow(MalformedDomainError);
    });
  }

  it('accepts well-formed multi-label domains', () => {
    const store = new PublicStore();
    expect(store.setCustomDomain('example.com').domain).toBe('example.com');
    expect(store.setCustomDomain('sub.example.com').domain).toBe('sub.example.com');
    expect(store.setCustomDomain('example.co.uk').domain).toBe('example.co.uk');
  });

  it('rejects a malformed domain on the POST /_astral/domain route with 400', async () => {
    const server = await startServer();
    try {
      const res = await request(server, {
        method: 'POST',
        path: '/_astral/domain',
        headers: auth,
        body: JSON.stringify({ domain: 'example..com' }),
      });
      expect(res.status).toBe(400);
    } finally {
      server.close();
    }
  });
});

describe('H3 — invalid TLS mode yields a typed error (§5.4.1)', () => {
  it('throws InvalidTlsModeError for an invalid mode', () => {
    const store = new PublicStore();
    expect(() => store.configureTls('bogus' as TlsMode)).toThrow(InvalidTlsModeError);
  });

  it('maps InvalidTlsModeError to a specific 400 message on the route', async () => {
    const server = await startServer();
    try {
      const res = await request(server, {
        method: 'POST',
        path: '/_astral/tls',
        headers: auth,
        body: JSON.stringify({ mode: 'bogus' }),
      });
      expect(res.status).toBe(400);
      expect(JSON.parse(res.body).error).toBe('invalid tls mode');
    } finally {
      server.close();
    }
  });
});
