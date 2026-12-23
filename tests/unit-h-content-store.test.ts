import { describe, it, expect } from 'vitest';
import { createHash } from 'node:crypto';
import { AssetStore } from '../src/domain/assets';
import { ContentAssetReferenceStore } from '../src/reference/content';
import { PageNotFoundError } from '../src/domain/types';
import { makePush, makeStore } from './helpers';

/**
 * Unit H — ContentAssetReferenceStore reference adapter (in-memory, GAP-17).
 *
 * Wraps the HostedUnitStore + AssetStore behind the ContentAssetStorePort-shaped
 * seam:
 *   - binary assets with canonical ContentAssetMetadata
 *     (schemaVersion, assetId, unitId, unitSlug, assetPath, contentType,
 *      sizeBytes, contentDigest, state, createdAt, updatedAt, version);
 *   - listAssets returns metadata only (no raw bytes/bytes content);
 *   - CAS (expectedVersion) -> content-store-version-conflict;
 *   - unknown/withdrawn -> content-store-unknown / content-store-withdrawn;
 *   - asset identity resolves by unit id/current slug; slug changes keep assets
 *     servable/listable;
 *   - PUBLISHED-only serveAsset gating preserved;
 *   - path jail/type/body bounds are enforced through the adapter;
 *   - no real content/ filesystem, FileAccessEvent or reconstruction (GAP-17).
 */

const MAX_ASSET_BYTES = 4 * 1024 * 1024;
const PATH_REASONS = ['content-store-path-refused', 'path-refused'];

const BINARY = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0xde, 0xad, 0xbe, 0xef]);

function sha256(value: string | Uint8Array): string {
  return createHash('sha256').update(value).digest('hex');
}

function published(
  slug = 'about',
  unitId = 'u1',
): {
  store: ReturnType<typeof makeStore>;
  assets: AssetStore;
  content: ContentAssetReferenceStore;
} {
  const store = makeStore();
  store.push(
    makePush({ unitId, slug, state: 'PUBLISHED', title: 'About', revision: 1 }),
  );
  const assets = new AssetStore(store);
  const content = new ContentAssetReferenceStore(store, assets);
  return { store, assets, content };
}

function captureError(fn: () => unknown): any {
  try {
    fn();
  } catch (err) {
    return err;
  }
  throw new Error('expected operation to throw, but it returned');
}

function expectRefusal(fn: () => unknown, reasons: string | string[]): any {
  const err = captureError(fn);
  expect(err).toBeInstanceOf(Error);
  const allowed = Array.isArray(reasons) ? reasons : [reasons];
  expect(typeof err.reason).toBe('string');
  expect(allowed).toContain(err.reason);
  return err;
}

function itemsOf<T = any>(result: unknown): T[] {
  if (Array.isArray(result)) return result as T[];
  const candidate = result as { items?: unknown } | null;
  if (candidate && Array.isArray(candidate.items)) return candidate.items as T[];
  throw new Error('expected array or { items } result');
}

function servedBytes(served: unknown): Uint8Array {
  const candidate =
    (served as { contentBytes?: unknown; content?: unknown }).contentBytes ??
    (served as { content?: unknown }).content;
  expect(candidate).toBeInstanceOf(Uint8Array);
  return candidate as Uint8Array;
}

function expectCanonicalAssetMetadata(
  item: any,
  expected: {
    unitId: string;
    unitSlug: string;
    assetPath: string;
    contentType: string;
    sizeBytes: number;
    contentDigest: string;
  },
): void {
  expect(item).toBeTruthy();
  expect(item.schemaVersion).toBe(1);
  expect(typeof item.assetId).toBe('string');
  expect(item.assetId.length).toBeGreaterThan(0);
  expect(item.unitId).toBe(expected.unitId);
  expect(item.unitSlug).toBe(expected.unitSlug);
  expect(item.assetPath).toBe(expected.assetPath);
  expect(item.contentType).toBe(expected.contentType);
  expect(item.sizeBytes).toBe(expected.sizeBytes);
  expect(item.contentDigest).toBe(expected.contentDigest);
  expect(typeof item.state).toBe('string');
  expect(typeof item.createdAt).toBe('string');
  expect(typeof item.updatedAt).toBe('string');
  expect(typeof item.version).toBe('number');

  // Metadata must never carry raw bytes/content.
  expect(item.content).toBeUndefined();
  expect(item.contentBytes).toBeUndefined();
  expect(item.bytes).toBeUndefined();
}

describe('Unit H — ContentAssetReferenceStore (GAP-17 reference adapter)', () => {
  describe('binary upload + canonical metadata', () => {
    it('roundtrips binary content through the adapter and shared AssetStore', () => {
      const { assets, content } = published();
      const uploaded = content.uploadAsset('u1', 'img/logo.png', BINARY, {
        contentType: 'image/png',
      }) as any;
      expect(uploaded.unitId).toBe('u1');
      expect(uploaded.path ?? uploaded.assetPath).toBe('img/logo.png');
      expect(uploaded.contentType).toBe('image/png');
      expect(uploaded.sizeBytes).toBe(BINARY.length);
      expect(uploaded.contentDigest).toBe(sha256(BINARY));

      const served = content.serveAsset('about', 'img/logo.png');
      expect(Array.from(servedBytes(served))).toEqual(Array.from(BINARY));

      // The adapter wraps the injected AssetStore, not a separate store.
      const servedViaAssetStore = assets.serveAsset('about', 'img/logo.png');
      expect(Array.from(servedBytes(servedViaAssetStore))).toEqual(Array.from(BINARY));
    });

    it('listAssets returns canonical ContentAssetMetadata (metadata only, no raw bytes)', () => {
      const { content } = published();
      content.uploadAsset('u1', 'img/logo.png', BINARY, { contentType: 'image/png' });
      content.uploadAsset('u1', 'style.css', 'body{}', { contentType: 'text/css' });

      const items = itemsOf(content.listAssets('u1'));
      expect(items).toHaveLength(2);

      const byPath = new Map(items.map((item: any) => [item.assetPath ?? item.path, item]));
      expectCanonicalAssetMetadata(byPath.get('img/logo.png'), {
        unitId: 'u1',
        unitSlug: 'about',
        assetPath: 'img/logo.png',
        contentType: 'image/png',
        sizeBytes: BINARY.length,
        contentDigest: sha256(BINARY),
      });
      expectCanonicalAssetMetadata(byPath.get('style.css'), {
        unitId: 'u1',
        unitSlug: 'about',
        assetPath: 'style.css',
        contentType: 'text/css',
        sizeBytes: Buffer.byteLength('body{}', 'utf8'),
        contentDigest: sha256('body{}'),
      });
    });

    it('enforces path jail, content-type, and body bounds through the adapter', () => {
      const { content } = published();
      expectRefusal(
        () => content.uploadAsset('u1', '%252e%252e/secret.txt', 'x', { contentType: 'text/plain' }),
        PATH_REASONS,
      );
      expectRefusal(
        () => content.uploadAsset('u1', 'a.html', 'x', { contentType: 'text/html' }),
        'content-store-type-refused',
      );
      expectRefusal(
        () =>
          content.uploadAsset('u1', 'big.bin', new Uint8Array(MAX_ASSET_BYTES + 1), {
            contentType: 'application/octet-stream',
          }),
        'content-store-body-refused',
      );
      expect(itemsOf(content.listAssets('u1'))).toHaveLength(0);
    });
  });

  describe('version/CAS (content-store-version-conflict)', () => {
    it('rejects a stale expectedVersion and retains the latest content', () => {
      const { content } = published();
      const first = content.uploadAsset('u1', 'logo.png', 'one', {
        contentType: 'image/png',
      }) as any;
      expect(typeof first.version).toBe('number');
      const v1 = first.version as number;

      const second = content.uploadAsset('u1', 'logo.png', 'two', {
        contentType: 'image/png',
        expectedVersion: v1,
      }) as any;
      expect(second.version as number).toBeGreaterThan(v1);

      expectRefusal(
        () =>
          content.uploadAsset('u1', 'logo.png', 'three', {
            contentType: 'image/png',
            expectedVersion: v1,
          }),
        'content-store-version-conflict',
      );

      const served = content.serveAsset('about', 'logo.png');
      expect(served.content).toBe('two');
      expect(served.contentDigest).toBe(sha256('two'));
      const items = itemsOf(content.listAssets('u1'));
      expect(items[0].contentDigest).toBe(sha256('two'));
    });
  });

  describe('unknown / withdrawn assets (content-store-unknown / content-store-withdrawn)', () => {
    it('refuses withdrawing an unknown asset path with content-store-unknown', () => {
      const { content } = published();
      expectRefusal(
        () => (content as any).withdrawAsset('u1', 'does-not-exist.png'),
        'content-store-unknown',
      );
    });

    it('refuses serving a withdrawn asset with content-store-withdrawn', () => {
      const { content } = published();
      content.uploadAsset('u1', 'logo.png', BINARY, { contentType: 'image/png' });

      const withdrawn = (content as any).withdrawAsset('u1', 'logo.png');
      expect(withdrawn).toBeTruthy();

      expectRefusal(
        () => content.serveAsset('about', 'logo.png'),
        'content-store-withdrawn',
      );
    });

    it('keeps a withdrawn asset unservable even while the unit remains PUBLISHED', () => {
      const { store, content } = published();
      content.uploadAsset('u1', 'logo.png', BINARY, { contentType: 'image/png' });
      (content as any).withdrawAsset('u1', 'logo.png');
      expect(store.get('u1').state).toBe('PUBLISHED');
      expectRefusal(
        () => content.serveAsset('about', 'logo.png'),
        'content-store-withdrawn',
      );
    });
  });

  describe('asset identity by unit id/current slug — slug changes keep assets', () => {
    it('serves and lists assets after updateMetadata renames the slug', () => {
      const { store, content } = published('old-slug', 'u1');
      content.uploadAsset('u1', 'img/logo.png', BINARY, { contentType: 'image/png' });

      store.updateMetadata('u1', { slug: 'new-slug' });

      const served = content.serveAsset('new-slug', 'img/logo.png');
      expect(Array.from(servedBytes(served))).toEqual(Array.from(BINARY));

      // Old slug no longer serves.
      expect(() => content.serveAsset('old-slug', 'img/logo.png')).toThrow(PageNotFoundError);

      // Still listable by unit id, with current unitSlug in metadata.
      const items = itemsOf(content.listAssets('u1'));
      expect(items).toHaveLength(1);
      expectCanonicalAssetMetadata(items[0], {
        unitId: 'u1',
        unitSlug: 'new-slug',
        assetPath: 'img/logo.png',
        contentType: 'image/png',
        sizeBytes: BINARY.length,
        contentDigest: sha256(BINARY),
      });
    });
  });

  describe('PUBLISHED-only serving gating preserved', () => {
    it('throws PageNotFoundError under DRAFT and UNPUBLISHED units', () => {
      const store = makeStore();
      store.push(
        makePush({ unitId: 'draft', slug: 'draft', state: 'DRAFT', title: 'Draft', revision: 1 }),
      );
      const assets = new AssetStore(store);
      const content = new ContentAssetReferenceStore(store, assets);
      content.uploadAsset('draft', 'logo.png', BINARY, { contentType: 'image/png' });
      expect(() => content.serveAsset('draft', 'logo.png')).toThrow(PageNotFoundError);

      store.push(
        makePush({ unitId: 'live', slug: 'live', state: 'PUBLISHED', title: 'Live', revision: 2 }),
      );
      content.uploadAsset('live', 'logo.png', BINARY, { contentType: 'image/png' });
      store.unpublish('live');
      expect(() => content.serveAsset('live', 'logo.png')).toThrow(PageNotFoundError);

      store.delete('live');
      expect(() => content.serveAsset('live', 'logo.png')).toThrow(PageNotFoundError);
    });
  });
});
