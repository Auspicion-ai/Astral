/**
 * Astral — Unit A/E core webhost store.
 *
 * In-memory hosted-unit store implementing the push ingestion (§5.2, AR-01),
 * the management surface (§5.3), and serving (§5.4) of
 * `docs/specs/astral-mvp-design.md` / `docs/specs/astral-revision-unit-contracts.md`.
 */
import { hashGraph } from './hash';
import {
  AuthorizedCredential,
  DeletedUnitPushError,
  DuplicateSlugError,
  HostedUnit,
  InsufficientPushScopeError,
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

const PUSH_SCOPE = 'astral:push';
const LEGACY_TOOL_ID = 'legacy';

interface ResolvedCredential {
  toolId: string;
  scopes: string[];
  expiresAt?: number;
}

export class HostedUnitStore {
  private readonly credentials = new Map<string, ResolvedCredential>();
  private readonly verifyContentHash: boolean;
  private readonly units = new Map<string, HostedUnit>();

  constructor(options: StoreOptions = {}) {
    for (const token of options.authorizedTokens ?? []) {
      if (typeof token === 'string' && token.length > 0) {
        this.credentials.set(token, {
          toolId: LEGACY_TOOL_ID,
          scopes: [PUSH_SCOPE],
        });
      }
    }
    for (const cred of options.authorizedCredentials ?? []) {
      this.addCredential(cred);
    }
    this.verifyContentHash = options.verifyContentHash !== false;
  }

  private addCredential(cred: AuthorizedCredential): void {
    if (!cred || typeof cred.token !== 'string' || cred.token.length === 0) return;
    this.credentials.set(cred.token, {
      toolId: cred.toolId,
      scopes: Array.isArray(cred.scopes) ? [...cred.scopes] : [],
      expiresAt: cred.expiresAt,
    });
  }

  private authenticatePush(req: PushRequest): { toolId: string } {
    const token = req.authToken;
    if (typeof token !== 'string' || token.length === 0) {
      throw new UnauthorizedPushError();
    }
    const cred = this.credentials.get(token);
    if (!cred) {
      throw new UnauthorizedPushError();
    }
    if (cred.expiresAt !== undefined && Date.now() > cred.expiresAt) {
      throw new UnauthorizedPushError();
    }
    if (!cred.scopes.includes(PUSH_SCOPE)) {
      throw new InsufficientPushScopeError();
    }
    if (cred.toolId !== LEGACY_TOOL_ID && req.sourceTool !== cred.toolId) {
      throw new InsufficientPushScopeError();
    }
    return { toolId: cred.toolId };
  }

  /** §5.2 / AR-01 — ingest a Provident-graph push. */
  push(req: PushRequest): PushResult {
    if (req.schemaVersion !== SUPPORTED_SCHEMA_VERSION) {
      throw new UnsupportedSchemaVersionError();
    }
    this.authenticatePush(req);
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
    // H4 — a pusher-supplied title must be a string.
    if (req.title !== undefined && typeof req.title !== 'string') {
      throw new MalformedPushError('Malformed push request: title must be a string');
    }
    // AR-03 — visibility must be public or authenticated.
    if (
      req.visibility !== undefined &&
      req.visibility !== 'public' &&
      req.visibility !== 'authenticated'
    ) {
      throw new MalformedPushError(
        'Malformed push request: visibility must be public or authenticated',
        'value-not-admitted',
      );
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

    // AR-01 — derive or verify the canonical content hash.
    const derivedHash = hashGraph(req.graph);
    let contentHash: string;
    if (req.contentHash === undefined) {
      contentHash = derivedHash;
    } else if (typeof req.contentHash !== 'string' || req.contentHash.length === 0) {
      throw new MalformedPushError(
        'Malformed push request: content hash must be a non-empty string',
        'content-hash-mismatch',
      );
    } else if (this.verifyContentHash && req.contentHash !== derivedHash) {
      throw new MalformedPushError(
        'Malformed push request: content hash does not match the canonical graph serialization',
        'content-hash-mismatch',
      );
    } else {
      contentHash = req.contentHash;
    }

    const existing = this.units.get(req.unitId);

    if (existing) {
      if (existing.state === 'DELETED') {
        throw new DeletedUnitPushError();
      }
      const existingVisibility = existing.visibility ?? 'public';
      const metadataSame =
        (req.slug === undefined || req.slug === existing.slug) &&
        (req.title === undefined || req.title === existing.title) &&
        (req.visibility === undefined || req.visibility === existingVisibility);
      const exactReplay =
        req.revision === existing.revision && contentHash === existing.contentHash;

      if (exactReplay) {
        if (metadataSame) {
          return { outcome: 'noop', unit: this.cloneUnit(existing) };
        }
        // Exact triple with differing metadata at the same revision is stale.
        throw new StalePushError();
      }

      if (req.revision <= existing.revision) {
        throw new StalePushError();
      }

      if (contentHash !== existing.contentHash) {
        // Different content hash + higher revision → replace graph, apply
        // supplied metadata, bump revision; state unchanged.
        if (req.slug !== undefined) {
          this.assertValidSlug(req.slug);
          this.assertSlugAvailable(req.slug, req.unitId);
        }
        existing.graph = req.graph;
        existing.revision = req.revision;
        existing.contentHash = contentHash;
        existing.pushedAt = new Date().toISOString();
        if (req.slug !== undefined) existing.slug = req.slug;
        if (req.title !== undefined) existing.title = req.title;
        if (req.visibility !== undefined) existing.visibility = req.visibility;
        return { outcome: 'updated', unit: this.cloneUnit(existing) };
      }

      // Higher revision + same content hash.
      if (metadataSame) {
        // Advances the stored revision only; content/state/timestamps unchanged.
        existing.revision = req.revision;
        return { outcome: 'noop', unit: this.cloneUnit(existing) };
      }
      // Metadata-only change: apply metadata, bump revision, keep graph/state.
      if (req.slug !== undefined) {
        this.assertValidSlug(req.slug);
        this.assertSlugAvailable(req.slug, req.unitId);
      }
      if (req.slug !== undefined) existing.slug = req.slug;
      if (req.title !== undefined) existing.title = req.title;
      if (req.visibility !== undefined) existing.visibility = req.visibility;
      existing.revision = req.revision;
      existing.pushedAt = new Date().toISOString();
      return { outcome: 'updated', unit: this.cloneUnit(existing) };
    }

    // New unit id → created with the pushed state (§5.2).
    const slug = req.slug ?? req.unitId;
    this.assertValidSlug(slug);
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
      contentHash,
      visibility: req.visibility ?? 'public',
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
    this.assertValidSlug(unit.slug);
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
    return this.cloneUnit(unit);
  }

  /** §5.3 — delete any unit. */
  delete(unitId: string): HostedUnit {
    const unit = this.requireUnit(unitId);
    if (unit.state !== 'DELETED') {
      unit.state = 'DELETED';
    }
    return this.cloneUnit(unit);
  }

  /** §5.3 — update a unit's slug/title/visibility (subject to slug uniqueness). */
  updateMetadata(unitId: string, changes: MetadataUpdate): HostedUnit {
    const unit = this.requireUnit(unitId);
    if (unit.state === 'DELETED') {
      throw new UnitNotFoundError();
    }
    // Validate all fields before mutating (no partial state on refusal).
    if (changes.slug !== undefined) {
      this.assertValidSlug(changes.slug);
      this.assertSlugAvailable(changes.slug, unitId);
    }
    if (changes.title !== undefined && typeof changes.title !== 'string') {
      throw new MalformedPushError('Malformed push request: title must be a string');
    }
    if (
      changes.visibility !== undefined &&
      changes.visibility !== 'public' &&
      changes.visibility !== 'authenticated'
    ) {
      throw new MalformedPushError(
        'Malformed push request: visibility must be public or authenticated',
        'value-not-admitted',
      );
    }
    if (changes.slug !== undefined) unit.slug = changes.slug;
    if (changes.title !== undefined) unit.title = changes.title;
    if (changes.visibility !== undefined) unit.visibility = changes.visibility;
    // AR-01 — metadata updates bump the revision.
    unit.revision += 1;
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

  /** §5.4 / AR-05 — reject invalid/reserved slugs. */
  private assertValidSlug(slug: string): void {
    if (typeof slug !== 'string' || slug.trim().length === 0) {
      throw new MalformedPushError('Malformed push request: invalid slug');
    }
    const reserved = new Set([
      'mcp',
      'auth',
      'channel',
      'bootstrap',
      '.well-known',
      '_astral',
      '_operator',
      'admin',
      'operator',
      'assets',
      'static',
      'favicon.ico',
      'robots.txt',
      'sitemap.xml',
    ]);
    if (
      slug.trim() !== slug ||
      Buffer.byteLength(slug, 'utf8') > 128 ||
      slug.startsWith('_') ||
      slug.startsWith('.') ||
      slug.includes('/') ||
      slug.includes('\\') ||
      slug === '.' ||
      slug === '..' ||
      /[\u0000-\u001f\u007f]/.test(slug) ||
      reserved.has(slug.toLowerCase())
    ) {
      throw new MalformedPushError('Malformed push request: invalid slug', 'public-slug-refused');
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

export { VALID_TRANSITIONS };
