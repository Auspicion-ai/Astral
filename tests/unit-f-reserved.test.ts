import { describe, it, expect } from 'vitest';
import http from 'node:http';
import { AddressInfo } from 'node:net';
import {
  RESERVED_PUBLIC_ROOTS,
  RESERVED_ROUTE_PREFIXES,
  assertValidAssetPath,
  assertValidPublicSlug,
  isReservedPublicSlug,
} from '../src/reference/reserved';
import { AssetStore } from '../src/domain/assets';
import { UnitNotFoundError } from '../src/domain/types';
import { createAstralAppServer } from '../src/server/index';
import { AUTH_TOKEN, makePush, makeStore } from './helpers';

/**
 * Unit F — F.2 reserved namespaces + slug/asset-path grammar (§4.1/§4.4/§6.14;
 * AR-05, GAP-3/GAP-10).
 *
 * Pure grammar:
 *   - case-insensitive reserved roots / reserved route prefixes
 *   - slugs rejected when reserved, `_`/`.`-prefixed, empty/whitespace,
 *     control/`/`, `.`/`..`, or >128 bytes
 *   - asset paths relative, no leading `/`, no `.`/`..`, no `\`/NUL/control,
 *     percent-decode-until-stable, depth <=16, bytes <=1024, segment <=255
 * Integration:
 *   - refused at push create, metadata update, publish re-check, asset upload,
 *     and HTTP routing; refusals carry canonical reasons; no partial state.
 */

function expectReason(fn: () => unknown, allowed: string[]): Error {
  let err: unknown;
  try {
    fn();
  } catch (e) {
    err = e;
  }
  expect(err, 'expected operation to refuse').toBeInstanceOf(Error);
  const reason = (err as { reason?: string }).reason;
  expect(reason, `expected typed reason in ${allowed.join('/')}`).toBeDefined();
  expect(allowed).toContain(reason);
  return err as Error;
}

const SLUG_REASONS = ['public-slug-refused', 'public-route-reserved'];
const PATH_REASONS = ['content-store-path-refused', 'path-refused'];

describe('Unit F.2 — reserved public roots and route prefixes (AR-05)', () => {
  it('lists all required reserved roots and matches them case-insensitively', () => {
    const required = [
      'mcp',
      'auth',
      'channel',
      'bootstrap',
      '.well-known',
      '_astral',
      'admin',
      'operator',
      'assets',
      'static',
      'favicon.ico',
      'robots.txt',
    ];
    const lowered = RESERVED_PUBLIC_ROOTS.map((r) => r.toLowerCase());
    for (const root of required) {
      expect(lowered).toContain(root);
      expect(isReservedPublicSlug(root)).toBe(true);
      expect(isReservedPublicSlug(root.toUpperCase())).toBe(true);
    }
    // Reserved temp prefix is never a valid public slug.
    expect(isReservedPublicSlug('.provident-tmp-abc')).toBe(true);
    expect(isReservedPublicSlug('_private')).toBe(true);
    expect(isReservedPublicSlug('.hidden')).toBe(true);
  });

  it('lists all required reserved route prefixes', () => {
    for (const prefix of [
      '/mcp',
      '/auth/',
      '/channel/',
      '/bootstrap/',
      '/.well-known/acme-challenge/',
      '/_astral/',
      '/_operator/',
    ]) {
      expect(RESERVED_ROUTE_PREFIXES).toContain(prefix);
    }
  });

  it('does not mark ordinary slugs as reserved', () => {
    for (const slug of ['about', 'my-mcp', 'auth-portal', 'assets2', 'hello.world', 'favicon']) {
      expect(isReservedPublicSlug(slug)).toBe(false);
    }
  });
});

describe('Unit F.2 — public slug grammar (AR-05)', () => {
  it('accepts valid slugs including max 128 ASCII bytes', () => {
    for (const slug of ['about', 'hello-world', 'a.b', 'x'.repeat(128)]) {
      expect(() => assertValidPublicSlug(slug)).not.toThrow();
    }
  });

  it('refuses reserved, prefixed, malformed, and oversized slugs with public-slug-refused semantics', () => {
    const invalid = [
      '',
      '   ',
      'a b',
      'a\tb',
      'a\nb',
      'a\u0000b',
      'a/b',
      '.',
      '..',
      '_private',
      '.hidden',
      'mcp',
      'AUTH',
      '.WELL-KNOWN',
      'favicon.ico',
      'robots.txt',
      'x'.repeat(129),
      'é'.repeat(65), // 130 UTF-8 bytes
    ];
    for (const slug of invalid) {
      expectReason(() => assertValidPublicSlug(slug), SLUG_REASONS);
    }
  });

  it('refuses reserved route names on routing lookup helpers too', () => {
    // Route prefixes are represented as data so server integration can reserve
    // them without consulting the unit store.
    expect(RESERVED_ROUTE_PREFIXES.some((p) => '/_astral/foo'.startsWith(p))).toBe(true);
    expect(RESERVED_ROUTE_PREFIXES.some((p) => '/_operator/astral/domain'.startsWith(p))).toBe(true);
    expect(RESERVED_ROUTE_PREFIXES.some((p) => '/auth/login'.startsWith(p))).toBe(true);
  });
});

describe('Unit F.2 — asset path grammar and bounds (AR-05, GAP-10)', () => {
  it('accepts valid relative asset paths within all bounds', () => {
    const depth16 = Array.from({ length: 16 }, (_, i) => `s${i}`).join('/');
    const segment255 = 'a'.repeat(255);
    const under1024 = Array.from({ length: 4 }, () => 'b'.repeat(250)).join('/');
    for (const path of ['logo.png', 'css/style.css', depth16, segment255, under1024]) {
      expect(() => assertValidAssetPath(path)).not.toThrow();
    }
  });

  it('refuses traversal, absolute, control, backslash, and encoded traversal paths', () => {
    const invalid = [
      '',
      '   ',
      '/logo.png',
      '.',
      '..',
      './a',
      'a/../b',
      'a/./b',
      'a\\b',
      'a\u0000b',
      'a\u0001b',
      'a\nb',
      '%2e%2e/secret',
      'a/%2e%2e/b',
      '%252e%252e/secret',
      '%2Flogo.png',
      'a%5cb',
      'a%00b',
    ];
    for (const path of invalid) {
      expectReason(() => assertValidAssetPath(path), PATH_REASONS);
    }
  });

  it('refuses paths exceeding depth, segment, or total byte bounds', () => {
    const depth17 = Array.from({ length: 17 }, (_, i) => `s${i}`).join('/');
    const segment256 = 'a'.repeat(256);
    const over1024 = Array.from({ length: 5 }, () => 'c'.repeat(250)).join('/');
    expect(over1024.length).toBeGreaterThan(1024);
    for (const path of [depth17, segment256, over1024]) {
      expectReason(() => assertValidAssetPath(path), PATH_REASONS);
    }
  });
});

describe('Unit F.2 — enforcement at store push/metadata/publish/upload (AR-05)', () => {
  it('refuses reserved or invalid slugs at push create without storing the unit', () => {
    const store = makeStore();
    for (const slug of ['mcp', 'AUTH', '_private', '.hidden', 'favicon.ico', '.provident-tmp-x']) {
      expectReason(
        () =>
          store.push(
            makePush({
              unitId: `unit-${slug}`,
              slug,
              state: 'PUBLISHED',
              contentHash: 'h1',
              revision: 1,
            }),
          ),
        SLUG_REASONS,
      );
    }
    expect(store.list()).toEqual([]);
    expect(() => store.get('unit-mcp')).toThrow(UnitNotFoundError);
  });

  it('refuses a reserved slug derived from the unitId', () => {
    const store = makeStore();
    expectReason(
      () =>
        store.push(
          makePush({
            unitId: 'mcp',
            state: 'PUBLISHED',
            contentHash: 'h1',
            revision: 1,
          }),
        ),
      SLUG_REASONS,
    );
    expect(store.list()).toEqual([]);
  });

  it('refuses reserved slugs at push update and metadata update, retaining the prior slug', () => {
    const store = makeStore();
    store.push(
      makePush({
        unitId: 'u1',
        slug: 'about',
        state: 'PUBLISHED',
        contentHash: 'h1',
        revision: 1,
      }),
    );
    expectReason(
      () =>
        store.push(
          makePush({
            unitId: 'u1',
            slug: 'mcp',
            state: 'PUBLISHED',
            contentHash: 'h2',
            revision: 2,
          }),
        ),
      SLUG_REASONS,
    );
    expect(store.get('u1').slug).toBe('about');

    expectReason(() => store.updateMetadata('u1', { slug: 'assets' }), SLUG_REASONS);
    expect(store.get('u1').slug).toBe('about');
  });

  it('re-checks reserved slug validity on publish and leaves the unit unpublished', () => {
    const store = makeStore();
    store.push(
      makePush({
        unitId: 'u1',
        slug: 'safe',
        state: 'DRAFT',
        contentHash: 'h1',
        revision: 1,
      }),
    );
    // Simulate a legacy/reserved-slug record already present in the store so
    // the publish-time re-check is exercised directly.
    const internals = store as unknown as {
      units: Map<string, { slug: string; state: string }>;
    };
    internals.units.get('u1')!.slug = 'mcp';

    expectReason(() => store.publish('u1'), SLUG_REASONS);
    expect(store.get('u1').state).toBe('DRAFT');
  });

  it('refuses traversal/oversized asset paths at upload and writes nothing', () => {
    const store = makeStore();
    store.push(
      makePush({
        unitId: 'u1',
        slug: 'about',
        state: 'PUBLISHED',
        contentHash: 'h1',
        revision: 1,
      }),
    );
    const assetStore = new AssetStore(store);
    const depth17 = Array.from({ length: 17 }, (_, i) => `s${i}`).join('/');
    for (const path of ['../secret', '/abs.png', '%252e%252e/x', 'a\\b', depth17, 's'.repeat(256)]) {
      expectReason(() => assetStore.uploadAsset('u1', path, 'X'), PATH_REASONS);
    }
    expect(assetStore.listAssets('u1')).toEqual([]);
  });

  it('refuses reserved routes/slugs at the HTTP management surface with 400', async () => {
    const store = makeStore();
    const server = createAstralAppServer({ authorizedTokens: [AUTH_TOKEN], store });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
    const port = (server.address() as AddressInfo).port;
    const send = (method: string, path: string, body: unknown): Promise<{ status: number; body: string }> =>
      new Promise((resolve, reject) => {
        const req = http.request(
          {
            host: '127.0.0.1',
            port,
            method,
            path,
            headers: {
              Authorization: `Bearer ${AUTH_TOKEN}`,
              'Content-Type': 'application/json',
            },
          },
          (res) => {
            let data = '';
            res.on('data', (c) => (data += c));
            res.on('end', () => resolve({ status: res.statusCode ?? 0, body: data }));
          },
        );
        req.on('error', reject);
        if (body !== undefined) req.write(JSON.stringify(body));
        req.end();
      });
    try {
      const pushRes = await send(
        'POST',
        '/_astral/push',
        makePush({ unitId: 'h1', slug: 'mcp', state: 'PUBLISHED', contentHash: 'h1', revision: 1 }),
      );
      expect(pushRes.status).toBe(400);
      expect(pushRes.body).not.toContain('"created"');
      expect(store.list()).toEqual([]);

      store.push(
        makePush({ unitId: 'u1', slug: 'about', state: 'PUBLISHED', contentHash: 'h1', revision: 1 }),
      );
      const metaRes = await send('POST', '/_astral/units/u1/metadata', { slug: 'auth' });
      expect(metaRes.status).toBe(400);
      expect(store.get('u1').slug).toBe('about');

      const assetRes = await send('POST', '/_astral/units/u1/assets', {
        path: '../secret',
        content: 'X',
      });
      expect(assetRes.status).toBe(400);
    } finally {
      server.close();
    }
  });
});
