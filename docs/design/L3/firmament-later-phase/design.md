# L3 design — Firmament NAT/mTLS enrollment, encrypted-session lifecycle, later offline cache

- **Status:** PLAN ONLY — deferred by accepted ruling D-AST-07/D-AST-08; phase-1 seams pinned, later-phase contract open (FR-ASTRAL-20 / GAP-20).
- **Date:** 2026-12-23
- **Companion:** [`unit-tests.md`](./unit-tests.md), [`attack-surface.md`](./attack-surface.md), `docs/foundation-requests/PROVIDENT-NODE-DISPOSITION.md`, `docs/foundation-requests/` FR-ASTRAL-20, `docs/defects.md` GAP-20, `docs/specs/astral-revision-unit-contracts.md`.
- **Current Astral seam / integration points:** `src/reference/bridge.ts` (`encryptedSession:false` seam, `bridge-cache-unsupported`), `src/reference/operator-panes.ts` deferred panels, `tests/unit-k-integration.test.ts` deferred assertions.
- **Dependencies / consumers:** Firmament contract (`firmament.md` §7.3–§7.4, D-AST-07/08) + Provident-Node host-runtime FR-ASTRAL-20. Consumers: host bridge, operator panes, MCP read-only status, future cache/session adapters.

## 1. Scope and boundary

This L3 pass plans Astral-side function signatures, validation/refusal/log
contracts, and test seams for adopting the foundation contract requested by
**FR-ASTRAL-20 (GAP-20)**. No production code changes in this pass; the
standalone reference adapter/seam remains current until the owning foundation
lands. Astral does not edit sibling source.

## 2. Planned TypeScript-style signatures

```ts
export interface FirmamentEnrollmentPort {
  getEnrollmentStatus(input: { bridgeId: string }): Outcome<{ state: 'unsupported' | 'pending' | 'enrolled' | 'expired' | 'revoked'; certificateRef?: string }>;
  requestEnrollment(input: { bridgeId: string; csrRef: string }): Promise<Outcome<{ state: string }>>;
  rotateCertificate(input: { bridgeId: string }): Promise<Outcome<{ rotatedAt: string }>>;
  revokeCertificate(input: { bridgeId: string; reason?: string }): Promise<Outcome<{ revokedAt: string }>>;
}
export interface EncryptedSessionPort {
  getStatus(input: { bridgeId: string }): Outcome<{ bridgeId: string; encryptedSession: boolean; keyLifecycle: 'deferred' | 'active' | 'rotating' | 'revoked' }>;
}
export interface OfflineCacheStatusPort {
  getStatus(input: { bridgeId: string }): Outcome<{ bridgeId: string; offlineCaching: boolean; encrypted: boolean; stale: boolean }>;
}
export function assertPhase1DeferredSeams(input: unknown): Outcome<true>;
```

## 3. State, invariants, validation order, refusals and logging

- Phase 1: `encryptedSession` boolean seam only; no key-lifecycle fields/private keys/handshake; cache requests always `bridge-cache-unsupported`; no cache storage/records/limits/keys; operator panes show deferred/unsupported (GUI-only).
- Later phase only after separate contracts: NAT/mTLS enrollment/rotation/revocation host-owned; E2E session key lifecycle split from cache; offline cache option 1 disabled by default, encrypted at rest, GUI-only enablement/keys, MCP read-only status/staleness; no plaintext/key exposure to Firmament/DOM/MCP/logs.
- Validation order: bridge existence/status -> contract-phase support gate -> bounded shape/secret rejection -> operator origin/credentials if config action.
- Log: `{level:'warn'|'error', subsystem:'astral.firmament', event:'deferred.refused'|'enrollment.refused'|'session.refused'|'cache.refused', operation, refusal, correlationId/requestId, subject:<bridgeId>, field, detail:{redacted:true}}`; no keys/certs/bridge secrets.

## 4. Test seams and fixtures

- Deterministic injected clock (`now`) for expiry/reauth/rotation; no ambient wall-clock assertions.
- Injected fault/refusal seams for foundation ports (auth/connector/vault/filesystem/ACME/tunnel) so every refusal path is reachable without network or real keys.
- Fixed IDs/bytes/digests; no private keys/real credentials in fixtures; secret sentinels for redaction checks.
- Every malformed/invalid case asserts typed refusal/reason, structured redacted log, no state mutation, no uncaught throw/unhandled rejection.
- Battery IDs: `A20-UT-nn` (`unit-tests.md`); attack vectors `A20-AV-nn` (`attack-surface.md`).

## 5. Exit criteria when the foundation contract lands

- Implement the production adapter behind these signatures with `A20-UT-*`, `A20-AV-*`, and the validation trio (`npm test`, `npm run typecheck`, `npm run build`).
- Verify reference-adapter behavior does not regress and no foundation/sibling source is modified from this repo.
