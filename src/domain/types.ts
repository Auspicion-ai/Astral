/**
 * Astral — Unit A core webhost domain types.
 *
 * The hosted-unit model (§5.1), the 4-state machine (§5.1), the
 * `provident-graph/1` push ingestion contract (§5.2), the management surface
 * (§5.3), and serving (§5.4) of `docs/specs/astral-mvp-design.md`.
 */

/** The canonical Provident-graph schema version Astral accepts (§5.2). */
export const SUPPORTED_SCHEMA_VERSION = 'provident-graph/1';

/** The 4-state machine (§5.1). */
export type UnitState = 'DRAFT' | 'PUBLISHED' | 'UNPUBLISHED' | 'DELETED';

/** Unit public visibility (AR-03): default `public`. */
export type UnitVisibility = 'public' | 'authenticated';

/** A node in a Provident graph. */
export interface ProvidentNode {
  id: string;
  type: string;
  [key: string]: unknown;
}

/** An edge in a Provident graph. */
export interface ProvidentEdge {
  source: string;
  target: string;
  [key: string]: unknown;
}

/** A Provident graph payload (§5.2). */
export interface ProvidentGraph {
  nodes: ProvidentNode[];
  edges: ProvidentEdge[];
}

/** A hosted unit (§5.1). */
export interface HostedUnit {
  unitId: string;
  slug: string;
  title?: string;
  sourceTool: string;
  pushedAt: string;
  revision: number;
  state: UnitState;
  contentHash: string;
  /** Public visibility (AR-03); default `public` when omitted. */
  visibility?: UnitVisibility;
  graph: ProvidentGraph;
}

/** A push request (§5.2). */
export interface PushRequest {
  schemaVersion: string;
  unitId: string;
  graph: ProvidentGraph;
  state: 'PUBLISHED' | 'DRAFT';
  /** Content hash; derived from the canonical graph when omitted. */
  contentHash?: string;
  revision: number;
  slug?: string;
  title?: string;
  visibility?: UnitVisibility;
  sourceTool: string;
  /**
   * Transport-supplied credential token. In the standalone harness the HTTP
   * layer sets this from the Bearer credential; a body-supplied token is never
   * authority (AR-07).
   */
  authToken?: string;
}

/** The outcome of a push (§5.2). */
export interface PushResult {
  outcome: 'created' | 'noop' | 'updated';
  unit: HostedUnit;
}

/** A metadata update (§5.3). */
export interface MetadataUpdate {
  slug?: string;
  title?: string;
  visibility?: UnitVisibility;
}

/** A scoped push credential (AR-07 reference seam). */
export interface AuthorizedCredential {
  token: string;
  toolId: string;
  scopes: string[];
  expiresAt?: number;
}

/** Store construction options. */
export interface StoreOptions {
  /** Legacy tokens accepted as full push credentials for harness compatibility. */
  authorizedTokens?: string[];
  /** Scoped suite service credentials (AR-07). */
  authorizedCredentials?: AuthorizedCredential[];
  /** Recompute/verify supplied contentHash (default true, AR-01). */
  verifyContentHash?: boolean;
}

/** §7.1 — a push carries an unsupported schema version. */
export class UnsupportedSchemaVersionError extends Error {
  readonly reason = 'unsupported-schema-version';
  constructor(message = 'Unsupported schema version') {
    super(message);
    this.name = 'UnsupportedSchemaVersionError';
  }
}

/** §7.2 — a push is not authenticated as a known suite tool. */
export class UnauthorizedPushError extends Error {
  readonly reason = 'auth-required';
  constructor(message = 'Unauthorized push') {
    super(message);
    this.name = 'UnauthorizedPushError';
  }
}

/** §7.2 / AR-07 — credential lacks required push scope or tool binding. */
export class InsufficientPushScopeError extends Error {
  readonly reason = 'scope-insufficient';
  constructor(message = 'Insufficient push scope') {
    super(message);
    this.name = 'InsufficientPushScopeError';
  }
}

/** §7.3 — a push carries a stale (≤ stored) revision. */
export class StalePushError extends Error {
  readonly reason = 'stale-push';
  constructor(message = 'Stale push revision') {
    super(message);
    this.name = 'StalePushError';
  }
}

/** §7.12 — a push carries a malformed Provident graph. */
export class MalformedGraphError extends Error {
  readonly reason = 'malformed-graph';
  constructor(message = 'Malformed graph payload') {
    super(message);
    this.name = 'MalformedGraphError';
  }
}

/**
 * A push or metadata request carries a malformed field (invalid state,
 * non-integer/negative revision, empty unit id, invalid slug/visibility, or a
 * content-hash mismatch). Distinct from the graph-payload error (§7.12).
 */
export class MalformedPushError extends Error {
  readonly reason: string;
  constructor(message = 'Malformed push request', reason = 'malformed-push') {
    super(message);
    this.name = 'MalformedPushError';
    this.reason = reason;
  }
}

/** §7.11 — a push targets a DELETED unit id. */
export class DeletedUnitPushError extends Error {
  readonly reason = 'deleted-unit-push';
  constructor(message = 'Push to a deleted unit is rejected') {
    super(message);
    this.name = 'DeletedUnitPushError';
  }
}

/** §7.9 — a publish/metadata update would create a duplicate slug. */
export class DuplicateSlugError extends Error {
  readonly reason = 'duplicate-slug';
  constructor(message = 'Duplicate slug') {
    super(message);
    this.name = 'DuplicateSlugError';
  }
}

/** §7.10 — an operation requests an invalid state transition. */
export class InvalidStateTransitionError extends Error {
  readonly reason = 'invalid-state-transition';
  constructor(message = 'Invalid state transition') {
    super(message);
    this.name = 'InvalidStateTransitionError';
  }
}

/** §7.13 — a management operation targets an unknown unit id. */
export class UnitNotFoundError extends Error {
  readonly reason = 'unit-not-found';
  constructor(message = 'Unit not found') {
    super(message);
    this.name = 'UnitNotFoundError';
  }
}

/** §7.7 — a served slug has no PUBLISHED unit. */
export class PageNotFoundError extends Error {
  readonly reason = 'page-not-found';
  constructor(message = 'Page not found') {
    super(message);
    this.name = 'PageNotFoundError';
  }
}

/** AR-05 — slug collides with a reserved public namespace. */
export class ReservedSlugError extends Error {
  readonly reason = 'public-slug-refused';
  constructor(message = 'Reserved or invalid public slug') {
    super(message);
    this.name = 'ReservedSlugError';
  }
}

/** AR-04 — host separation refused. */
export class HostOriginError extends Error {
  readonly reason: string;
  constructor(message = 'Host/origin refused', reason = 'host-origin-refused') {
    super(message);
    this.name = 'HostOriginError';
    this.reason = reason;
  }
}
