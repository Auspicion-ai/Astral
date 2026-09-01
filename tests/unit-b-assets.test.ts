import { describe, it, expect } from 'vitest';
import { AssetStore, AssetPathTraversalError } from '../src/domain/assets';
import { PageNotFoundError, UnitNotFoundError } from '../src/domain/types';
import { makePush, makeStore } from './helpers';

/**
 * Unit B — §5.6 static-asset store.
 *
 * Assets (images/CSS/JS) are stored under each unit's slug and served at
 * `GET /<slug>/<asset-path>` for PUBLISHED units. Asset identity = the unit's
 * slug + a path within that unit's asset namespace. Asset upload/list are
 * management operations; serving is public and PUBLISHED-only.
 *
 * Happy-path states covered:
 *   - uploadAsset on a PUBLISHED unit -> asset stored under the unit's slug
 *   - uploadAsset on a DRAFT unit -> asset stored (management op; unit exists)
 *   - uploadAsset returns the Asset (unitId, slug, path, content, uploadedAt)
 *   - listAssets returns the uploaded assets for a unit
 *   - serveAsset on a PUBLISHED unit -> returns the asset content
 *   - asset identity = slug + path (two units, same path, distinct assets)
 *
 * Fail-states covered:
 *   - §7.13 uploadAsset(unknown unit) -> UnitNotFoundError
 *   - §7.13 uploadAsset(DELETED unit) -> UnitNotFoundError
 *   - §7.13 listAssets(unknown unit) -> UnitNotFoundError
 *   - §7.6  uploadAsset with `..` traversal path -> AssetPathTraversalError
 *   - §7.6  uploadAsset with an absolute path -> AssetPathTraversalError
 *   - §7.6  serveAsset with a `..` traversal path -> AssetPathTraversalError
 *   - §7.7  serveAsset under a DRAFT unit's slug -> PageNotFoundError
 *   - §7.7  serveAsset under an UNPUBLISHED unit's slug -> PageNotFoundError
 *   - §7.7  serveAsset under a DELETED unit's slug -> PageNotFoundError
 *   - §7.7  serveAsset under an absent slug -> PageNotFoundError
 *   - derived: serveAsset for a missing asset path -> PageNotFoundError
 */
describe('Unit B — static-asset store (§5.6)', () => {
  describe('uploadAsset', () => {
    it('uploads an asset under a PUBLISHED unit and returns the Asset', () => {
      const store = makeStore();
      store.push(
        makePush({ unitId: 'u1', slug: 'about', state: 'PUBLISHED', contentHash: 'h1', revision: 1 }),
      );
      const assets = new AssetStore(store);
      const asset = assets.uploadAsset('u1', 'logo.png', 'PNGDATA', { contentType: 'image/png' });
      expect(asset.unitId).toBe('u1');
      expect(asset.slug).toBe('about');
      expect(asset.path).toBe('logo.png');
      expect(asset.content).toBe('PNGDATA');
      expect(asset.contentType).toBe('image/png');
      expect(typeof asset.uploadedAt).toBe('string');
    });

    it('uploads an asset under a DRAFT unit (management op; unit exists)', () => {
      const store = makeStore();
      store.push(
        makePush({ unitId: 'u1', slug: 'draft', state: 'DRAFT', contentHash: 'h1', revision: 1 }),
      );
      const assets = new AssetStore(store);
      const asset = assets.uploadAsset('u1', 'style.css', 'body{}');
      expect(asset.slug).toBe('draft');
      expect(asset.path).toBe('style.css');
    });

    it('rejects an upload for an unknown unit id (§7.13)', () => {
      const store = makeStore();
      const assets = new AssetStore(store);
      expect(() => assets.uploadAsset('nope', 'a.css', 'A')).toThrow(UnitNotFoundError);
    });

    it('rejects an upload for a DELETED unit id (§7.13)', () => {
      const store = makeStore();
      store.push(
        makePush({ unitId: 'u1', slug: 'about', state: 'PUBLISHED', contentHash: 'h1', revision: 1 }),
      );
      store.delete('u1');
      const assets = new AssetStore(store);
      expect(() => assets.uploadAsset('u1', 'a.css', 'A')).toThrow(UnitNotFoundError);
    });

    it('rejects an asset path with `..` traversal on upload (§7.6)', () => {
      const store = makeStore();
      store.push(
        makePush({ unitId: 'u1', slug: 'about', state: 'PUBLISHED', contentHash: 'h1', revision: 1 }),
      );
      const assets = new AssetStore(store);
      expect(() => assets.uploadAsset('u1', '../secret.txt', 'x')).toThrow(AssetPathTraversalError);
      expect(() => assets.uploadAsset('u1', 'a/../../secret.txt', 'x')).toThrow(
        AssetPathTraversalError,
      );
    });

    it('rejects an absolute asset path on upload (§7.6)', () => {
      const store = makeStore();
      store.push(
        makePush({ unitId: 'u1', slug: 'about', state: 'PUBLISHED', contentHash: 'h1', revision: 1 }),
      );
      const assets = new AssetStore(store);
      expect(() => assets.uploadAsset('u1', '/etc/passwd', 'x')).toThrow(AssetPathTraversalError);
    });
  });

  describe('listAssets', () => {
    it('lists the uploaded assets for a unit', () => {
      const store = makeStore();
      store.push(
        makePush({ unitId: 'u1', slug: 'about', state: 'PUBLISHED', contentHash: 'h1', revision: 1 }),
      );
      const assets = new AssetStore(store);
      assets.uploadAsset('u1', 'a.css', 'A');
      assets.uploadAsset('u1', 'b.js', 'B');
      const list = assets.listAssets('u1');
      expect(list.map((a) => a.path).sort()).toEqual(['a.css', 'b.js']);
    });

    it('rejects listAssets for an unknown unit id (§7.13)', () => {
      const store = makeStore();
      const assets = new AssetStore(store);
      expect(() => assets.listAssets('nope')).toThrow(UnitNotFoundError);
    });
  });

  describe('serveAsset', () => {
    it('serves an asset for a PUBLISHED unit at its slug', () => {
      const store = makeStore();
      store.push(
        makePush({ unitId: 'u1', slug: 'about', state: 'PUBLISHED', contentHash: 'h1', revision: 1 }),
      );
      const assets = new AssetStore(store);
      assets.uploadAsset('u1', 'logo.png', 'PNGDATA');
      const served = assets.serveAsset('about', 'logo.png');
      expect(served.content).toBe('PNGDATA');
      expect(served.slug).toBe('about');
    });

    it('keeps assets distinct per unit slug + path (asset identity)', () => {
      const store = makeStore();
      store.push(
        makePush({ unitId: 'a', slug: 'alpha', state: 'PUBLISHED', contentHash: 'h1', revision: 1 }),
      );
      store.push(
        makePush({ unitId: 'b', slug: 'beta', state: 'PUBLISHED', contentHash: 'h2', revision: 2 }),
      );
      const assets = new AssetStore(store);
      assets.uploadAsset('a', 'logo.png', 'A');
      assets.uploadAsset('b', 'logo.png', 'B');
      expect(assets.serveAsset('alpha', 'logo.png').content).toBe('A');
      expect(assets.serveAsset('beta', 'logo.png').content).toBe('B');
    });

    it('returns page-not-found for an asset under a DRAFT unit (§7.7)', () => {
      const store = makeStore();
      store.push(
        makePush({ unitId: 'u1', slug: 'draft', state: 'DRAFT', contentHash: 'h1', revision: 1 }),
      );
      const assets = new AssetStore(store);
      assets.uploadAsset('u1', 'logo.png', 'A');
      expect(() => assets.serveAsset('draft', 'logo.png')).toThrow(PageNotFoundError);
    });

    it('returns page-not-found for an asset under an UNPUBLISHED unit (§7.7)', () => {
      const store = makeStore();
      store.push(
        makePush({ unitId: 'u1', slug: 'about', state: 'PUBLISHED', contentHash: 'h1', revision: 1 }),
      );
      store.unpublish('u1');
      const assets = new AssetStore(store);
      assets.uploadAsset('u1', 'logo.png', 'A');
      expect(() => assets.serveAsset('about', 'logo.png')).toThrow(PageNotFoundError);
    });

    it('returns page-not-found for an asset under a DELETED unit (§7.7)', () => {
      const store = makeStore();
      store.push(
        makePush({ unitId: 'u1', slug: 'about', state: 'PUBLISHED', contentHash: 'h1', revision: 1 }),
      );
      store.delete('u1');
      const assets = new AssetStore(store);
      expect(() => assets.serveAsset('about', 'logo.png')).toThrow(PageNotFoundError);
    });

    it('returns page-not-found for an absent slug (§7.7)', () => {
      const store = makeStore();
      const assets = new AssetStore(store);
      expect(() => assets.serveAsset('does-not-exist', 'logo.png')).toThrow(PageNotFoundError);
    });

    it('returns page-not-found for a missing asset path under a PUBLISHED unit', () => {
      const store = makeStore();
      store.push(
        makePush({ unitId: 'u1', slug: 'about', state: 'PUBLISHED', contentHash: 'h1', revision: 1 }),
      );
      const assets = new AssetStore(store);
      expect(() => assets.serveAsset('about', 'nope.png')).toThrow(PageNotFoundError);
    });

    it('rejects a `..` traversal asset path on serve (§7.6)', () => {
      const store = makeStore();
      store.push(
        makePush({ unitId: 'u1', slug: 'about', state: 'PUBLISHED', contentHash: 'h1', revision: 1 }),
      );
      const assets = new AssetStore(store);
      expect(() => assets.serveAsset('about', '../secret.txt')).toThrow(AssetPathTraversalError);
    });
  });
});
