import { describe, it, expect } from 'vitest';
import http from 'node:http';
import { AddressInfo } from 'node:net';
import { HostedUnitStore } from '../src/domain/store';
import { SiteStore } from '../src/domain/site';
import { PresentationStore } from '../src/domain/presentation';
import { PushRequest } from '../src/domain/types';
import { GUEST_COOKIE_NAME } from '../src/reference/guest';
import {
  createAstralPublicServer,
  createAstralServer,
} from '../src/server/index';
import { makeGraph, AUTH_TOKEN } from './helpers';

/**
 * Unit G — public HTTP surface: guest cookie flow, public home (HTML/JSON),
 * projection HTML, visibility gating, and guest isolation from management/MCP
 * surfaces (§4.1.1, §5.4, §5.7, §5.10, §5.11, §6.13, §G.2).
 */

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
  store.push(
    pushRequest({
      unitId: 'about',
      slug: 'about',
      title: 'About Us',
      visibility: 'public',
      graph: makeGraph({
        nodes: [
          {
            id: 'n1',
            type: 'text',
            content: '<p>About Hello</p><script>alert(1)</script>',
          },
        ],
      }),
    }),
  );
  store.push(
    pushRequest({
      unitId: 'contact',
      slug: 'contact',
      title: 'Contact Us',
      visibility: 'public',
      graph: makeGraph({ nodes: [{ id: 'n1', type: 'text', content: 'Contact content' }] }),
    }),
  );
  store.push(
    pushRequest({
      unitId: 'draft',
      slug: 'draft-page',
      title: 'Draft Secret',
      state: 'DRAFT',
    }),
  );
  store.push(
    pushRequest({
      unitId: 'members',
      slug: 'members',
      title: 'Members Secret',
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

function startAppServer(store: HostedUnitStore): Promise<http.Server> {
  const server = createAstralServer({ authorizedTokens: [AUTH_TOKEN], store });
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

function setCookies(headers: http.IncomingHttpHeaders): string[] {
  const raw = headers['set-cookie'];
  if (!raw) return [];
  return Array.isArray(raw) ? raw : [raw];
}

function cookieNames(cookies: string[]): string[] {
  return cookies.map((c) => c.split('=')[0].trim());
}

function normalizeHeaders(headers: http.IncomingHttpHeaders): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(headers)) {
    out[k.toLowerCase()] = Array.isArray(v) ? v.join(', ') : String(v ?? '');
  }
  return out;
}

function expectPublicHtmlHeaders(headers: http.IncomingHttpHeaders): void {
  const h = normalizeHeaders(headers);
  const csp = (h['content-security-policy'] ?? '').toLowerCase();
  expect(csp).toContain("default-src 'none'");
  expect(csp).toContain("script-src 'none'");
  expect(csp).toContain("frame-ancestors 'none'");
  expect(csp).not.toContain('unsafe-inline');
  expect(csp).not.toContain('unsafe-eval');
  expect((h['referrer-policy'] ?? '').toLowerCase()).toBe('no-referrer');
  expect((h['x-content-type-options'] ?? '').toLowerCase()).toBe('nosniff');
  expect((h['cache-control'] ?? '').toLowerCase()).toContain('no-store');
}

function homeUnits(parsed: unknown): Array<{ slug: string; title?: string }> {
  if (Array.isArray(parsed)) return parsed as Array<{ slug: string; title?: string }>;
  const obj = parsed as { units?: Array<{ slug: string; title?: string }> };
  return obj.units ?? [];
}

describe('Unit G — public guest cookie flow (§4.1.1, §5.11)', () => {
  it('sets the canonical guest cookie on the first public GET with exact attributes', async () => {
    const server = await startPublicServer({ store: seededStore() });
    try {
      const res = await request(server, { path: '/' });
      expect(res.status).toBe(200);
      const cookies = setCookies(res.headers);
      expect(cookies.length).toBeGreaterThan(0);
      expect(cookieNames(cookies)).toEqual([GUEST_COOKIE_NAME]);
      const guest = cookies[0];
      expect(guest).toContain(`${GUEST_COOKIE_NAME}=`);
      expect(guest).toContain('Path=/');
      expect(guest).toContain('HttpOnly');
      expect(guest).toContain('SameSite=Lax');
      expect(guest).toContain('Max-Age=3600');
      expect(guest).not.toMatch(/Domain=/i);
      // No operator/authenticated/bootstrap/auth-state cookies on public origin.
      for (const forbidden of [
        'provident_operator_admin',
        'provident_app_session',
        'provident_bootstrap',
        'provident_auth_state',
      ]) {
        expect(cookies.join('; ')).not.toContain(forbidden);
      }
    } finally {
      server.close();
    }
  });

  it('accepts the issued guest cookie on subsequent public requests', async () => {
    const server = await startPublicServer({ store: seededStore() });
    try {
      const first = await request(server, { path: '/' });
      const guest = setCookies(first.headers)[0];
      const token = /provident_guest_session=([^;]+)/.exec(guest)?.[1];
      expect(token).toBeTruthy();
      const res = await request(server, {
        path: '/about',
        headers: { Cookie: `${GUEST_COOKIE_NAME}=${token}` },
      });
      expect(res.status).toBe(200);
      expect(res.body).toContain('About Hello');
      // Reused session does not yield an operator/authenticated cookie.
      expect(cookieNames(setCookies(res.headers))).not.toContain('provident_operator_admin');
    } finally {
      server.close();
    }
  });

  it('rejects an invalid guest cookie with 401', async () => {
    const server = await startPublicServer({ store: seededStore() });
    try {
      const res = await request(server, {
        path: '/about',
        headers: { Cookie: `${GUEST_COOKIE_NAME}=forged-invalid-token` },
      });
      expect(res.status).toBe(401);
    } finally {
      server.close();
    }
  });

  it('rejects an invalid guest cookie on the public home path with 401', async () => {
    const server = await startPublicServer({ store: seededStore() });
    try {
      const res = await request(server, {
        path: '/',
        headers: { Cookie: `${GUEST_COOKIE_NAME}=forged-invalid-token` },
      });
      expect(res.status).toBe(401);
    } finally {
      server.close();
    }
  });
});

describe('Unit G — public home HTML + JSON negotiation (§5.7, §5.4.1)', () => {
  it('serves sanitized server-rendered HTML listing only PUBLISHED public units', async () => {
    const store = seededStore();
    const siteStore = new SiteStore(store, { title: 'Acme Home' });
    const server = await startPublicServer({ store, siteStore });
    try {
      const res = await request(server, {
        path: '/',
        headers: { Accept: 'text/html' },
      });
      expect(res.status).toBe(200);
      expect(normalizeHeaders(res.headers)['content-type']).toContain('text/html');
      expectPublicHtmlHeaders(res.headers);
      expect(res.body).toContain('Acme Home');
      expect(res.body).toContain('About Us');
      expect(res.body).toContain('Contact Us');
      expect(res.body).toContain('/about');
      expect(res.body).toContain('/contact');
      // Non-public state and authenticated-only units are not enumerated.
      expect(res.body).not.toContain('Draft Secret');
      expect(res.body).not.toContain('draft-page');
      expect(res.body).not.toContain('Members Secret');
      expect(res.body).not.toContain('/members');
      // Sanitized home: no executable script.
      expect(res.body).not.toContain('<script');
    } finally {
      server.close();
    }
  });

  it('serves JSON home for Accept: application/json', async () => {
    const server = await startPublicServer({ store: seededStore() });
    try {
      const res = await request(server, {
        path: '/',
        headers: { Accept: 'application/json' },
      });
      expect(res.status).toBe(200);
      expect(normalizeHeaders(res.headers)['content-type']).toContain('application/json');
      const parsed = JSON.parse(res.body);
      const slugs = homeUnits(parsed).map((u) => u.slug).sort();
      expect(slugs).toEqual(['about', 'contact']);
      expect(res.body).not.toContain('members');
      expect(res.body).not.toContain('draft-page');
    } finally {
      server.close();
    }
  });

  it('serves JSON home for ?format=json even with Accept: text/html', async () => {
    const server = await startPublicServer({ store: seededStore() });
    try {
      const res = await request(server, {
        path: '/?format=json',
        headers: { Accept: 'text/html' },
      });
      expect(res.status).toBe(200);
      expect(normalizeHeaders(res.headers)['content-type']).toContain('application/json');
      const parsed = JSON.parse(res.body);
      const slugs = homeUnits(parsed).map((u) => u.slug).sort();
      expect(slugs).toEqual(['about', 'contact']);
    } finally {
      server.close();
    }
  });
});

describe('Unit G — public projection route (§5.4, §5.10, §6.13)', () => {
  it('serves a PUBLISHED public unit as sanitized projection HTML with strict headers', async () => {
    const server = await startPublicServer({ store: seededStore() });
    try {
      const res = await request(server, { path: '/about' });
      expect(res.status).toBe(200);
      expect(normalizeHeaders(res.headers)['content-type']).toContain('text/html');
      expectPublicHtmlHeaders(res.headers);
      expect(res.body).toContain('About Hello');
      expect(res.body).not.toContain('<script');
      expect(res.body).not.toContain('alert(1)');
      expect(res.body).not.toContain('data-operator');
      expect(res.body).not.toContain('data-zone');
    } finally {
      server.close();
    }
  });

  it('applies a stored presentation from PresentationStore on GET /<slug>', async () => {
    const store = seededStore();
    const presentationStore = new PresentationStore(store);
    presentationStore.setPresentation('about', {
      mode: 'minimal',
      themeTokens: { color: '#336699' },
    });
    const server = await startPublicServer({ store, presentationStore });
    try {
      const res = await request(server, { path: '/about' });
      expect(res.status).toBe(200);
      expect(res.body).toContain('About Hello');
      expect(res.body).toMatch(/#336699/i);
      expectPublicHtmlHeaders(res.headers);
    } finally {
      server.close();
    }
  });

  it('returns non-enumerating 404 for guest requests to authenticated-only and non-public units', async () => {
    const server = await startPublicServer({ store: seededStore() });
    try {
      const members = await request(server, { path: '/members' });
      const missing = await request(server, { path: '/definitely-missing' });
      expect(members.status).toBe(404);
      expect(missing.status).toBe(404);
      expect(members.body).toBe(missing.body);
      expect(members.body).not.toContain('Members only content');
      const draft = await request(server, { path: '/draft-page' });
      expect(draft.status).toBe(404);
    } finally {
      server.close();
    }
  });
});

describe('Unit G — guest isolation from management/operator/MCP surfaces (§6.13, F.1)', () => {
  it('public server does not expose /_astral/*, /mcp, or /_operator/* to guest cookies', async () => {
    const server = await startPublicServer({ store: seededStore() });
    try {
      const first = await request(server, { path: '/' });
      const guest = setCookies(first.headers)[0];
      const token = /provident_guest_session=([^;]+)/.exec(guest)?.[1];
      const cookie = `${GUEST_COOKIE_NAME}=${token}`;
      for (const path of ['/_astral/units', '/_astral/public-status', '/mcp', '/_operator/astral/domain']) {
        const res = await request(server, { path, headers: { Cookie: cookie } });
        expect([401, 403, 404]).toContain(res.status);
        expect(res.body).not.toContain('public-unit');
      }
    } finally {
      server.close();
    }
  });

  it('guest cookie does not authenticate against app server management or MCP routes', async () => {
    const server = await startAppServer(seededStore());
    try {
      const cookie = `${GUEST_COOKIE_NAME}=forged-or-guest-token`;
      const units = await request(server, {
        path: '/_astral/units',
        headers: { Cookie: cookie },
      });
      expect(units.status).toBe(401);
      const mcp = await request(server, {
        method: 'POST',
        path: '/mcp',
        headers: { Cookie: cookie, 'Content-Type': 'application/json' },
      });
      expect(mcp.status).toBe(401);
    } finally {
      server.close();
    }
  });
});
