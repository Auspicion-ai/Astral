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
  graph: ProvidentGraph;
}

/** A push request (§5.2). */
export interface PushRequest {
  schemaVersion: string;
  unitId: string;
  graph: ProvidentGraph;
  state: 'PUBLISHED' | 'DRAFT';
  contentHash: string;
  revision: number;
  slug?: string;
  title?: string;
  sourceTool: string;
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
}

/** Store construction options. */
export interface StoreOptions {
  /** Tokens accepted as known suite tools for push authorization (§7.2). */
  authorizedTokens?: string[];
}

/** §7.1 — a push carries an unsupported schema version. */
export class UnsupportedSchemaVersionError extends Error {
  constructor(message = 'Unsupported schema version') {
    super(message);
    this.name = 'UnsupportedSchemaVersionError';
  }
}

/** §7.2 — a push is not authenticated as a known suite tool. */
export class UnauthorizedPushError extends Error {
  constructor(message = 'Unauthorized push') {
    super(message);
    this.name = 'UnauthorizedPushError';
  }
}

/** §7.3 — a push carries a stale (≤ stored) revision. */
export class StalePushError extends Error {
  constructor(message = 'Stale push revision') {
    super(message);
    this.name = 'StalePushError';
  }
}

/** §7.12 — a push carries a malformed Provident graph. */
export class MalformedGraphError extends Error {
  constructor(message = 'Malformed graph payload') {
    super(message);
    this.name = 'MalformedGraphError';
  }
}

/**
 * A push or metadata request carries a malformed field (invalid state,
 * non-integer/negative revision, empty unit id, or an invalid slug). This is a
 * dedicated validation error distinct from the graph-payload error (§7.12).
 */
export class MalformedPushError extends Error {
  constructor(message = 'Malformed push request') {
    super(message);
    this.name = 'MalformedPushError';
  }
}

/** §7.11 — a push targets a DELETED unit id. */
export class DeletedUnitPushError extends Error {
  constructor(message = 'Push to a deleted unit is rejected') {
    super(message);
    this.name = 'DeletedUnitPushError';
  }
}

/** §7.9 — a publish/metadata update would create a duplicate slug. */
export class DuplicateSlugError extends Error {
  constructor(message = 'Duplicate slug') {
    super(message);
    this.name = 'DuplicateSlugError';
  }
}

/** §7.10 — an operation requests an invalid state transition. */
export class InvalidStateTransitionError extends Error {
  constructor(message = 'Invalid state transition') {
    super(message);
    this.name = 'InvalidStateTransitionError';
  }
}

/** §7.13 — a management operation targets an unknown unit id. */
export class UnitNotFoundError extends Error {
  constructor(message = 'Unit not found') {
    super(message);
    this.name = 'UnitNotFoundError';
  }
}

/** §7.7 — a served slug has no PUBLISHED unit. */
export class PageNotFoundError extends Error {
  constructor(message = 'Page not found') {
    super(message);
    this.name = 'PageNotFoundError';
  }
}
