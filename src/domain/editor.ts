/**
 * Astral — Unit B in-app Provident-graph editor (§5.5).
 *
 * A thin in-app editor that produces a Provident graph and pushes it through
 * the same `provident-graph/1` ingestion (§5.2), reusing the pinned state
 * machine and idempotency. It is standalone (D2); its output is pushed through
 * the existing push ingestion.
 */
import { createHash } from 'node:crypto';
import { HostedUnitStore } from './store';
import {
  ProvidentGraph,
  PushResult,
  SUPPORTED_SCHEMA_VERSION,
  UnitNotFoundError,
} from './types';

/** Options for a single `editGraph` call. */
export interface EditGraphOptions {
  slug?: string;
  title?: string;
  state?: 'PUBLISHED' | 'DRAFT';
}

/** Options for constructing a `GraphEditor`. */
export interface GraphEditorOptions {
  authToken?: string;
  sourceTool?: string;
}

/**
 * Thin in-app editor. Computes a deterministic contentHash + monotonic revision
 * and pushes through the store's `provident-graph/1` ingestion.
 */
export class GraphEditor {
  private readonly store: HostedUnitStore;
  private readonly authToken?: string;
  private readonly sourceTool: string;

  constructor(store: HostedUnitStore, options: GraphEditorOptions = {}) {
    this.store = store;
    this.authToken = options.authToken;
    this.sourceTool = options.sourceTool ?? 'astral-editor';
  }

  /** §5.5 — author a graph into a unit (create or update via the push path). */
  editGraph(unitId: string, graph: ProvidentGraph, opts: EditGraphOptions = {}): PushResult {
    const contentHash = hashGraph(graph);
    let currentRevision = 0;
    try {
      currentRevision = this.store.get(unitId).revision;
    } catch (err) {
      if (!(err instanceof UnitNotFoundError)) {
        throw err;
      }
      // New unit (or a DELETED tombstone — the push ingestion rejects it, §7.11).
      currentRevision = 0;
    }
    const revision = currentRevision + 1;
    return this.store.push({
      schemaVersion: SUPPORTED_SCHEMA_VERSION,
      unitId,
      graph,
      state: opts.state ?? 'DRAFT',
      contentHash,
      revision,
      slug: opts.slug,
      title: opts.title,
      sourceTool: this.sourceTool,
      authToken: this.authToken,
    });
  }
}

/**
 * A deterministic content hash over the graph (idempotency key, §5.2).
 *
 * Uses SHA-256 over a canonical serialization (object keys sorted recursively)
 * so that semantically-equal graphs hash identically regardless of key order,
 * and the hash is collision-resistant (a custom 32-bit hash would risk false
 * idempotency no-ops → silent content loss).
 */
export function hashGraph(graph: ProvidentGraph): string {
  return createHash('sha256').update(canonicalStringify(graph)).digest('hex');
}

/** Canonical JSON serialization with recursively sorted object keys. */
function canonicalStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return '[' + value.map(canonicalStringify).join(',') + ']';
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  return (
    '{' +
    keys.map((k) => JSON.stringify(k) + ':' + canonicalStringify(obj[k])).join(',') +
    '}'
  );
}
