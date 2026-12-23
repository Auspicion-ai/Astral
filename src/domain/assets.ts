/**
 * Astral — Unit B static-asset store (§5.6).
 *
 * Assets (images/CSS/JS) are stored under each unit's slug and served at
 * `GET /<slug>/<asset-path>` for PUBLISHED units. Asset identity = the unit's
 * slug + a path within that unit's asset namespace. Upload/list are management
 * operations; serving is public and PUBLISHED-only.
 */
import { HostedUnitStore } from './store';
import { PageNotFoundError, UnitNotFoundError } from './types';

/** A stored static asset (§5.6). */
export interface Asset {
  unitId: string;
  slug: string;
  path: string;
  content: string;
  contentType?: string;
  uploadedAt: string;
}

/** Options for `uploadAsset`. */
export interface UploadAssetOptions {
  contentType?: string;
}

/** §7.6 — an asset path uses `..` or absolute-path traversal. */
export class AssetPathTraversalError extends Error {
  constructor(message = 'Asset path traversal rejected') {
    super(message);
    this.name = 'AssetPathTraversalError';
  }
}

/** §7.4/§5.6 — an asset upload carries an invalid field (content/contentType/path). */
export class InvalidAssetError extends Error {
  constructor(message = 'Invalid asset') {
    super(message);
    this.name = 'InvalidAssetError';
  }
}

/** Content types allowed for served assets (§7.4 — image/css/js only). */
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

/**
 * In-memory static-asset store. Management ops validate unit existence via
 * `store.get` (§7.13); serving is PUBLISHED-only via `store.serve` (§7.7).
 */
export class AssetStore {
  private readonly store: HostedUnitStore;
  /** Keyed by `slug + '/' + path` so asset identity = slug + path (§5.6). */
  private readonly assets = new Map<string, Asset>();

  constructor(store: HostedUnitStore) {
    this.store = store;
  }

  /** §5.6 — upload an asset under a unit (management op; unit must exist). */
  uploadAsset(
    unitId: string,
    assetPath: string,
    content: string,
    opts: UploadAssetOptions = {},
  ): Asset {
    // §7.13 — unknown or DELETED unit id → UnitNotFoundError.
    const unit = this.store.get(unitId);
    // §5.6/§7.6 — normalize (decode) the path once at upload and store the
    // canonical form, so encoded traversal is rejected and serving matches.
    const path = normalizeAssetPath(assetPath);
    assertSafeAssetPath(path);
    // §7.4 — content and contentType must be strings; contentType allowlisted.
    if (typeof content !== 'string') {
      throw new InvalidAssetError('Asset content must be a string');
    }
    const contentType = opts.contentType;
    if (contentType !== undefined) {
      if (typeof contentType !== 'string' || !ALLOWED_CONTENT_TYPES.has(contentType)) {
        throw new InvalidAssetError('Unsupported asset content type');
      }
    }
    const asset: Asset = {
      unitId,
      slug: unit.slug,
      path,
      content,
      contentType,
      uploadedAt: new Date().toISOString(),
    };
    // Asset identity is keyed by unit id + path so slug renames keep assets
    // servable under the unit's current slug (AR-01 / Unit E).
    this.assets.set(this.key(unit.unitId, path), asset);
    return { ...asset };
  }

  /** §5.6 — list the assets uploaded under a unit (management op). */
  listAssets(unitId: string): Asset[] {
    // §7.13 — unknown or DELETED unit id → UnitNotFoundError.
    const unit = this.store.get(unitId);
    const list: Asset[] = [];
    for (const asset of this.assets.values()) {
      if (asset.unitId === unitId) {
        list.push({ ...asset, slug: unit.slug });
      }
    }
    return list;
  }

  /** §5.6 — serve an asset at `GET /<slug>/<asset-path>` (PUBLISHED only). */
  serveAsset(slug: string, assetPath: string): Asset {
    const path = normalizeAssetPath(assetPath);
    assertSafeAssetPath(path);
    // §7.7 — non-PUBLISHED or absent slug → PageNotFoundError.
    const unit = this.store.serve(slug);
    const asset = this.assets.get(this.key(unit.unitId, path));
    if (!asset) {
      throw new PageNotFoundError();
    }
    return { ...asset, slug: unit.slug };
  }

  private key(unitId: string, path: string): string {
    return unitId + '/' + path;
  }
}

/**
 * §5.6 — decode a percent-encoded asset path to its single canonical form.
 *
 * GAP-10: decode fully (until stable) so a double-encoded traversal such as
 * `%252e%252e/secret` collapses to `../secret` and is rejected at upload,
 * rather than being stored in a form that serveAsset would later reject. A
 * fully-decoded stored path is always servable (serving decodes to the same
 * canonical form), so no stored-but-unservable state can arise.
 */
export function normalizeAssetPath(path: string): string {
  if (typeof path !== 'string') {
    throw new InvalidAssetError('Asset path must be a string');
  }
  let decoded = path;
  // Each decodeURIComponent pass either shrinks the string or leaves it
  // unchanged, so this terminates; the cap guards pathological inputs.
  for (let i = 0; i < 20; i++) {
    let next: string;
    try {
      next = decodeURIComponent(decoded);
    } catch {
      throw new InvalidAssetError('Malformed asset path');
    }
    if (next === decoded) {
      return decoded;
    }
    decoded = next;
  }
  return decoded;
}

/** §7.6 — reject `..` traversal, absolute paths, and whitespace-only paths. */
function assertSafeAssetPath(path: string): void {
  if (path.length === 0 || path.trim().length === 0) {
    throw new AssetPathTraversalError();
  }
  if (path.startsWith('/')) {
    throw new AssetPathTraversalError();
  }
  for (const segment of path.split('/')) {
    if (segment === '..') {
      throw new AssetPathTraversalError();
    }
  }
}
