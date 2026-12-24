/**
 * Astral — binary content-store + public-content-provider reference adapters
 * (Unit H / GAP-17, D-37 follow-up).
 *
 * Production ownership of `content/` ProfileLayout storage, atomic writes,
 * FileAccessEvent and reconstruction belongs to Provident-Node `content-store`;
 * this reference adapter wraps the in-memory HostedUnitStore + AssetStore behind
 * ContentAssetStorePort/PublicContentProviderPort-shaped semantics.
 */
import { Asset, AssetContent, AssetStore, InvalidAssetError, UploadAssetOptions } from '../domain/assets';
import { PresentationStore } from '../domain/presentation';
import { HostedUnitStore } from '../domain/store';
import { HostedUnit, PageNotFoundError } from '../domain/types';

export interface ContentAssetMetadata {
  schemaVersion: 1;
  assetId: string;
  unitId: string;
  unitSlug: string;
  assetPath: string;
  contentType: string;
  sizeBytes: number;
  contentDigest: string;
  state: 'active' | 'withdrawn';
  createdAt: string;
  updatedAt: string;
  version: number;
  visibility?: 'public' | 'authenticated';
  cacheControl?: string;
  sourceModule?: string;
  ownerAuthorityId?: string;
  unitRevision?: number;
  requestId?: string;
  quarantineRef?: string;
}

export interface HostedUnitMetadata {
  schemaVersion: 1;
  unitId: string;
  slug: string;
  title: string;
  state: HostedUnit['state'];
  revision: number;
  contentHash: string;
  sourceTool: string;
  updatedAt: string;
  version: number;
  visibility?: 'public' | 'authenticated';
  presentationRef?: string;
  publishedAt?: string;
  deletedAt?: string;
  publicHost?: string;
  sourceModule?: string;
}

function unitMetadata(unit: HostedUnit): HostedUnitMetadata {
  return {
    schemaVersion: 1,
    unitId: unit.unitId,
    slug: unit.slug,
    title: unit.title ?? '',
    state: unit.state,
    revision: unit.revision,
    contentHash: unit.contentHash,
    sourceTool: unit.sourceTool,
    updatedAt: unit.pushedAt,
    version: unit.revision,
    visibility: unit.visibility ?? 'public',
  };
}

function assetMetadata(unit: HostedUnit, asset: Asset): ContentAssetMetadata {
  const uploadedAt = asset.createdAt ?? asset.uploadedAt;
  return {
    schemaVersion: 1,
    assetId: asset.assetId ?? `${unit.unitId}:${asset.path}`,
    unitId: unit.unitId,
    unitSlug: unit.slug,
    assetPath: asset.path,
    contentType: asset.contentType ?? 'application/octet-stream',
    sizeBytes: asset.sizeBytes ?? 0,
    contentDigest: asset.contentDigest ?? '',
    state: asset.state ?? 'active',
    createdAt: uploadedAt,
    updatedAt: asset.updatedAt ?? uploadedAt,
    version: asset.version ?? 1,
    visibility: unit.visibility ?? 'public',
  };
}

function isAuthenticatedViewer(viewer: unknown): boolean {
  if (!viewer || typeof viewer !== 'object') return false;
  const v = viewer as {
    authority?: { kind?: string };
    kind?: string;
  };
  return (
    v.authority?.kind === 'authenticated-viewer' ||
    v.kind === 'authenticated-viewer'
  );
}

function canSee(unit: HostedUnit, viewer: unknown): boolean {
  const visibility = unit.visibility ?? 'public';
  return visibility === 'public' || isAuthenticatedViewer(viewer);
}

function hiddenUnitError(): InvalidAssetError {
  // Non-enumerating error: hidden and absent look identical.
  return new InvalidAssetError('Content unit unavailable', 'content-store-unknown');
}

export class ContentAssetReferenceStore {
  constructor(
    private readonly store: HostedUnitStore,
    private readonly assets: AssetStore,
  ) {}

  uploadAsset(
    unitId: string,
    assetPath: string,
    content: AssetContent,
    opts: UploadAssetOptions = {},
  ): Asset & { assetPath: string; unitSlug: string } {
    const uploaded = this.assets.uploadAsset(unitId, assetPath, content, opts);
    const unit = this.store.get(unitId);
    return { ...uploaded, assetPath: uploaded.path, unitSlug: unit.slug };
  }

  listAssets(unitId: string): ContentAssetMetadata[] {
    const unit = this.store.get(unitId);
    return this.assets
      .listAssets(unitId)
      .map((asset) => assetMetadata(unit, asset));
  }

  serveAsset(slug: string, assetPath: string): Asset {
    const unit = this.store.serve(slug);
    const record = this.assets.lookupAsset(unit.unitId, assetPath);
    if (!record) {
      throw new InvalidAssetError('Unknown asset', 'content-store-unknown');
    }
    if (record.state === 'withdrawn') {
      throw new InvalidAssetError('Asset withdrawn', 'content-store-withdrawn');
    }
    return { ...record, slug: unit.slug };
  }

  withdrawAsset(unitId: string, assetPath: string): ContentAssetMetadata {
    const unit = this.store.get(unitId);
    const withdrawn = this.assets.withdrawAsset(unitId, assetPath);
    return assetMetadata(unit, withdrawn);
  }
}

export class PublicContentProviderReference {
  private readonly presentations: PresentationStore;

  constructor(
    private readonly store: HostedUnitStore,
    private readonly assets: AssetStore,
    presentationStore?: PresentationStore,
  ) {
    this.presentations = presentationStore ?? new PresentationStore(store);
  }

  private publishedFor(
    viewer: unknown,
  ): HostedUnit[] {
    return this.store
      .list()
      .filter((u) => u.state === 'PUBLISHED' && canSee(u, viewer))
      .sort((a, b) => a.revision - b.revision || a.unitId.localeCompare(b.unitId));
  }

  private resolvePublished(
    unitIdOrSlug: string,
    viewer: unknown,
  ): HostedUnit {
    if (typeof unitIdOrSlug !== 'string') throw hiddenUnitError();
    const unit = this.store
      .list()
      .find((u) => u.unitId === unitIdOrSlug || u.slug === unitIdOrSlug);
    if (!unit || unit.state !== 'PUBLISHED' || !canSee(unit, viewer)) {
      throw hiddenUnitError();
    }
    return unit;
  }

  listPublishedUnits(
    _query: { cursor?: string; limit?: number } | undefined,
    viewer: unknown,
  ): { items: HostedUnitMetadata[]; complete: boolean } {
    return {
      items: this.publishedFor(viewer).map(unitMetadata),
      complete: true,
    };
  }

  readPublishedUnit(
    unitIdOrSlug: string,
    viewer: unknown,
  ): {
    metadata: HostedUnitMetadata;
    graph: HostedUnit['graph'];
  } {
    const unit = this.resolvePublished(unitIdOrSlug, viewer);
    return {
      metadata: unitMetadata(unit),
      graph: {
        nodes: [...unit.graph.nodes],
        edges: [...unit.graph.edges],
      },
    };
  }

  readPublicPresentation(
    unitId: string,
    viewer: unknown,
  ): ReturnType<PresentationStore['getPresentation']> {
    const unit = this.store.list().find((u) => u.unitId === unitId);
    if (!unit || unit.state !== 'PUBLISHED' || !canSee(unit, viewer)) {
      throw hiddenUnitError();
    }
    return this.presentations.getPresentation(unitId);
  }

  listPublicAssets(
    unitId: string,
    viewer: unknown,
  ): { items: ContentAssetMetadata[]; complete: boolean } {
    const unit = this.store.list().find((u) => u.unitId === unitId);
    if (!unit || unit.state !== 'PUBLISHED' || !canSee(unit, viewer)) {
      throw hiddenUnitError();
    }
    return {
      items: this.assets
        .listAssets(unitId)
        .map((asset) => assetMetadata(unit, asset)),
      complete: true,
    };
  }
}

void PageNotFoundError;
