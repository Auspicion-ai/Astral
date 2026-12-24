# L3 design — Declared authenticated module HTTP ingestion route

- **Status:** PLAN ONLY — **green implementation awaits foundation work** (FR-ASTRAL-13 / GAP-13).
- **Date:** 2026-12-23
- **Companion:** [`unit-tests.md`](./unit-tests.md), [`attack-surface.md`](./attack-surface.md), `docs/foundation-requests/` FR-ASTRAL-13, `docs/defects.md` GAP-13, `docs/specs/astral-revision-unit-contracts.md`.
- **Current Astral seam / integration points:** `src/server/index.ts` (`POST /_astral/push`, app/operator surfaces), `src/server/hosts.ts` (host separation), `src/mcp/server.ts` (push graph), `src/domain/store.ts` (precedence/hash).
- **Dependencies / consumers:** Provident-Node `host-runtime` FR-ASTRAL-13 + FR-ASTRAL-11 credentials. Consumers: suite push tools, host route class, MCP/bridge parity.

## 1. Scope and boundary

This L3 pass plans Astral-side function signatures, validation/refusal/log
contracts, and test seams for adopting the foundation contract requested by
**FR-ASTRAL-13 (GAP-13)**. No production code changes in this pass; the
standalone reference adapter/seam remains current until the owning foundation
lands. Astral does not edit sibling source.

## 2. Planned TypeScript-style signatures

```ts
export interface IngestionRouteRegistration {
  schemaVersion: 1; routeId: string; moduleName: 'astral'; path: string;
  methods: readonly ['POST']; auth: 'scoped-suite-credential' | 'bridge-mtls';
  maxBodyBytes: number; timeoutMs: number;
}
export interface NormalizedPushHttpRequest {
  schemaVersion: string; unitId: string; graph: ProvidentGraph;
  state: 'PUBLISHED' | 'DRAFT'; contentHash?: string; revision: number;
  slug?: string; title?: string; visibility?: UnitVisibility; sourceTool: string;
  transportCredential: VerifiedToolCredential;
}
export interface IngestionRoutePort {
  registerRoute(registration: IngestionRouteRegistration): Promise<Outcome<{ routeId: string }>>;
  handlePush(request: NormalizedPushHttpRequest): Promise<Outcome<PushResult>>;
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
