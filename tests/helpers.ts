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

/** A valid push request; override any field. */
export function makePush(overrides?: Partial<PushRequest>): PushRequest {
  return {
    schemaVersion: SUPPORTED_SCHEMA_VERSION,
    unitId: 'unit-1',
    graph: makeGraph(),
    state: 'DRAFT',
    contentHash: 'hash-1',
    revision: 1,
    sourceTool: 'astrographer',
    authToken: AUTH_TOKEN,
    ...overrides,
  };
}
