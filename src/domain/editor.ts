/**
 * Astral — Unit B in-app Provident-graph editor (§5.5).
 *
 * A thin in-app editor that produces a Provident graph and pushes it through
 * the same `provident-graph/1` ingestion (§5.2), reusing the pinned state
 * machine and idempotency. It is standalone (D2); its output is pushed through
 * the existing push ingestion.
 */
import { HostedUnitStore } from './store';
import { canonicalStringify, hashGraph } from './hash';
import {
  ProvidentGraph,
  PushResult,
  SUPPORTED_SCHEMA_VERSION,
  UnitNotFoundError,
} from './types';

export { canonicalStringify, hashGraph };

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


