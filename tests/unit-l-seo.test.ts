import { describe, it, expect } from 'vitest';
import http from 'node:http';
import { AddressInfo } from 'node:net';
import { createAstralPublicServer } from '../src/server/index';
import { HostedUnitStore } from '../src/domain/store';
import { isReservedPublicSlug } from '../src/reference/reserved';
import { MalformedPushError } from '../src/domain/types';
import { AUTH_TOKEN, makePush, makeStore } from './helpers';

/**
 * Unit L — deferred SEO feature (metadata, robots.txt, sitemap.xml).
 *
 * This is the first deferred product feature (MVP §8.2) implemented locally:
 * additive public metadata/sitemap support that depends on no foundation ask.
 */

function seededStore(): HostedUnitStore {
  const store = makeStore();
  store.push(
    makePush({
      unitId: 'about',
      slug: 'about',
      title: 'About Us',
      state: 'PUBLISHED',
      visibility: 'public',
      graph: { nodes: [{ id: 'n1', type: 'text', content: 'About content' }], edges: [] },
    }),
  );
  store.push(
    makePush({
      unitId: 'special',
      slug: 'a&b',
      title: 'Special & "Quoted"',
      state: 'PUBLISHED',
      visibility: 'public',
      graph: { nodes: [{ id: 'n1', type: 'text', content: 'Special content' }], edges: [] },
    }),
  );
  store.push(
    makePush({
      unitId: 'draft',
      slug: 'draft-page',
      title: 'Draft Secret',
      state: 'DRAFT',
      visibility: 'public',
    }),
  );
  store.push(
    makePush({
      unitId: 'members',
      slug: 'members',
      title: 'Members Secret',
      state: 'PUBLISHED',
      visibility: 'authenticated',
    }),
  );
  const unpub = store.push(
    makePush({
      unitId: 'unpub',
      slug: 'unpub-page',
      title: 'Unpublished',
      state: 'PUBLISHED',
      visibility: 'public',
    }),
  );
  store.unpublish(unpub.unit.unitId);
  const del = store.push(
    makePush({
      unitId: 'deleted',
      slug: 'deleted-page',
      title: 'Deleted',
      state: 'PUBLISHED',
      visibility: 'public',
    }),
  );
  store.delete(del.unit.unitId);
  return store;
}

function startPublic(store: HostedUnitStore, publicHost?: string) {
  const server = createAstralPublicServer({
    store,
    ...(publicHost
      ? { publicHost, appHost: 'app.example.test', operatorHost: 'operator.example.test' }
      : {}),
  });
  return new Promise<{ server: http.Server; port: number }>((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address() as AddressInfo;
      resolve({ server, port: addr.port });
    });
  });
}

function request(
  port: number,
  path: string,
  headers: Record<string, string> = {},
): Promise<{ status: number; headers: http.IncomingHttpHeaders; body: string }> {
  return new Promise((resolve, reject) => {
    const req = http.request(
      { host: '127.0.0.1', port, path, method: 'GET', headers },
      (res) => {
        let body = '';
        res.on('data', (c) => (body += c));
        res.on('end', () =>
          resolve({ status: res.statusCode ?? 0, headers: res.headers, body }),
        );
      },
    );
    req.on('error', reject);
    req.end();
  });
}

describe('Unit L — SEO robots.txt and sitemap.xml', () => {
  it('serves robots.txt with the configured public origin sitemap reference', async () => {
    const { server, port } = await startPublic(seededStore(), 'public.example.test');
    try {
      const res = await request(port, '/robots.txt', { Host: 'public.example.test' });
      expect(res.status).toBe(200);
      expect(res.headers['content-type']).toMatch(/^text\/plain/);
      expect(res.headers['x-content-type-options']).toBe('nosniff');
      expect(res.body).toContain('User-agent: *');
      expect(res.body).toContain('Allow: /');
      expect(res.body).toContain('Sitemap: https://public.example.test/sitemap.xml');
    } finally {
      server.close();
    }
  });

  it('serves robots.txt without a Sitemap line when no public origin is configured', async () => {
    const { server, port } = await startPublic(seededStore());
    try {
      const res = await request(port, '/robots.txt', { Host: 'localhost' });
      expect(res.status).toBe(200);
      expect(res.body).toContain('User-agent: *');
      expect(res.body).not.toContain('Sitemap:');
    } finally {
      server.close();
    }
  });

  it('serves a sitemap with home + PUBLISHED public units only, XML-escaped and stable', async () => {
    const { server, port } = await startPublic(seededStore(), 'public.example.test');
    try {
      const res = await request(port, '/sitemap.xml', { Host: 'public.example.test' });
      expect(res.status).toBe(200);
      expect(res.headers['content-type']).toMatch(/^application\/xml/);
      expect(res.headers['x-content-type-options']).toBe('nosniff');
      expect(res.body).toContain('<?xml version="1.0" encoding="UTF-8"?>');
      expect(res.body).toContain('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">');
      expect(res.body).toContain('<loc>https://public.example.test/</loc>');
      expect(res.body).toContain('<loc>https://public.example.test/about</loc>');
      expect(res.body).toContain('<loc>https://public.example.test/a&amp;b</loc>');
      expect(res.body).not.toContain('draft-page');
      expect(res.body).not.toContain('unpub-page');
      expect(res.body).not.toContain('deleted-page');
      expect(res.body).not.toContain('members');
      expect(res.body).not.toContain('Members Secret');
      // Stable order: home, then public units sorted by slug.
      const aboutIdx = res.body.indexOf('/about</loc>');
      const specialIdx = res.body.indexOf('/a&amp;b</loc>');
      expect(aboutIdx).toBeGreaterThan(-1);
      expect(specialIdx).toBeGreaterThan(-1);
      // Codepoint slug order: "a&b" sorts before "about".
      expect(specialIdx).toBeLessThan(aboutIdx);
    } finally {
      server.close();
    }
  });

  it('serves relative sitemap locations when no public origin is configured', async () => {
    const { server, port } = await startPublic(seededStore());
    try {
      const res = await request(port, '/sitemap.xml', { Host: 'localhost' });
      expect(res.status).toBe(200);
      expect(res.body).toContain('<loc>/</loc>');
      expect(res.body).toContain('<loc>/about</loc>');
    } finally {
      server.close();
    }
  });

  it('never serves authenticated-only content in the public sitemap even with an Authorization header', async () => {
    const { server, port } = await startPublic(seededStore(), 'public.example.test');
    try {
      const res = await request(port, '/sitemap.xml', {
        Host: 'public.example.test',
        Authorization: 'Bearer unknown-token',
      });
      expect(res.status).toBe(200);
      expect(res.body).not.toContain('members');
    } finally {
      server.close();
    }
  });
});

describe('Unit L — SEO metadata on public projection HTML', () => {
  it('emits escaped meta description and canonical link, never scripting/DOM chrome', async () => {
    const { server, port } = await startPublic(seededStore(), 'public.example.test');
    try {
      const res = await request(port, '/a%26b', { Host: 'public.example.test' });
      expect(res.status).toBe(200);
      expect(res.headers['content-type']).toMatch(/^text\/html/);
      expect(res.body).toContain('<meta name="description" content="Special &amp; &quot;Quoted&quot;">');
      expect(res.body).toContain('<link rel="canonical" href="https://public.example.test/a&amp;b">');
      expect(res.body).not.toMatch(/<script/i);
      expect(res.body).not.toMatch(/operator|admin|top|left|right|bottom/i);
    } finally {
      server.close();
    }
  });

  it('omits canonical when no public origin is configured', async () => {
    const { server, port } = await startPublic(seededStore());
    try {
      const res = await request(port, '/about', { Host: 'localhost' });
      expect(res.status).toBe(200);
      expect(res.body).toContain('<meta name="description" content="About Us">');
      expect(res.body).not.toContain('rel="canonical"');
    } finally {
      server.close();
    }
  });
});

describe('Unit L — SEO route names are reserved slugs', () => {
  it('marks sitemap.xml and robots.txt as reserved public slugs', () => {
    expect(isReservedPublicSlug('sitemap.xml')).toBe(true);
    expect(isReservedPublicSlug('SITEMAP.XML')).toBe(true);
    expect(isReservedPublicSlug('robots.txt')).toBe(true);
  });

  it('refuses pushes/metadata using sitemap.xml as a slug without mutation', () => {
    const store = makeStore();
    let err: unknown;
    try {
      store.push(makePush({ unitId: 'seo', slug: 'sitemap.xml', state: 'PUBLISHED' }));
    } catch (e) {
      err = e;
    }
    expect(err).toBeInstanceOf(MalformedPushError);
    expect((err as MalformedPushError).reason).toBe('public-slug-refused');
    expect(store.list()).toEqual([]);
  });

  it('still allows ordinary slugs and keeps AUTH_TOKEN import used', () => {
    const store = new HostedUnitStore({ authorizedTokens: [AUTH_TOKEN] });
    expect(() => store.push(makePush({ unitId: 'ok', slug: 'about-us' }))).not.toThrow();
  });
});
