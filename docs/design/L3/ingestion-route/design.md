# L3 design — Declared authenticated module HTTP ingestion route

- **Status:** PLAN ONLY — contract pinned in Provident-Node commit `00be67b`; **production implementation pending** — green adoption awaits foundation implementation (FR-ASTRAL-13 / GAP-13).
- **Date:** 2026-12-23
- **Companion:** [`unit-tests.md`](./unit-tests.md), [`attack-surface.md`](./attack-surface.md), `docs/foundation-requests/PROVIDENT-NODE-DISPOSITION.md`, `docs/foundation-requests/` FR-ASTRAL-13, `docs/defects.md` GAP-13, `docs/specs/astral-revision-unit-contracts.md`.
- **Current Astral seam / integration points:** `src/server/index.ts` (`POST /_astral/push`, app/operator surfaces), `src/server/hosts.ts` (host separation), `src/mcp/server.ts` (push graph), `src/domain/store.ts` (precedence/hash).
- **Dependencies / consumers:** Provident-Node `host-runtime` FR-ASTRAL-13 + FR-ASTRAL-11 credentials. Consumers: suite push tools, host route class, MCP/bridge parity.

## 1. Scope and boundary

This L3 pass plans Astral-side function signatures, validation/refusal/log
contracts, and test seams for adopting the foundation contract requested by
**FR-ASTRAL-13 (GAP-13)**. No production code changes in this pass; the
standalone reference adapter/seam remains current until the Provident-Node production implementation
lands. Astral does not edit sibling source.

## 2. Planned TypeScript-style signatures

```ts
export interface ModuleIngestionProviderPort {
  ingest(input: {
    schemaVersion: 1;
    moduleName: string;
    operation: 'pushGraph';
    credentialRef: string;
    body: unknown;
  }): Promise<Outcome<{
    state: 'applied' | 'noop' | 'stale' | 'conflict';
    revision?: number;
    contentHash?: string;
    detailRef?: string;
  }>>;
}
export interface HostIngestionRoute {
  readonly pathClass: 'POST /channel/ingest/<module>/<operation>';
  readonly surface: 'app' | 'operator'; // never public/guest/authenticated-viewer
  readonly operation: 'pushGraph';
  readonly limits: {
    maxRequestBytes: number; maxResponseBytes: number; timeoutMs: number;
    maxConcurrentRequests: number; requestsPerSecPerCredential: number; rateBurst: number;
  };
}
export interface IngestionRouteHostPort {
  dispatchIngestion(input: {
    schemaVersion: 1; moduleName: string; operation: 'pushGraph';
    credentialRef: string; body: unknown;
  }): Promise<Outcome<{ state: string; revision?: number; contentHash?: string; detailRef?: string }>>;
}
export function mapIngestionRefusal(error: unknown): Outcome<never>;
```

## 3. State, invariants, validation order, refusals and logging

- Route lives on app/operator or bridge transport only; never public host/guest/viewer surface.
- Host/Origin/binding enforced; body size/timeout before parse; JSON/graph/schema/hash validation before mutation.
- Credential authority transport-only; toolId/sourceTool binding via FR-ASTRAL-11.
- Mapping: 401 auth, 403 scope, 400 malformed/schema/graph/hash, 409 stale/deleted/duplicate/transition, 413 body cap; no mutation on refusal.
- Log: `{level:'error'|'warn', subsystem:'astral.ingestion', event:'push.refused', operation, refusal, correlationId/requestId, subject:<unitId|routeId>, field, detail:{redacted:true}}`; no raw body/token/graph.

## 4. Test seams and fixtures

- Deterministic injected clock (`now`) for expiry/reauth/rotation; no ambient wall-clock assertions.
- Injected fault/refusal seams for foundation ports (auth/connector/vault/filesystem/ACME/tunnel) so every refusal path is reachable without network or real keys.
- Fixed IDs/bytes/digests; no private keys/real credentials in fixtures; secret sentinels for redaction checks.
- Every malformed/invalid case asserts typed refusal/reason, structured redacted log, no state mutation, no uncaught throw/unhandled rejection.
- Battery IDs: `A13-UT-nn` (`unit-tests.md`); attack vectors `A13-AV-nn` (`attack-surface.md`).

## 5. Exit criteria when the foundation contract lands

- Implement the production adapter behind these signatures with `A13-UT-*`, `A13-AV-*`, and the validation trio (`npm test`, `npm run typecheck`, `npm run build`).
- Verify reference-adapter behavior does not regress and no foundation/sibling source is modified from this repo.
