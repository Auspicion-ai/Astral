import { describe, it, expect } from 'vitest';
import http from 'node:http';
import { AddressInfo } from 'node:net';
import { createAstralServer } from '../src/server/index';
import { HostedUnitStore } from '../src/domain/store';
import { AssetStore } from '../src/domain/assets';
import { SiteStore } from '../src/domain/site';
import { GraphEditor } from '../src/domain/editor';
import { sanitizeHtml } from '../src/domain/render';
import { assertSafeContent, assertSafeUrl, SsrfBlockedError } from '../src/domain/ssrf';
import { AUTH_TOKEN, makePush, makeStore } from './helpers';

/**
 * Unit B — adversarial-fix regression tests (H1–H16).
 *
 * Each host finding from the adversarial review is fixed in `src/` and pinned
 * here with a regression test proving the fix.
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

const auth = { Authorization: `Bearer ${AUTH_TOKEN}` };

describe('H1 — serving path applies sanitizer + SSRF scan (§7.4/§7.5)', () => {
  it('serves a PUBLISHED unit with sanitized content (XSS)', async () => {
    const store = makeStore();
    store.push(
      makePush({
        unitId: 'u1',
        slug: 'about',
        state: 'PUBLISHED',
        contentHash: 'h1',
        revision: 1,
        graph: {
          nodes: [{ id: 'n1', type: 'text', content: '<script>alert(1)</script>' }],
          edges: [],
        },
      }),
    );
    const server = await startServer(store);
    try {
      const res = await request(server, { path: '/about.json' });
      expect(res.status).toBe(200);
      const unit = JSON.parse(res.body);
      expect(unit.graph.nodes[0].content).not.toContain('<script');
      expect(unit.graph.nodes[0].content).not.toContain('alert(1)');
    } finally {
      server.close();
    }
  });

  it('rejects a PUBLISHED unit whose content references an internal address (SSRF)', async () => {
    const store = makeStore();
    store.push(
      makePush({
        unitId: 'u1',
        slug: 'about',
        state: 'PUBLISHED',
        contentHash: 'h1',
        revision: 1,
        graph: {
          nodes: [{ id: 'n1', type: 'text', content: '<img src="http://169.254.169.254/">' }],
          edges: [],
        },
      }),
    );
    const server = await startServer(store);
    try {
      const res = await request(server, { path: '/about' });
      expect(res.status).toBe(400);
    } finally {
      server.close();
    }
  });

  it('scans served asset content for internal references (SSRF)', async () => {
    const store = makeStore();
    store.push(
      makePush({ unitId: 'u1', slug: 'about', state: 'PUBLISHED', contentHash: 'h1', revision: 1 }),
    );
    const assetStore = new AssetStore(store);
    assetStore.uploadAsset('u1', 'x.html', '<img src="http://169.254.169.254/">');
    const server = await startServer(store, assetStore);
    try {
      const res = await request(server, { path: '/about/x.html' });
      expect(res.status).toBe(400);
    } finally {
      server.close();
    }
  });
});

describe('H2 — asset content-type allowlist + nosniff (§7.4)', () => {
  it('rejects an upload with a disallowed content type', async () => {
    const store = makeStore();
    store.push(
      makePush({ unitId: 'u1', slug: 'about', state: 'PUBLISHED', contentHash: 'h1', revision: 1 }),
    );
    const server = await startServer(store);
    try {
      const res = await request(server, {
        method: 'POST',
        path: '/_astral/units/u1/assets',
        headers: auth,
        body: JSON.stringify({ path: 'x.html', content: '<script>', contentType: 'text/html' }),
      });
      expect(res.status).toBe(400);
    } finally {
      server.close();
    }
  });

  it('serves assets with X-Content-Type-Options: nosniff', async () => {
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
      expect(res.headers['x-content-type-options']).toBe('nosniff');
    } finally {
      server.close();
    }
  });
});

describe('H3 — SSRF IP-encoding bypasses (§7.5)', () => {
  it('blocks decimal/hex/octal IPv4 encodings and IPv4-mapped/full IPv6 loopback', () => {
    expect(() => assertSafeUrl('http://2130706433/')).toThrow(SsrfBlockedError);
    expect(() => assertSafeUrl('http://0x7f000001/')).toThrow(SsrfBlockedError);
    expect(() => assertSafeUrl('http://[::ffff:127.0.0.1]/')).toThrow(SsrfBlockedError);
    expect(() => assertSafeUrl('http://[0:0:0:0:0:0:0:1]/')).toThrow(SsrfBlockedError);
    expect(() => assertSafeUrl('http://169.254.169.254./')).toThrow(SsrfBlockedError);
  });

  it('still allows public URLs', () => {
    expect(() => assertSafeUrl('https://example.com/logo.png')).not.toThrow();
  });
});

describe('H4 — XSS sanitizer bypasses (§7.4)', () => {
  it('strips /-separated event handlers', () => {
    expect(sanitizeHtml('<svg/onload=alert(1)>')).not.toContain('onload');
    expect(sanitizeHtml('<img/onerror=alert(1)>')).not.toContain('onerror');
  });

  it('neutralizes entity-encoded javascript: schemes', () => {
    const out = sanitizeHtml('<a href="javascript&#58;alert(1)">x</a>');
    expect(out).not.toContain('javascript');
  });
});

describe('H5 — editor content hash is SHA-256 (§5.2)', () => {
  it('stores a 64-hex SHA-256 content hash', () => {
    const store = makeStore();
    const editor = new GraphEditor(store, { authToken: AUTH_TOKEN });
    editor.editGraph('u1', { nodes: [{ id: 'n1', type: 'text', content: 'x' }], edges: [] });
    expect(store.get('u1').contentHash).toMatch(/^[0-9a-f]{64}$/);
  });

  it('is canonical: key order does not change the hash (idempotent no-op)', () => {
    const store = makeStore();
    const editor = new GraphEditor(store, { authToken: AUTH_TOKEN });
    editor.editGraph('u1', { nodes: [{ id: 'n1', type: 'text', content: 'x' }], edges: [] });
    const second = editor.editGraph('u1', {
      nodes: [{ content: 'x', type: 'text', id: 'n1' }],
      edges: [],
    });
    expect(second.outcome).toBe('noop');
  });
});

describe('H6 — assertSafeContent unquoted + protocol-relative URLs (§7.5)', () => {
  it('catches unquoted and protocol-relative internal references', () => {
    expect(() => assertSafeContent('<img src=http://169.254.169.254/>')).toThrow(
      SsrfBlockedError,
    );
    expect(() => assertSafeContent('<img src=//169.254.169.254/>')).toThrow(SsrfBlockedError);
  });

  it('allows public protocol-relative references', () => {
    expect(() => assertSafeContent('<img src=//example.com/logo.png>')).not.toThrow();
  });
});

describe('H7 — sanitizer strips iframe/style/object/embed/form/meta/link (§7.4)', () => {
  it('strips dangerous tags', () => {
    const out = sanitizeHtml(
      '<iframe src="x"></iframe><style>body{}</style><object></object><embed><form></form><meta><link>',
    );
    expect(out).not.toContain('iframe');
    expect(out).not.toContain('style');
    expect(out).not.toContain('object');
    expect(out).not.toContain('embed');
    expect(out).not.toContain('form');
    expect(out).not.toContain('meta');
    expect(out).not.toContain('link');
  });
});

describe('H8 — non-string asset content/contentType rejected (§5.6)', () => {
  it('rejects a non-string content with 400', async () => {
    const store = makeStore();
    store.push(
      makePush({ unitId: 'u1', slug: 'about', state: 'PUBLISHED', contentHash: 'h1', revision: 1 }),
    );
    const server = await startServer(store);
    try {
      const res = await request(server, {
        method: 'POST',
        path: '/_astral/units/u1/assets',
        headers: auth,
        body: JSON.stringify({ path: 'a.css', content: 123 }),
      });
      expect(res.status).toBe(400);
    } finally {
      server.close();
    }
  });

  it('rejects a non-string contentType with 400', async () => {
    const store = makeStore();
    store.push(
      makePush({ unitId: 'u1', slug: 'about', state: 'PUBLISHED', contentHash: 'h1', revision: 1 }),
    );
    const server = await startServer(store);
    try {
      const res = await request(server, {
        method: 'POST',
        path: '/_astral/units/u1/assets',
        headers: auth,
        body: JSON.stringify({ path: 'a.css', content: 'A', contentType: 42 }),
      });
      expect(res.status).toBe(400);
    } finally {
      server.close();
    }
  });
});

describe('H9 — site nav validated against PUBLISHED units (§5.7)', () => {
  it('filters configured nav to PUBLISHED slugs only', () => {
    const store = makeStore();
    store.push(
      makePush({ unitId: 'a', slug: 'about', state: 'PUBLISHED', contentHash: 'h1', revision: 1 }),
    );
    store.push(
      makePush({ unitId: 'b', slug: 'draft', state: 'DRAFT', contentHash: 'h2', revision: 2 }),
    );
    store.push(
      makePush({ unitId: 'c', slug: 'unpub', state: 'PUBLISHED', contentHash: 'h3', revision: 3 }),
    );
    store.unpublish('c');
    store.push(
      makePush({ unitId: 'd', slug: 'del', state: 'PUBLISHED', contentHash: 'h4', revision: 4 }),
    );
    store.delete('d');
    const site = new SiteStore(store);
    site.setConfig({
      nav: [
        { slug: 'about' },
        { slug: 'draft' },
        { slug: 'unpub' },
        { slug: 'del' },
        { slug: 'nonexistent' },
        { slug: '..' },
        { slug: '_x' },
      ],
    });
    expect(site.getHome().nav.map((l) => l.slug)).toEqual(['about']);
  });
});

describe('H10 — trailing-slash unit URL (§5.4.1)', () => {
  it('serves the unit at GET /<slug>/', async () => {
    const store = makeStore();
    store.push(
      makePush({ unitId: 'u1', slug: 'about', state: 'PUBLISHED', contentHash: 'h1', revision: 1 }),
    );
    const server = await startServer(store);
    try {
      const res = await request(server, { path: '/about/' });
      expect(res.status).toBe(200);
      expect(res.body).toMatch(/^<!DOCTYPE html>/);
    } finally {
      server.close();
    }
  });
});

describe('H11 — unitId containing / rejected (§5.4.1)', () => {
  it('rejects a push with a / in the unit id', async () => {
    const server = await startServer();
    try {
      const res = await request(server, {
        method: 'POST',
        path: '/_astral/push',
        headers: auth,
        body: JSON.stringify(makePush({ unitId: 'a/b', contentHash: 'h1', revision: 1 })),
      });
      expect(res.status).toBe(400);
    } finally {
      server.close();
    }
  });
});

describe('H12 — publish/unpublish/delete ignore the body (§5.4.1)', () => {
  it('publishes with a non-JSON body (no body parse)', async () => {
    const store = makeStore();
    store.push(
      makePush({ unitId: 'u1', slug: 'about', state: 'DRAFT', contentHash: 'h1', revision: 1 }),
    );
    const server = await startServer(store);
    try {
      const res = await request(server, {
        method: 'POST',
        path: '/_astral/units/u1/publish',
        headers: auth,
        body: 'not-json',
      });
      expect(res.status).toBe(200);
      expect(JSON.parse(res.body).state).toBe('PUBLISHED');
    } finally {
      server.close();
    }
  });

  it('unpublishes with a non-JSON body', async () => {
    const store = makeStore();
    store.push(
      makePush({ unitId: 'u1', slug: 'about', state: 'PUBLISHED', contentHash: 'h1', revision: 1 }),
    );
    const server = await startServer(store);
    try {
      const res = await request(server, {
        method: 'POST',
        path: '/_astral/units/u1/unpublish',
        headers: auth,
        body: 'not-json',
      });
      expect(res.status).toBe(200);
      expect(JSON.parse(res.body).state).toBe('UNPUBLISHED');
    } finally {
      server.close();
    }
  });

  it('deletes with a non-JSON body', async () => {
    const store = makeStore();
    store.push(
      makePush({ unitId: 'u1', slug: 'about', state: 'PUBLISHED', contentHash: 'h1', revision: 1 }),
    );
    const server = await startServer(store);
    try {
      const res = await request(server, {
        method: 'POST',
        path: '/_astral/units/u1/delete',
        headers: auth,
        body: 'not-json',
      });
      expect(res.status).toBe(200);
      expect(JSON.parse(res.body).state).toBe('DELETED');
    } finally {
      server.close();
    }
  });
});

describe('H13 — generic 400 does not leak internal errors (§5.4.1)', () => {
  it('returns a generic message for an unexpected internal error', async () => {
    class ThrowingStore extends HostedUnitStore {
      list() {
        throw new Error('INTERNAL_SECRET_DETAILS');
      }
    }
    const server = await startServer(new ThrowingStore({ authorizedTokens: [AUTH_TOKEN] }));
    try {
      const res = await request(server, { path: '/_astral/units', headers: auth });
      expect(res.status).toBe(400);
      expect(res.body).not.toContain('INTERNAL_SECRET_DETAILS');
      expect(JSON.parse(res.body).error).toBe('bad request');
    } finally {
      server.close();
    }
  });
});

describe('H14 — slug grammar rejects . / .. / control chars (§5.4)', () => {
  it('rejects a push with a `..` slug', async () => {
    const server = await startServer();
    try {
      const res = await request(server, {
        method: 'POST',
        path: '/_astral/push',
        headers: auth,
        body: JSON.stringify(makePush({ unitId: 'u1', slug: '..', contentHash: 'h1', revision: 1 })),
      });
      expect(res.status).toBe(400);
    } finally {
      server.close();
    }
  });

  it('rejects a push with a `.` slug', async () => {
    const server = await startServer();
    try {
      const res = await request(server, {
        method: 'POST',
        path: '/_astral/push',
        headers: auth,
        body: JSON.stringify(makePush({ unitId: 'u1', slug: '.', contentHash: 'h1', revision: 1 })),
      });
      expect(res.status).toBe(400);
    } finally {
      server.close();
    }
  });

  it('rejects a push with a control character in the slug', async () => {
    const server = await startServer();
    try {
      const res = await request(server, {
        method: 'POST',
        path: '/_astral/push',
        headers: auth,
        body: JSON.stringify(makePush({ unitId: 'u1', slug: 'a\u0000b', contentHash: 'h1', revision: 1 })),
      });
      expect(res.status).toBe(400);
    } finally {
      server.close();
    }
  });
});

describe('H15 — whitespace-only asset path rejected (§5.6)', () => {
  it('rejects an upload with a whitespace-only path', async () => {
    const store = makeStore();
    store.push(
      makePush({ unitId: 'u1', slug: 'about', state: 'PUBLISHED', contentHash: 'h1', revision: 1 }),
    );
    const server = await startServer(store);
    try {
      const res = await request(server, {
        method: 'POST',
        path: '/_astral/units/u1/assets',
        headers: auth,
        body: JSON.stringify({ path: '   ', content: 'A' }),
      });
      expect(res.status).toBe(400);
    } finally {
      server.close();
    }
  });
});

describe('H16 — asset path normalized once at upload (§5.6)', () => {
  it('stores the decoded canonical path and serves it', async () => {
    const store = makeStore();
    store.push(
      makePush({ unitId: 'u1', slug: 'about', state: 'PUBLISHED', contentHash: 'h1', revision: 1 }),
    );
    const assetStore = new AssetStore(store);
    assetStore.uploadAsset('u1', 'a%20b.css', 'BODY');
    const server = await startServer(store, assetStore);
    try {
      const res = await request(server, { path: '/about/a%20b.css' });
      expect(res.status).toBe(200);
      expect(res.body).toBe('BODY');
    } finally {
      server.close();
    }
  });

  it('rejects encoded traversal at upload', async () => {
    const store = makeStore();
    store.push(
      makePush({ unitId: 'u1', slug: 'about', state: 'PUBLISHED', contentHash: 'h1', revision: 1 }),
    );
    const server = await startServer(store);
    try {
      const res = await request(server, {
        method: 'POST',
        path: '/_astral/units/u1/assets',
        headers: auth,
        body: JSON.stringify({ path: '%2e%2e/secret.txt', content: 'x' }),
      });
      expect(res.status).toBe(400);
    } finally {
      server.close();
    }
  });
});
