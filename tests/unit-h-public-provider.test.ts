import { describe, it, expect } from 'vitest';
import { createHash } from 'node:crypto';
import { AssetStore } from '../src/domain/assets';
import { PublicContentProviderReference } from '../src/reference/content';
import { PageNotFoundError } from '../src/domain/types';
import { makePush, makeStore } from './helpers';

/**
 * Unit H — PublicContentProviderReference (PUBLISHED + visibility gating).
 *
 * PublicContentProviderPort-shaped reference adapter:
 *   listPublishedUnits(query, viewer)
 *   readPublishedUnit(unitIdOrSlug, viewer)
 *   readPublicPresentation(unitId, viewer)
 *   listPublicAssets(unitId, viewer)
 *
 * Viewer is a PublicViewerContext-like guest/authenticated context, or null
 * (treated as guest). Guest sees only PUBLISHED units with visibility 'public'
 * (default public); authenticated viewer sees PUBLISHED public + authenticated
 * units. DRAFT/UNPUBLISHED/DELETED/non-public never returned; unavailable
 * unknown/hidden requests throw typed errors. Assets resolve by unit id/current
 * slug; listPublicAssets returns metadata only (no raw bytes).
 */

const PUBLIC_HOST = 'public.example.test';
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x01, 0x02]);
const SECRET_PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0xaa, 0xbb]);

function guestViewer(): any {
  return {
    schemaVersion: 1,
    kind: 'public-viewer',
    publicHost: PUBLIC_HOST,
    requestId: 'req-h-guest',
    authority: {
      schemaVersion: 1,
      kind: 'guest-read-only',
      authorityClass: 'guest-read-only',
      guestSessionId: 'guest-session-1',
      publicHost: PUBLIC_HOST,
      scope: 'public-projection-read',
      expiresAt: Date.now() + 3_600_000,
    },
  };
}

function authenticatedViewer(): any {
  return {
    schemaVersion: 1,
    kind: 'public-viewer',
    publicHost: PUBLIC_HOST,
    requestId: 'req-h-auth',
    authority: {
      schemaVersion: 1,
      kind: 'authenticated-viewer',
      principalRef: 'viewer-principal-1',
      publicHost: PUBLIC_HOST,
      scopes: ['public-projection-read'],
    },
  };
}

function sha256(value: string | Uint8Array): string {
  return createHash('sha256').update(value).digest('hex');
}

function setupWorld(): {
  store: ReturnType<typeof makeStore>;
  assets: AssetStore;
  provider: PublicContentProviderReference;
} {
  const store = makeStore();

  // PUBLISHED explicit public visibility.
  store.push(
    makePush({
      unitId: 'u-pub',
      slug: 'pub-unit',
      state: 'PUBLISHED',
      title: 'Public Unit',
      revision: 1,
    }),
  );
  store.updateMetadata('u-pub', { visibility: 'public' } as any);

  // PUBLISHED authenticated-only visibility.
  store.push(
    makePush({
      unitId: 'u-auth',
      slug: 'auth-unit',
      state: 'PUBLISHED',
      title: 'Auth Unit',
      revision: 2,
    }),
  );
  store.updateMetadata('u-auth', { visibility: 'authenticated' } as any);

  // PUBLISHED with default visibility (must default to public).
  store.push(
    makePush({
      unitId: 'u-default',
      slug: 'default-unit',
      state: 'PUBLISHED',
      title: 'Default Unit',
      revision: 3,
    }),
  );

  // DRAFT unit.
  store.push(
    makePush({
      unitId: 'u-draft',
      slug: 'draft-unit',
      state: 'DRAFT',
      title: 'Draft Unit',
      revision: 4,
    }),
  );

  // UNPUBLISHED unit (was PUBLISHED, then withdrawn).
  store.push(
    makePush({
      unitId: 'u-unpub',
      slug: 'unpub-unit',
      state: 'PUBLISHED',
      title: 'Unpublished Unit',
      revision: 5,
    }),
  );

  // DELETED unit (was PUBLISHED, then deleted).
  store.push(
    makePush({
      unitId: 'u-del',
      slug: 'deleted-unit',
      state: 'PUBLISHED',
      title: 'Deleted Unit',
      revision: 6,
    }),
  );

  const assets = new AssetStore(store);
  assets.uploadAsset('u-pub', 'img/logo.png', PNG, { contentType: 'image/png' });
  assets.uploadAsset('u-pub', 'style.css', 'body{}', { contentType: 'text/css' });
  assets.uploadAsset('u-auth', 'secret.png', SECRET_PNG, { contentType: 'image/png' });
  assets.uploadAsset('u-draft', 'draft.png', PNG, { contentType: 'image/png' });
  assets.uploadAsset('u-unpub', 'old.png', PNG, { contentType: 'image/png' });

  store.unpublish('u-unpub');
  store.delete('u-del');

  const provider = new PublicContentProviderReference(store, assets);
  return { store, assets, provider };
}

function captureError(fn: () => unknown): any {
  try {
    fn();
  } catch (err) {
    return err;
  }
  throw new Error('expected operation to throw, but it returned');
}

function expectTypedFailure(fn: () => unknown, reasons: string[] = []): any {
  const err = captureError(fn);
  expect(err).toBeInstanceOf(Error);
  if (typeof err.reason === 'string') {
    if (reasons.length > 0) {
      expect(reasons).toContain(err.reason);
    }
  } else {
    // Astral-local page/unit-not-found compatibility for non-enumerating reads.
    expect(['PageNotFoundError', 'UnitNotFoundError']).toContain(err.name);
  }
  return err;
}

function itemsOf<T = any>(result: unknown): T[] {
  if (Array.isArray(result)) return result as T[];
  const candidate = result as { items?: unknown } | null;
  if (candidate && Array.isArray(candidate.items)) return candidate.items as T[];
  throw new Error('expected array or { items } result');
}

function unwrapUnit(result: any): { metadata: any; graph: any } {
  const metadata = result && typeof result === 'object' && result.metadata ? result.metadata : result;
  const graph =
    (result && typeof result === 'object' ? result.graph : undefined) ??
    (metadata && typeof metadata === 'object' ? metadata.graph : undefined);
  return { metadata, graph };
}

function unwrapPresentation(result: any): any {
  if (result && typeof result === 'object' && result.presentation) return result.presentation;
  if (result && typeof result === 'object' && result.config) return result.config;
  return result;
}

function expectHostedUnitMetadata(
  meta: any,
  expected: {
    unitId: string;
    slug: string;
    title: string;
    state: string;
    visibility?: 'public' | 'authenticated';
  },
): void {
  expect(meta).toBeTruthy();
  expect(meta.schemaVersion).toBe(1);
  expect(meta.unitId).toBe(expected.unitId);
  expect(meta.slug).toBe(expected.slug);
  expect(meta.title).toBe(expected.title);
  expect(meta.state).toBe(expected.state);
  expect(typeof meta.revision).toBe('number');
  expect(typeof meta.contentHash).toBe('string');
  expect(meta.contentHash.length).toBeGreaterThan(0);
  expect(typeof meta.sourceTool).toBe('string');
  expect(typeof meta.updatedAt).toBe('string');
  expect(typeof meta.version).toBe('number');
  if (expected.visibility === 'authenticated') {
    expect(meta.visibility).toBe('authenticated');
  } else if (expected.visibility === 'public') {
    expect(meta.visibility === undefined || meta.visibility === 'public').toBe(true);
  }
}

function expectAssetMetadataItem(item: any, expected: { unitId: string; path: string }): void {
  expect(item).toBeTruthy();
  expect(item.unitId).toBe(expected.unitId);
  expect(item.assetPath ?? item.path).toBe(expected.path);
  expect(typeof item.contentType).toBe('string');
  expect(typeof item.sizeBytes).toBe('number');
  expect(typeof item.contentDigest).toBe('string');
  expect(item.contentDigest).toMatch(/^[0-9a-f]{64}$/);
  // No raw bytes in public asset listings.
  expect(item.content).toBeUndefined();
  expect(item.contentBytes).toBeUndefined();
  expect(item.bytes).toBeUndefined();
}

describe('Unit H — PublicContentProviderReference', () => {
  describe('listPublishedUnits — PUBLISHED + visibility gating', () => {
    it('guest sees only PUBLISHED public units (explicit + default public)', () => {
      const { provider } = setupWorld();
      const list = itemsOf(provider.listPublishedUnits({}, guestViewer()));
      const slugs = list.map((u: any) => u.slug).sort();
      expect(slugs).toEqual(['default-unit', 'pub-unit']);

      const pub = list.find((u: any) => u.unitId === 'u-pub');
      expectHostedUnitMetadata(pub, {
        unitId: 'u-pub',
        slug: 'pub-unit',
        title: 'Public Unit',
        state: 'PUBLISHED',
        visibility: 'public',
      });
      const def = list.find((u: any) => u.unitId === 'u-default');
      expectHostedUnitMetadata(def, {
        unitId: 'u-default',
        slug: 'default-unit',
        title: 'Default Unit',
        state: 'PUBLISHED',
      });
    });

    it('guest list never includes authenticated visibility or DRAFT/UNPUBLISHED/DELETED units', () => {
      const { provider } = setupWorld();
      const list = itemsOf(provider.listPublishedUnits({}, guestViewer()));
      const ids = list.map((u: any) => u.unitId);
      expect(ids).not.toContain('u-auth');
      expect(ids).not.toContain('u-draft');
      expect(ids).not.toContain('u-unpub');
      expect(ids).not.toContain('u-del');
    });

    it('authenticated viewer sees PUBLISHED public + authenticated units, never non-published states', () => {
      const { provider } = setupWorld();
      const list = itemsOf(provider.listPublishedUnits({}, authenticatedViewer()));
      const slugs = list.map((u: any) => u.slug).sort();
      expect(slugs).toEqual(['auth-unit', 'default-unit', 'pub-unit']);

      const auth = list.find((u: any) => u.unitId === 'u-auth');
      expectHostedUnitMetadata(auth, {
        unitId: 'u-auth',
        slug: 'auth-unit',
        title: 'Auth Unit',
        state: 'PUBLISHED',
        visibility: 'authenticated',
      });

      const ids = list.map((u: any) => u.unitId);
      expect(ids).not.toContain('u-draft');
      expect(ids).not.toContain('u-unpub');
      expect(ids).not.toContain('u-del');
    });

    it('null viewer is treated as guest and query may be undefined', () => {
      const { provider } = setupWorld();
      const list = itemsOf(provider.listPublishedUnits(undefined, null));
      const slugs = list.map((u: any) => u.slug).sort();
      expect(slugs).toEqual(['default-unit', 'pub-unit']);
    });
  });

  describe('readPublishedUnit — by unit id or current slug + metadata/graph shape', () => {
    it('guest reads a PUBLISHED public unit by slug and by unit id', () => {
      const { provider } = setupWorld();
      for (const lookup of ['pub-unit', 'u-pub']) {
        const result = provider.readPublishedUnit(lookup, guestViewer());
        const { metadata, graph } = unwrapUnit(result);
        expectHostedUnitMetadata(metadata, {
          unitId: 'u-pub',
          slug: 'pub-unit',
          title: 'Public Unit',
          state: 'PUBLISHED',
          visibility: 'public',
        });
        expect(graph).toBeTruthy();
        expect(Array.isArray(graph.nodes)).toBe(true);
        expect(Array.isArray(graph.edges)).toBe(true);
      }
    });

    it('authenticated viewer may read an authenticated-visibility PUBLISHED unit', () => {
      const { provider } = setupWorld();
      const result = provider.readPublishedUnit('auth-unit', authenticatedViewer());
      const { metadata, graph } = unwrapUnit(result);
      expectHostedUnitMetadata(metadata, {
        unitId: 'u-auth',
        slug: 'auth-unit',
        title: 'Auth Unit',
        state: 'PUBLISHED',
        visibility: 'authenticated',
      });
      expect(graph.nodes.length).toBeGreaterThanOrEqual(1);
    });

    it('guest cannot read an authenticated-visibility unit (non-enumerating failure)', () => {
      const { provider } = setupWorld();
      const hidden = expectTypedFailure(() =>
        provider.readPublishedUnit('auth-unit', guestViewer()),
      );
      const unknown = expectTypedFailure(() =>
        provider.readPublishedUnit('no-such-unit', guestViewer()),
      );

      expect(hidden.name).toBe(unknown.name);
      expect(hidden.reason).toBe(unknown.reason);
      expect(hidden.message).not.toContain('Auth Unit');
      expect(hidden.message).not.toContain('auth-unit');
    });

    it('never returns DRAFT/UNPUBLISHED/DELETED/absent units to guest or authenticated viewers', () => {
      const { provider } = setupWorld();
      for (const viewer of [guestViewer(), authenticatedViewer(), null]) {
        for (const lookup of [
          'draft-unit',
          'u-draft',
          'unpub-unit',
          'u-unpub',
          'deleted-unit',
          'u-del',
          'absent-unit',
        ]) {
          expectTypedFailure(() => provider.readPublishedUnit(lookup, viewer), [
            'content-store-unknown',
            'content-store-withdrawn',
          ]);
        }
      }
    });
  });

  describe('readPublicPresentation — gating + canonical shape', () => {
    it('returns a canonical presentation config for a PUBLISHED public unit (guest)', () => {
      const { provider } = setupWorld();
      const presentation = unwrapPresentation(
        provider.readPublicPresentation('u-pub', guestViewer()),
      );
      expect(presentation).toBeTruthy();
      expect(presentation.schemaVersion).toBe(1);
      expect(presentation.unitId).toBe('u-pub');
      expect(['stage-only', 'minimal']).toContain(presentation.mode);
      expect(typeof presentation.version).toBe('number');
      expect(typeof presentation.updatedAt).toBe('string');
    });

    it('gates presentation reads by PUBLISHED + visibility', () => {
      const { provider } = setupWorld();

      // Guest cannot read authenticated unit's presentation.
      expectTypedFailure(() => provider.readPublicPresentation('u-auth', guestViewer()), [
        'content-store-unknown',
        'content-store-withdrawn',
      ]);

      // Authenticated viewer can read it.
      const authPresentation = unwrapPresentation(
        provider.readPublicPresentation('u-auth', authenticatedViewer()),
      );
      expect(authPresentation.unitId).toBe('u-auth');
      expect(['stage-only', 'minimal']).toContain(authPresentation.mode);

      // Non-PUBLISHED / unknown never returned.
      for (const viewer of [guestViewer(), authenticatedViewer()]) {
        for (const unitId of ['u-draft', 'u-unpub', 'u-del', 'does-not-exist']) {
          expectTypedFailure(() => provider.readPublicPresentation(unitId, viewer), [
            'content-store-unknown',
            'content-store-withdrawn',
          ]);
        }
      }
    });
  });

  describe('listPublicAssets — PUBLISHED + visibility gating, metadata only', () => {
    it('guest lists public asset metadata without raw bytes', () => {
      const { provider } = setupWorld();
      const items = itemsOf(provider.listPublicAssets('u-pub', guestViewer()));
      expect(items).toHaveLength(2);

      const byPath = new Map(
        items.map((item: any) => [item.assetPath ?? item.path, item] as const),
      );
      expectAssetMetadataItem(byPath.get('img/logo.png'), {
        unitId: 'u-pub',
        path: 'img/logo.png',
      });
      expect(byPath.get('img/logo.png').contentDigest).toBe(sha256(PNG));
      expect(byPath.get('img/logo.png').sizeBytes).toBe(PNG.length);
      expect(byPath.get('img/logo.png').contentType).toBe('image/png');
      expectAssetMetadataItem(byPath.get('style.css'), {
        unitId: 'u-pub',
        path: 'style.css',
      });
    });

    it('guest cannot list assets of an authenticated-visibility unit', () => {
      const { provider } = setupWorld();
      expectTypedFailure(() => provider.listPublicAssets('u-auth', guestViewer()), [
        'content-store-unknown',
        'content-store-withdrawn',
      ]);
    });

    it('authenticated viewer may list assets of an authenticated-visibility unit', () => {
      const { provider } = setupWorld();
      const items = itemsOf(provider.listPublicAssets('u-auth', authenticatedViewer()));
      expect(items).toHaveLength(1);
      expectAssetMetadataItem(items[0], { unitId: 'u-auth', path: 'secret.png' });
      expect(items[0].contentDigest).toBe(sha256(SECRET_PNG));
    });

    it('never lists assets for DRAFT/UNPUBLISHED/DELETED/absent units', () => {
      const { provider } = setupWorld();
      for (const viewer of [guestViewer(), authenticatedViewer(), null]) {
        for (const unitId of ['u-draft', 'u-unpub', 'u-del', 'does-not-exist']) {
          expectTypedFailure(() => provider.listPublicAssets(unitId, viewer), [
            'content-store-unknown',
            'content-store-withdrawn',
          ]);
        }
      }
    });
  });

  describe('slug change keeps assets servable and listable', () => {
    it('serves/list assets under the new slug and refuses the old slug', () => {
      const { store, assets, provider } = setupWorld();
      store.updateMetadata('u-pub', { slug: 'renamed-unit' });

      // Provider resolves by current slug and unit id.
      const byNewSlug = provider.readPublishedUnit('renamed-unit', guestViewer());
      const { metadata } = unwrapUnit(byNewSlug);
      expectHostedUnitMetadata(metadata, {
        unitId: 'u-pub',
        slug: 'renamed-unit',
        title: 'Public Unit',
        state: 'PUBLISHED',
        visibility: 'public',
      });
      expectTypedFailure(() => provider.readPublishedUnit('pub-unit', guestViewer()), [
        'content-store-unknown',
        'content-store-withdrawn',
      ]);

      // Published listing reflects the new slug.
      const listed = itemsOf(provider.listPublishedUnits({}, guestViewer()));
      expect(listed.map((u: any) => u.slug)).toContain('renamed-unit');
      expect(listed.map((u: any) => u.slug)).not.toContain('pub-unit');

      // Assets remain servable at the new slug (and no longer at the old slug).
      const served = assets.serveAsset('renamed-unit', 'img/logo.png');
      const servedBytes = (served as any).contentBytes ?? served.content;
      expect(servedBytes).toBeInstanceOf(Uint8Array);
      expect(Array.from(servedBytes as Uint8Array)).toEqual(Array.from(PNG));
      expect(() => assets.serveAsset('pub-unit', 'img/logo.png')).toThrow(PageNotFoundError);

      // Asset listing by unit id still includes the assets.
      const publicAssets = itemsOf(provider.listPublicAssets('u-pub', guestViewer()));
      expect(publicAssets.map((a: any) => a.assetPath ?? a.path)).toContain('img/logo.png');
    });
  });
});
