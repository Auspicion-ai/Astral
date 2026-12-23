import { hashGraph } from '../src/domain/hash';
import { HostedUnitStore } from '../src/domain/store';
import {
  ProvidentGraph,
  PushRequest,
  StoreOptions,
  SUPPORTED_SCHEMA_VERSION,
} from '../src/domain/types';

/**
 * Shared test fixtures for Unit A (core webhost).
 *
 * These helpers import from `src/domain/*`, which does not exist yet — that is
 * the intended red state. The Implementer must create `src/domain/types.ts`
 * and `src/domain/store.ts` to satisfy the API these tests reference.
 */

/** A token the test store is configured to accept as a known suite tool. */
export const AUTH_TOKEN = 'test-suite-tool-token';

/** Build a store pre-authorized for AUTH_TOKEN. */
export function makeStore(options?: StoreOptions): HostedUnitStore {
  return new HostedUnitStore({ authorizedTokens: [AUTH_TOKEN], ...options });
}

/** A minimal, schema-valid Provident graph. */
export function makeGraph(overrides?: Partial<ProvidentGraph>): ProvidentGraph {
  return {
    nodes: [{ id: 'n1', type: 'text', content: 'hello' }],
    edges: [],
    ...overrides,
  };
}

/**
 * A valid push request; override any field.
 *
 * The content hash is always the canonical hash of the graph (AR-01). Legacy
 * tests that used a different contentHash token to represent different content
 * get a distinct graph node so their intended content change is preserved.
 */
export function makePush(overrides?: Partial<PushRequest>): PushRequest {
  const hasGraph = overrides?.graph !== undefined;
  const graph = hasGraph ? (overrides!.graph as ProvidentGraph) : makeGraph();
  const rest: Partial<PushRequest> = { ...overrides };
  if (!hasGraph && rest.contentHash !== undefined) {
    const content = rest.contentHash === 'h1' ? 'hello' : String(rest.contentHash);
    graph.nodes = [{ id: 'n1', type: 'text', content }];
  }
  delete rest.contentHash;
  return {
    schemaVersion: SUPPORTED_SCHEMA_VERSION,
    unitId: 'unit-1',
    state: 'DRAFT',
    revision: 1,
    sourceTool: 'astrographer',
    authToken: AUTH_TOKEN,
    ...rest,
    graph,
    contentHash: hashGraph(graph),
  };
}
