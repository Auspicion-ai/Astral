/**
 * Astral — Unit B/H static-asset store (§5.6, Unit H / D-37 reference adapter).
 *
 * Binary-capable in-memory asset store: string or Uint8Array content, SHA-256
 * digest + sizeBytes + contentType metadata, canonical bounds/path jail, CAS
 * version conflict, withdraw/unknown state, and PUBLISHED-only serving.
 * Production `content/` ProfileLayout storage/FileAccessEvent/reconstruction is
 * foundation `content-store` (GAP-17); this is a reference adapter.
 */
import { createHash, randomUUID } from 'node:crypto';
import { FOUNDATION_LIMITS } from '../reference/foundation-contracts';
import { HostedUnitStore } from './store';
import { PageNotFoundError } from './types';

export type AssetContent = string | Uint8Array;

export interface Asset {
  unitId: string;
  slug: string;
  path: string;
  content?: AssetContent;
  contentType?: string;
  uploadedAt: string;
  assetId?: string;
  sizeBytes?: number;
  contentDigest?: string;
  version?: number;
  createdAt?: string;
  updatedAt?: string;
  state?: 'active' | 'withdrawn';
  /** Present on binary serve results for direct Uint8Array access. */
  contentBytes?: Uint8Array;
}

export interface UploadAssetOptions {
  contentType?: string;
  expectedVersion?: number;
}

export class AssetPathTraversalError extends Error {
  readonly reason = 'content-store-path-refused';
  constructor(message = 'Asset path traversal rejected') {
    super(message);
    this.name = 'AssetPathTraversalError';
  }
}

export class InvalidAssetError extends Error {
  readonly reason: string;
  constructor(message = 'Invalid asset', reason = 'invalid-asset') {
    super(message);
    this.name = 'InvalidAssetError';
    this.reason = reason;
  }
}

const ALLOWED_CONTENT_TYPES = new Set([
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
]);

const MAX_ASSET_BYTES = FOUNDATION_LIMITS['contentStore.maxAssetBytes'] ?? 4 * 1024 * 1024;
const MAX_ASSETS_PER_UNIT = FOUNDATION_LIMITS['contentStore.maxAssetsPerUnit'] ?? 512;
const MAX_PATH_BYTES = FOUNDATION_LIMITS['contentStore.maxPathBytes'] ?? 1024;
const MAX_PATH_DEPTH = FOUNDATION_LIMITS['contentStore.maxPathDepth'] ?? 16;
const MAX_SEGMENT_BYTES = FOUNDATION_LIMITS['contentStore.maxSegmentBytes'] ?? 255;
const MAX_CONTENT_TYPE_BYTES = FOUNDATION_LIMITS['contentStore.maxContentTypeBytes'] ?? 128;

function sha256(bytes: Uint8Array | string): string {
  return createHash('sha256').update(bytes).digest('hex');
}

interface StoredAsset {
  assetId: string;
  unitId: string;
  slug: string;
  path: string;
  content: AssetContent;
  contentType?: string;
  uploadedAt: string;
  createdAt: string;
  updatedAt: string;
  sizeBytes: number;
  contentDigest: string;
  version: number;
  state: 'active' | 'withdrawn';
}

function metadataOf(record: StoredAsset, currentSlug?: string): Asset {
  return {
    assetId: record.assetId,
    unitId: record.unitId,
    slug: currentSlug ?? record.slug,
    path: record.path,
    contentType: record.contentType,
    uploadedAt: record.uploadedAt,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
    sizeBytes: record.sizeBytes,
    contentDigest: record.contentDigest,
    version: record.version,
    state: record.state,
  };
}

function servedOf(record: StoredAsset, currentSlug: string): Asset {
  const base = metadataOf(record, currentSlug);
  const content = record.content;
  if (content instanceof Uint8Array) {
    return { ...base, content, contentBytes: content };
  }
  return { ...base, content };
}

export class AssetStore {
  private readonly store: HostedUnitStore;
  /** Keyed by `unitId + '/' + path` so slug renames keep assets servable. */
  private readonly assets = new Map<string, StoredAsset>();

  constructor(store: HostedUnitStore) {
    this.store = store;
  }

  uploadAsset(
    unitId: string,
    assetPath: string,
    content: AssetContent,
    opts: UploadAssetOptions = {},
  ): Asset {
    const unit = this.store.get(unitId);
    if (!(typeof content === 'string' || content instanceof Uint8Array)) {
      throw new InvalidAssetError('Asset content must be a string or Uint8Array');
    }
    const path = normalizeAssetPath(assetPath);
    assertSafeAssetPath(path);

    // Content type allowlist + max type bytes.
    const contentType = opts.contentType;
    if (contentType !== undefined) {
      if (
        typeof contentType !== 'string' ||
        Buffer.byteLength(contentType, 'utf8') > MAX_CONTENT_TYPE_BYTES ||
        !ALLOWED_CONTENT_TYPES.has(contentType)
      ) {
        throw new InvalidAssetError('Unsupported asset content type', 'content-store-type-refused');
      }
    }

    const bytes =
      typeof content === 'string' ? Buffer.from(content, 'utf8') : content;
    if (bytes.byteLength > MAX_ASSET_BYTES) {
      throw new InvalidAssetError('Asset body too large', 'content-store-body-refused');
    }

    const key = this.key(unit.unitId, path);
    const existing = this.assets.get(key);
    if (opts.expectedVersion !== undefined) {
      const currentVersion = existing?.version ?? 0;
      if (opts.expectedVersion !== currentVersion) {
        throw new InvalidAssetError(
          'Asset version conflict',
          'content-store-version-conflict',
        );
      }
    }
    if (!existing) {
      const count = [...this.assets.values()].filter(
        (a) => a.unitId === unit.unitId && a.state === 'active',
      ).length;
      if (count >= MAX_ASSETS_PER_UNIT) {
        throw new InvalidAssetError('Asset limit reached', 'content-store-limit-refused');
      }
    }
    const now = new Date().toISOString();
    const record: StoredAsset = {
      assetId: existing?.assetId ?? randomUUID(),
      unitId: unit.unitId,
      slug: unit.slug,
      path,
      content,
      contentType: contentType ?? existing?.contentType,
      uploadedAt: now,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
      sizeBytes: bytes.byteLength,
      contentDigest: sha256(bytes),
      version: existing ? existing.version + 1 : 1,
      state: 'active',
    };
    this.assets.set(key, record);
    const served = servedOf(record, unit.slug);
    // Upload returns Asset; for binary content contentBytes is also present.
    return served;
  }

  listAssets(unitId: string): Asset[] {
    const unit = this.store.get(unitId);
    const list: Asset[] = [];
    for (const record of this.assets.values()) {
      if (record.unitId === unitId && record.state === 'active') {
        list.push(metadataOf(record, unit.slug));
      }
    }
    return list;
  }

  serveAsset(slug: string, assetPath: string): Asset {
    const path = normalizeAssetPath(assetPath);
    assertSafeAssetPath(path);
    const unit = this.store.serve(slug);
    const record = this.assets.get(this.key(unit.unitId, path));
    if (!record || record.state === 'withdrawn') {
      throw new PageNotFoundError();
    }
    return servedOf(record, unit.slug);
  }

  /** Lookup an asset record (including withdrawn state) for reference adapters. */
  lookupAsset(unitId: string, assetPath: string): Asset | undefined {
    const path = normalizeAssetPath(assetPath);
    assertSafeAssetPath(path);
    const record = this.assets.get(this.key(unitId, path));
    if (!record) return undefined;
    const served = servedOf(record, record.slug);
    return served;
  }

  /** Withdraw (soft-delete) an asset; unknown path refuses content-store-unknown. */
  withdrawAsset(unitId: string, assetPath: string): Asset {
    const unit = this.store.get(unitId);
    const path = normalizeAssetPath(assetPath);
    assertSafeAssetPath(path);
    const record = this.assets.get(this.key(unit.unitId, path));
    if (!record || record.state === 'withdrawn') {
      throw new InvalidAssetError('Unknown asset', 'content-store-unknown');
    }
    record.state = 'withdrawn';
    record.updatedAt = new Date().toISOString();
    record.version += 1;
    return metadataOf(record, unit.slug);
  }

  private key(unitId: string, path: string): string {
    return unitId + '/' + path;
  }
}

/**
 * Decode percent-encoded paths until stable (GAP-10 / AR-05).
 */
export function normalizeAssetPath(path: string): string {
  if (typeof path !== 'string') {
    throw new AssetPathTraversalError('Asset path must be a string');
  }
  if (path.length === 0 || path.trim().length === 0) {
    throw new AssetPathTraversalError('Invalid asset path');
  }
  let decoded = path;
  for (let i = 0; i < 20; i++) {
    let next: string;
    try {
      next = decodeURIComponent(decoded);
    } catch {
      throw new AssetPathTraversalError('Malformed asset path');
    }
    if (next === decoded) {
      return decoded;
    }
    decoded = next;
  }
  return decoded;
}

function assertSafeAssetPath(path: string): void {
  if (path.length === 0 || path.trim().length === 0) {
    throw new AssetPathTraversalError();
  }
  if (path.startsWith('/') || path.endsWith('/')) {
    throw new AssetPathTraversalError();
  }
  if (path.includes('\\') || /[\u0000-\u001f\u007f]/.test(path)) {
    throw new AssetPathTraversalError();
  }
  if (Buffer.byteLength(path, 'utf8') > MAX_PATH_BYTES) {
    throw new AssetPathTraversalError('Asset path too long');
  }
  const segments = path.split('/');
  if (segments.length > MAX_PATH_DEPTH) {
    throw new AssetPathTraversalError('Asset path too deep');
  }
  for (const segment of segments) {
    if (
      segment.length === 0 ||
      segment === '.' ||
      segment === '..' ||
      Buffer.byteLength(segment, 'utf8') > MAX_SEGMENT_BYTES
    ) {
      throw new AssetPathTraversalError();
    }
  }
}
