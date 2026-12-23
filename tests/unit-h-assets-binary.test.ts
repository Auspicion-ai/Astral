import { describe, it, expect } from 'vitest';
import { createHash } from 'node:crypto';
import {
  AssetStore,
  AssetPathTraversalError,
  InvalidAssetError,
  type Asset,
} from '../src/domain/assets';
import { PageNotFoundError } from '../src/domain/types';
import { makePush, makeStore } from './helpers';

/**
 * Unit H — binary-capable static-asset store (§5.3, §5.6, §6.14; Unit H contract).
 *
 * Assets accept string OR Uint8Array content, store SHA-256 content digest +
 * sizeBytes + contentType metadata, enforce canonical bounds/path jail, CAS
 * version conflicts, withdraw/unknown refusals, and preserve PUBLISHED-only
 * serving.
 *
 * Canonical limits (handoff limits.json):
 *   contentStore.maxAssetBytes      = 4194304 (4 MiB)
 *   contentStore.maxAssetsPerUnit   = 512
 *   contentStore.maxPathBytes       = 1024
 *   contentStore.maxPathDepth       = 16
 *   contentStore.maxSegmentBytes    = 255
 *   contentStore.maxContentTypeBytes = 128
 *
 * Canonical refusal reasons:
 *   content-store-path-refused / path-refused
 *   content-store-body-refused
 *   content-store-limit-refused
 *   content-store-type-refused
 *   content-store-version-conflict
 *   content-store-unknown / content-store-withdrawn
 */

const MAX_ASSET_BYTES = 4 * 1024 * 1024;
const MAX_ASSETS_PER_UNIT = 512;
const MAX_PATH_BYTES = 1024;
const MAX_PATH_DEPTH = 16;
const MAX_SEGMENT_BYTES = 255;
const MAX_CONTENT_TYPE_BYTES = 128;

const PATH_REASONS = ['content-store-path-refused', 'path-refused'];

function sha256(value: string | Uint8Array): string {
  return createHash('sha256').update(value).digest('hex');
}

function publishedAssets(
  slug = 'about',
  unitId = 'u1',
): { store: ReturnType<typeof makeStore>; assets: AssetStore } {
  const store = makeStore();
  store.push(
    makePush({
      unitId,
      slug,
      state: 'PUBLISHED',
      title: 'About',
      revision: 1,
    }),
  );
  return { store, assets: new AssetStore(store) };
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

function binaryBytes(served: Asset): Uint8Array {
  const candidate =
    (served as unknown as { contentBytes?: unknown }).contentBytes ?? served.content;
  expect(candidate).toBeInstanceOf(Uint8Array);
  return candidate as Uint8Array;
}

function metadataOf(asset: Asset): Record<string, unknown> {
  return asset as unknown as Record<string, unknown>;
}

const PNG_BYTES = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0xff, 0x7f, 0x10,
]);

describe('Unit H — binary-capable AssetStore (§5.6)', () => {
  describe('binary upload + serve roundtrip', () => {
    it('uploads a Uint8Array asset with digest, sizeBytes, and contentType', () => {
      const { assets } = publishedAssets();
      const uploaded = assets.uploadAsset('u1', 'logo.png', PNG_BYTES, {
        contentType: 'image/png',
      });

      expect(uploaded.unitId).toBe('u1');
      expect(uploaded.slug).toBe('about');
      expect(uploaded.path).toBe('logo.png');
      expect(uploaded.contentType).toBe('image/png');
      expect(uploaded.sizeBytes).toBe(PNG_BYTES.length);
      expect(uploaded.contentDigest).toBe(sha256(PNG_BYTES));
    });

    it('serves the exact binary bytes and metadata for a PUBLISHED unit', () => {
      const { assets } = publishedAssets();
      assets.uploadAsset('u1', 'img/logo.png', PNG_BYTES, { contentType: 'image/png' });

      const served = assets.serveAsset('about', 'img/logo.png');
      expect(served.slug).toBe('about');
      expect(served.path).toBe('img/logo.png');
      expect(served.contentType).toBe('image/png');
      expect(served.sizeBytes).toBe(PNG_BYTES.length);
      expect(served.contentDigest).toBe(sha256(PNG_BYTES));
      expect(Array.from(binaryBytes(served))).toEqual(Array.from(PNG_BYTES));
    });

    it('preserves every byte value 0x00..0xff across upload/serve', () => {
      const { assets } = publishedAssets();
      const allBytes = new Uint8Array(256);
      for (let i = 0; i < 256; i += 1) allBytes[i] = i;
      assets.uploadAsset('u1', 'blob.bin', allBytes, {
        contentType: 'application/octet-stream',
      });

      const served = assets.serveAsset('about', 'blob.bin');
      expect(Array.from(binaryBytes(served))).toEqual(Array.from(allBytes));
      expect(served.contentDigest).toBe(sha256(allBytes));
    });

    it('keeps existing string uploads working with UTF-8 digest/size', () => {
      const { assets } = publishedAssets();
      const uploaded = assets.uploadAsset('u1', 'style.css', 'body{color:red}');
      expect(uploaded.path).toBe('style.css');
      expect(uploaded.sizeBytes).toBe(Buffer.byteLength('body{color:red}', 'utf8'));
      expect(uploaded.contentDigest).toBe(sha256('body{color:red}'));

      const served = assets.serveAsset('about', 'style.css');
      expect(served.content).toBe('body{color:red}');
    });

    it('computes string size/digest from UTF-8 bytes, not UTF-16 code units', () => {
      const { assets } = publishedAssets();
      const text = 'café';
      const uploaded = assets.uploadAsset('u1', 'note.txt', text, {
        contentType: 'text/plain',
      });
      expect(uploaded.sizeBytes).toBe(5);
      expect(uploaded.contentDigest).toBe(sha256(Buffer.from(text, 'utf8')));
    });

    it('rejects non-string/non-Uint8Array content with InvalidAssetError compatibility', () => {
      const { assets } = publishedAssets();
      const err = captureError(() =>
        assets.uploadAsset('u1', 'bad.png', 123 as unknown as string),
      );
      expect(err).toBeInstanceOf(Error);
      // Existing Astral-local error class remains the compatibility surface.
      expect(err).toBeInstanceOf(InvalidAssetError);
    });
  });

  describe('content-type allowlist + max type bytes (content-store-type-refused)', () => {
    const ALLOWED = [
      'image/png',
      'image/jpeg',
      'image/gif',
      'image/webp',
      'image/svg+xml',
      'text/css',
      'application/javascript',
      'text/javascript',
      'application/json',
      'text/plain',
      'application/octet-stream',
    ];

    it('accepts every existing allowlisted content type', () => {
      const { assets } = publishedAssets();
      for (const contentType of ALLOWED) {
        const uploaded = assets.uploadAsset('u1', `asset-${ALLOWED.indexOf(contentType)}.bin`, 'x', {
          contentType,
        });
        expect(uploaded.contentType).toBe(contentType);
      }
    });

    it('rejects unsupported content types with content-store-type-refused', () => {
      const { assets } = publishedAssets();
      for (const bad of ['text/html', 'application/pdf', 'application/x-msdownload']) {
        expectRefusal(
          () => assets.uploadAsset('u1', 'a.png', 'x', { contentType: bad }),
          'content-store-type-refused',
        );
      }
      expect(assets.listAssets('u1')).toHaveLength(0);
    });

    it('rejects a contentType longer than 128 bytes', () => {
      const { assets } = publishedAssets();
      const tooLong = `image/${'a'.repeat(MAX_CONTENT_TYPE_BYTES - 'image/'.length + 1)}`;
      expect(Buffer.byteLength(tooLong, 'utf8')).toBeGreaterThan(MAX_CONTENT_TYPE_BYTES);
      expectRefusal(
        () => assets.uploadAsset('u1', 'a.png', 'x', { contentType: tooLong }),
        'content-store-type-refused',
      );
    });

    it('rejects a non-string contentType with content-store-type-refused', () => {
      const { assets } = publishedAssets();
      expectRefusal(
        () =>
          assets.uploadAsset('u1', 'a.png', 'x', {
            contentType: 42 as unknown as string,
          }),
        'content-store-type-refused',
      );
    });
  });

  describe('listAssets returns metadata, not raw content', () => {
    it('lists path/sizeBytes/contentDigest/contentType without content bytes', () => {
      const { assets } = publishedAssets();
      assets.uploadAsset('u1', 'img/logo.png', PNG_BYTES, { contentType: 'image/png' });

      const list = assets.listAssets('u1');
      expect(list).toHaveLength(1);
      const item = metadataOf(list[0]);
      expect(list[0].path).toBe('img/logo.png');
      expect(list[0].contentType).toBe('image/png');
      expect(list[0].sizeBytes).toBe(PNG_BYTES.length);
      expect(list[0].contentDigest).toBe(sha256(PNG_BYTES));
      expect(item.content).toBeUndefined();
      expect(item.contentBytes).toBeUndefined();
      expect(item.bytes).toBeUndefined();
    });
  });

  describe('bounds (content-store-body-refused / content-store-limit-refused)', () => {
    it('rejects a binary body larger than 4 MiB with no mutation', () => {
      const { assets } = publishedAssets();
      const tooBig = new Uint8Array(MAX_ASSET_BYTES + 1);
      expectRefusal(
        () => assets.uploadAsset('u1', 'big.bin', tooBig, {
          contentType: 'application/octet-stream',
        }),
        'content-store-body-refused',
      );
      expect(assets.listAssets('u1')).toHaveLength(0);
    });

    it('rejects a string body whose UTF-8 byte length exceeds 4 MiB', () => {
      const { assets } = publishedAssets();
      const tooBig = 'a'.repeat(MAX_ASSET_BYTES + 1);
      expectRefusal(
        () => assets.uploadAsset('u1', 'big.txt', tooBig, { contentType: 'text/plain' }),
        'content-store-body-refused',
      );
    });

    it('accepts a body exactly at the 4 MiB boundary', () => {
      const { assets } = publishedAssets();
      const exact = new Uint8Array(MAX_ASSET_BYTES);
      exact[0] = 1;
      exact[MAX_ASSET_BYTES - 1] = 2;
      const uploaded = assets.uploadAsset('u1', 'exact.bin', exact, {
        contentType: 'application/octet-stream',
      });
      expect(uploaded.sizeBytes).toBe(MAX_ASSET_BYTES);
      expect(uploaded.contentDigest).toBe(sha256(exact));
    });

    it('rejects the 513th asset in a unit with content-store-limit-refused', () => {
      const { assets } = publishedAssets();
      for (let i = 0; i < MAX_ASSETS_PER_UNIT; i += 1) {
        assets.uploadAsset('u1', `asset-${i}.txt`, 'x', { contentType: 'text/plain' });
      }
      expect(assets.listAssets('u1')).toHaveLength(MAX_ASSETS_PER_UNIT);

      expectRefusal(
        () => assets.uploadAsset('u1', 'asset-over.txt', 'x', { contentType: 'text/plain' }),
        'content-store-limit-refused',
      );
      expect(assets.listAssets('u1')).toHaveLength(MAX_ASSETS_PER_UNIT);
    });

    it('enforces path depth <= 16 segments', () => {
      const { assets } = publishedAssets();
      // 17 segments -> refused.
      const tooDeep = `${'a/'.repeat(MAX_PATH_DEPTH)}file.png`;
      expectRefusal(
        () => assets.uploadAsset('u1', tooDeep, 'x', { contentType: 'text/plain' }),
        PATH_REASONS,
      );

      // 16 segments -> accepted.
      const atLimit = `${'a/'.repeat(MAX_PATH_DEPTH - 1)}file.png`;
      const uploaded = assets.uploadAsset('u1', atLimit, 'x', { contentType: 'text/plain' });
      expect(uploaded.path).toBe(atLimit);
    });

    it('enforces path bytes <= 1024', () => {
      const { assets } = publishedAssets();
      // Four 255-byte segments + separators + final segment > 1024 bytes,
      // while each segment individually remains <= 255 bytes.
      const tooLong = [
        'a'.repeat(255),
        'b'.repeat(255),
        'c'.repeat(255),
        'd'.repeat(255),
        'file.png',
      ].join('/');
      expect(Buffer.byteLength(tooLong, 'utf8')).toBeGreaterThan(MAX_PATH_BYTES);
      expectRefusal(
        () => assets.uploadAsset('u1', tooLong, 'x', { contentType: 'text/plain' }),
        PATH_REASONS,
      );
    });

    it('enforces segment bytes <= 255', () => {
      const { assets } = publishedAssets();
      const tooLongSegment = 'a'.repeat(MAX_SEGMENT_BYTES + 1);
      expectRefusal(
        () => assets.uploadAsset('u1', tooLongSegment, 'x', { contentType: 'text/plain' }),
        PATH_REASONS,
      );

      const atLimitSegment = 'a'.repeat(MAX_SEGMENT_BYTES);
      const uploaded = assets.uploadAsset('u1', atLimitSegment, 'x', {
        contentType: 'text/plain',
      });
      expect(uploaded.path).toBe(atLimitSegment);
    });
  });

  describe('path jail (content-store-path-refused / path-refused)', () => {
    it('rejects classic traversal and absolute paths with AssetPathTraversalError compatibility', () => {
      const { assets } = publishedAssets();
      for (const bad of ['../secret.txt', 'a/../../secret.txt', '/etc/passwd']) {
        const err = expectRefusal(
          () => assets.uploadAsset('u1', bad, 'x', { contentType: 'text/plain' }),
          PATH_REASONS,
        );
        expect(err).toBeInstanceOf(AssetPathTraversalError);
      }
    });

    it('rejects dot and dot-dot segments anywhere in the path', () => {
      const { assets } = publishedAssets();
      for (const bad of ['./a.png', 'a/./b.png', 'a/../b.png', 'a/.', 'a/..']) {
        expectRefusal(
          () => assets.uploadAsset('u1', bad, 'x', { contentType: 'text/plain' }),
          PATH_REASONS,
        );
      }
    });

    it('rejects percent-encoded and double-encoded traversal (decode-until-stable, GAP-10)', () => {
      const { assets } = publishedAssets();
      for (const bad of [
        '%2e%2e/secret',
        '%252e%252e/secret',
        '%252e%252e%252fsecret',
        '%252fetc%252fpasswd',
        '%2e%2e%2fsecret',
      ]) {
        expectRefusal(
          () => assets.uploadAsset('u1', bad, 'x', { contentType: 'text/plain' }),
          PATH_REASONS,
        );
      }
      expect(assets.listAssets('u1')).toHaveLength(0);
    });

    it('rejects backslash separators (literal and encoded)', () => {
      const { assets } = publishedAssets();
      for (const bad of ['a\\b.png', '..\\secret.txt', '%5c%5cserver', '%255c']) {
        expectRefusal(
          () => assets.uploadAsset('u1', bad, 'x', { contentType: 'text/plain' }),
          PATH_REASONS,
        );
      }
    });

    it('rejects NUL and control characters (literal and percent-encoded)', () => {
      const { assets } = publishedAssets();
      for (const bad of ['a\u0000b.png', 'a%00b.png', 'a\u0001b.png', 'a%01b.png', 'a\u007fb.png']) {
        expectRefusal(
          () => assets.uploadAsset('u1', bad, 'x', { contentType: 'text/plain' }),
          PATH_REASONS,
        );
      }
    });

    it('rejects empty/whitespace paths and malformed percent encodings', () => {
      const { assets } = publishedAssets();
      for (const bad of ['', '   ', '%ZZ/foo.png', '%E0%A4%A']) {
        expectRefusal(
          () => assets.uploadAsset('u1', bad, 'x', { contentType: 'text/plain' }),
          PATH_REASONS,
        );
      }
    });

    it('rejects the same path-jail violations on serveAsset', () => {
      const { assets } = publishedAssets();
      for (const bad of ['../secret.txt', '%252e%252e/secret', 'a\\b.png', 'a\u0000b.png']) {
        expectRefusal(() => assets.serveAsset('about', bad), PATH_REASONS);
      }
    });

    it('normalizes an accepted percent-encoded path once at upload and serves it (GAP-10)', () => {
      const { assets } = publishedAssets();
      const uploaded = assets.uploadAsset('u1', 'a%20b.css', 'BODY', {
        contentType: 'text/css',
      });
      expect(uploaded.path).toBe('a b.css');
      const served = assets.serveAsset('about', 'a%20b.css');
      expect(served.path).toBe('a b.css');
      expect(served.content).toBe('BODY');
    });
  });

  describe('version/CAS (content-store-version-conflict)', () => {
    it('increments version on update and rejects a stale expectedVersion without mutation', () => {
      const { assets } = publishedAssets();
      const first = assets.uploadAsset('u1', 'logo.png', 'one', { contentType: 'image/png' });
      expect(typeof first.version).toBe('number');
      const v1 = first.version as number;

      const second = assets.uploadAsset('u1', 'logo.png', 'two', {
        contentType: 'image/png',
        expectedVersion: v1,
      });
      expect(typeof second.version).toBe('number');
      expect(second.version as number).toBeGreaterThan(v1);

      // Stale expectedVersion -> conflict with no mutation.
      expectRefusal(
        () =>
          assets.uploadAsset('u1', 'logo.png', 'three', {
            contentType: 'image/png',
            expectedVersion: v1,
          }),
        'content-store-version-conflict',
      );

      const served = assets.serveAsset('about', 'logo.png');
      expect(served.content).toBe('two');
      expect(served.contentDigest).toBe(sha256('two'));
    });
  });

  describe('PUBLISHED-only serving gating preserved (§5.6/§7.7)', () => {
    it('throws PageNotFoundError for binary assets under DRAFT units', () => {
      const store = makeStore();
      store.push(
        makePush({ unitId: 'u1', slug: 'draft', state: 'DRAFT', title: 'Draft', revision: 1 }),
      );
      const assets = new AssetStore(store);
      assets.uploadAsset('u1', 'logo.png', PNG_BYTES, { contentType: 'image/png' });
      expect(() => assets.serveAsset('draft', 'logo.png')).toThrow(PageNotFoundError);
    });

    it('throws PageNotFoundError after unpublish and serves again after publish', () => {
      const { store, assets } = publishedAssets();
      assets.uploadAsset('u1', 'logo.png', PNG_BYTES, { contentType: 'image/png' });

      store.unpublish('u1');
      expect(() => assets.serveAsset('about', 'logo.png')).toThrow(PageNotFoundError);

      store.publish('u1');
      const served = assets.serveAsset('about', 'logo.png');
      expect(Array.from(binaryBytes(served))).toEqual(Array.from(PNG_BYTES));
    });

    it('throws PageNotFoundError for DELETED and absent slugs and missing paths', () => {
      const { store, assets } = publishedAssets();
      assets.uploadAsset('u1', 'logo.png', PNG_BYTES, { contentType: 'image/png' });
      expect(() => assets.serveAsset('about', 'missing.png')).toThrow(PageNotFoundError);
      expect(() => assets.serveAsset('absent', 'logo.png')).toThrow(PageNotFoundError);

      store.delete('u1');
      expect(() => assets.serveAsset('about', 'logo.png')).toThrow(PageNotFoundError);
    });
  });
});
