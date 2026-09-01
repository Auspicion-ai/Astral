/**
 * Astral — Unit A core webhost store.
 *
 * In-memory hosted-unit store implementing the push ingestion (§5.2), the
 * management surface (§5.3), and serving (§5.4) of
 * `docs/specs/astral-mvp-design.md`.
 */
import {
  DeletedUnitPushError,
  DuplicateSlugError,
  HostedUnit,
  InvalidStateTransitionError,
  MalformedGraphError,
  MalformedPushError,
  MetadataUpdate,
  PageNotFoundError,
  PushRequest,
  PushResult,
  StoreOptions,
  SUPPORTED_SCHEMA_VERSION,
  StalePushError,
  UnauthorizedPushError,
  UnitNotFoundError,
  UnsupportedSchemaVersionError,
} from './types';

/** The valid state transitions (§5.3). */
const VALID_TRANSITIONS: Record<string, boolean> = {
  'DRAFT->PUBLISHED': true,
  'DRAFT->DELETED': true,
  'PUBLISHED->UNPUBLISHED': true,
  'PUBLISHED->DELETED': true,
  'UNPUBLISHED->PUBLISHED': true,
  'UNPUBLISHED->DELETED': true,
};

/** The states a push may carry (§5.2). */
const PUSHABLE_STATES = new Set(['PUBLISHED', 'DRAFT']);

export class HostedUnitStore {
  private readonly authorizedTokens: Set<string>;
  private readonly units = new Map<string, HostedUnit>();

  constructor(options: StoreOptions = {}) {
    this.authorizedTokens = new Set(options.authorizedTokens ?? []);
  }

  /** §5.2 — ingest a Provident-graph push. */
  push(req: PushRequest): PushResult {
    if (req.schemaVersion !== SUPPORTED_SCHEMA_VERSION) {
      throw new UnsupportedSchemaVersionError();
    }
    if (req.authToken === undefined || !this.authorizedTokens.has(req.authToken)) {
      throw new UnauthorizedPushError();
    }
    // §5.2 — the unit id is the idempotency key; it must be a non-empty string.
    if (typeof req.unitId !== 'string' || req.unitId.length === 0) {
      throw new MalformedPushError('Malformed push request: unitId must be a non-empty string');
    }
    // §5.4.1 — a `/` in the unit id would make the `/_astral/units/<id>/...`
    // routes ambiguous, so it is rejected.
    if (req.unitId.includes('/')) {
      throw new MalformedPushError('Malformed push request: unitId must not contain "/"');
    }
    // §5.2 — the pushed state must be PUBLISHED or DRAFT (honored on create).
    if (!PUSHABLE_STATES.has(req.state)) {
      throw new MalformedPushError('Malformed push request: state must be PUBLISHED or DRAFT');
    }
    // §5.2 — the revision is the authoritative ordering key: a non-negative integer.
    if (!Number.isInteger(req.revision) || req.revision < 0) {
      throw new MalformedPushError('Malformed push request: revision must be a non-negative integer');
    }
    // H4 — a pusher-supplied title must be a string (a non-string title would
    // otherwise be stored as-is).
    if (req.title !== undefined && typeof req.title !== 'string') {
      throw new MalformedPushError('Malformed push request: title must be a string');
    }
    // §7.12 — the graph must be an object with array nodes and edges.
    if (
      req.graph == null ||
      !Array.isArray(req.graph.nodes) ||
      !Array.isArray(req.graph.edges) ||
      !req.graph.nodes.every((n) => n != null && typeof n === 'object') ||
      !req.graph.edges.every((e) => e != null && typeof e === 'object')
    ) {
      throw new MalformedGraphError();
    }

    const existing = this.units.get(req.unitId);

    if (existing) {
      if (existing.state === 'DELETED') {
        throw new DeletedUnitPushError();
      }
      // Idempotency: same content hash → no-op success, no state/timestamp change.
      if (req.contentHash === existing.contentHash) {
        // §5.2 — a higher pushed revision still advances the authoritative revision.
        if (req.revision > existing.revision) {
          existing.revision = req.revision;
        }
        return { outcome: 'noop', unit: this.cloneUnit(existing) };
      }
      // Different content hash: stale revision (≤ stored) is rejected (§7.3).
      if (req.revision <= existing.revision) {
        throw new StalePushError();
      }
      // Update: replace graph, bump revision; state unchanged.
      existing.graph = req.graph;
      existing.revision = req.revision;
      existing.contentHash = req.contentHash;
      existing.pushedAt = new Date().toISOString();
      // GAP-2 (resolved): pusher-supplied slug/title take effect on update,
      // subject to slug-uniqueness (§5.3).
      if (req.slug !== undefined) {
        this.assertValidSlug(req.slug);
        this.assertSlugAvailable(req.slug, req.unitId);
        existing.slug = req.slug;
      }
      if (req.title !== undefined) {
        existing.title = req.title;
      }
      return { outcome: 'updated', unit: this.cloneUnit(existing) };
    }

    // New unit id → created with the pushed state (§5.2).
    const slug = req.slug ?? req.unitId;
    this.assertValidSlug(slug);
    // §5.3 — a PUBLISHED push must not shadow a slug already held by another
    // non-DELETED unit.
    if (req.state === 'PUBLISHED') {
      this.assertSlugAvailable(slug, req.unitId);
    }
    const unit: HostedUnit = {
      unitId: req.unitId,
      slug,
      title: req.title,
      sourceTool: req.sourceTool,
      pushedAt: new Date().toISOString(),
      revision: req.revision,
      state: req.state,
      contentHash: req.contentHash,
      graph: req.graph,
    };
    this.units.set(req.unitId, unit);
    return { outcome: 'created', unit: this.cloneUnit(unit) };
  }

  /**
   * §5.3 — list all non-DELETED units ordered by monotonic revision (ascending),
   * tie-broken by unit id ascending (GAP-4 resolved).
   */
  list(): HostedUnit[] {
    return [...this.units.values()]
      .filter((u) => u.state !== 'DELETED')
      .sort((a, b) => a.revision - b.revision || a.unitId.localeCompare(b.unitId))
      .map((u) => this.cloneUnit(u));
  }

  /** §5.3 — get a single unit by id (DELETED units are not recoverable). */
  get(unitId: string): HostedUnit {
    const unit = this.units.get(unitId);
    if (!unit || unit.state === 'DELETED') {
      throw new UnitNotFoundError();
    }
    return this.cloneUnit(unit);
  }

  /** §5.3 — publish a DRAFT or UNPUBLISHED unit. */
  publish(unitId: string): HostedUnit {
    const unit = this.requireUnit(unitId);
    if (unit.state === 'DELETED') {
      throw new InvalidStateTransitionError();
    }
    if (unit.state === 'PUBLISHED') {
      return this.cloneUnit(unit); // no-op success
    }
    this.assertSlugAvailable(unit.slug, unitId);
    unit.state = 'PUBLISHED';
    return this.cloneUnit(unit);
  }

  /** §5.3 — unpublish a PUBLISHED unit. */
  unpublish(unitId: string): HostedUnit {
    const unit = this.requireUnit(unitId);
    if (unit.state === 'PUBLISHED') {
      unit.state = 'UNPUBLISHED';
    }
    // DRAFT / UNPUBLISHED / DELETED → no-op success.
    return this.cloneUnit(unit);
  }

  /** §5.3 — delete any unit. */
  delete(unitId: string): HostedUnit {
    const unit = this.requireUnit(unitId);
    if (unit.state !== 'DELETED') {
      unit.state = 'DELETED';
    }
    // DELETED → no-op success.
    return this.cloneUnit(unit);
  }

  /** §5.3 — update a unit's slug/title (subject to slug uniqueness). */
  updateMetadata(unitId: string, changes: MetadataUpdate): HostedUnit {
    const unit = this.requireUnit(unitId);
    // §5.1 — a DELETED unit is a tombstone; it is not recoverable through the
    // normal surface, so metadata updates are rejected.
    if (unit.state === 'DELETED') {
      throw new UnitNotFoundError();
    }
    if (changes.slug !== undefined) {
      this.assertValidSlug(changes.slug);
      this.assertSlugAvailable(changes.slug, unitId);
      unit.slug = changes.slug;
    }
    // H4 — a metadata title must be a string (a non-string title would
    // otherwise be stored as-is).
    if (changes.title !== undefined && typeof changes.title !== 'string') {
      throw new MalformedPushError('Malformed push request: title must be a string');
    }
    if (changes.title !== undefined) {
      unit.title = changes.title;
    }
    return this.cloneUnit(unit);
  }

  /** §5.4 — serve a PUBLISHED unit at its slug. */
  serve(slug: string): HostedUnit {
    for (const unit of this.units.values()) {
      if (unit.state === 'PUBLISHED' && unit.slug === slug) {
        return this.cloneUnit(unit);
      }
    }
    throw new PageNotFoundError();
  }

  /** Fetch a unit, rejecting unknown ids (§7.13). */
  private requireUnit(unitId: string): HostedUnit {
    const unit = this.units.get(unitId);
    if (!unit) {
      throw new UnitNotFoundError();
    }
    return unit;
  }

  /** §7.9 — reject a slug already held by another non-DELETED unit. */
  private assertSlugAvailable(slug: string, selfId: string): void {
    for (const unit of this.units.values()) {
      if (unit.unitId !== selfId && unit.state !== 'DELETED' && unit.slug === slug) {
        throw new DuplicateSlugError();
      }
    }
  }

  /**
   * §5.4 — reject slugs that are unservable: empty/whitespace-only (§5.4),
   * reserved (`_` prefix, root slug), containing `/` (GAP-3 resolved — `/`
   * is reserved as the slug/asset separator for the §5.6 static-asset store),
   * `.`/`..` (path-traversal), or control characters.
   */
  private assertValidSlug(slug: string): void {
    if (
      typeof slug !== 'string' ||
      slug.trim().length === 0 ||
      slug.startsWith('_') ||
      slug.includes('/') ||
      slug === '.' ||
      slug === '..' ||
      /[\u0000-\u001f\u007f]/.test(slug)
    ) {
      throw new MalformedPushError('Malformed push request: invalid slug');
    }
  }

  /** §5.3 — return a shallow copy so external callers cannot mutate the store. */
  private cloneUnit(unit: HostedUnit): HostedUnit {
    return {
      ...unit,
      graph: {
        nodes: [...unit.graph.nodes],
        edges: [...unit.graph.edges],
      },
    };
  }
}
