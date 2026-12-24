# L3 design — Scoped suite service credentials adoption

- **Status:** PLAN ONLY — **green implementation awaits foundation work** (FR-ASTRAL-11 / GAP-11).
- **Date:** 2026-12-23
- **Companion:** [`unit-tests.md`](./unit-tests.md), [`attack-surface.md`](./attack-surface.md), `docs/foundation-requests/` FR-ASTRAL-11, `docs/defects.md` GAP-11, `docs/specs/astral-revision-unit-contracts.md`.
- **Current Astral seam / integration points:** `src/reference/credentials.ts` (`ScopedCredentialVerifier`), `src/domain/store.ts` (`authenticatePush`), `src/server/index.ts` (`POST /_astral/push`), `src/mcp/server.ts` (`astral_push_graph`).
- **Dependencies / consumers:** Provident-Node `security-auth` FR-ASTRAL-11. Consumers: push HTTP/MCP/bridge adapters, operator credential provisioning UI (GUI-only), audit/log redaction.

## 1. Scope and boundary

This L3 pass plans Astral-side function signatures, validation/refusal/log
contracts, and test seams for adopting the foundation contract requested by
**FR-ASTRAL-11 (GAP-11)**. No production code changes in this pass; the
standalone reference adapter/seam remains current until the owning foundation
lands. Astral does not edit sibling source.

## 2. Planned TypeScript-style signatures

```ts
export interface SuiteServiceCredential {
  token: string;
  toolId: string;
  scopes: readonly string[];
  expiresAt?: number;
}
export interface VerifiedToolCredential { toolId: string; scopes: readonly string[]; expiresAt?: number; }
export interface ScopedCredentialPort {
  verifyTransport(input: {
    transport: 'bearer' | 'mcp' | 'bridge-mtls';
    token?: string;
    sourceTool?: string;
    bridgeIdentity?: { commonName?: string; spiffeId?: string };
    requiredScope?: string;
    now?: number;
  }): Outcome<VerifiedToolCredential>;
}
export interface SuiteCredentialProvisioningPort {
  provision(input: { toolId: string; scopes: string[]; expiresAt?: number }): Promise<Outcome<SuiteServiceCredential>>;
  revoke(input: { token?: string; credentialId?: string }): Promise<Outcome<{ revoked: boolean }>>;
  rotate(input: { credentialId: string; scopes?: string[]; expiresAt?: number }): Promise<Outcome<SuiteServiceCredential>>;
}
export function normalizeSuiteScopes(input: unknown): Outcome<readonly string[]>;
export function credentialMatchesTool(input: { credential: VerifiedToolCredential; sourceTool: unknown }): Outcome<true>;
```

## 3. State, invariants, validation order, refusals and logging

- Transport-only authority: Bearer, MCP principal, or bridge-mTLS identity; body `authToken` is never authority.
- Validation order: transport present -> credential lookup + expiry/revocation -> required scope (`astral:push`) -> `sourceTool === toolId`.
- Refusals: missing/unknown/expired/revoked `auth-required`; missing scope or sourceTool mismatch `scope-insufficient`; no state mutation.
- Redaction: token/secret never in errors, logs, status, MCP results, FileAccessEvent, or audit.
- Log: `{level:'error'|'warn', subsystem:'astral.auth', event:'credential.refused', operation, refusal, correlationId/requestId, subject:<toolId|'credential'>, detail:{redacted:true}}`.

## 4. Test seams and fixtures

- Deterministic injected clock (`now`) for expiry/reauth/rotation; no ambient wall-clock assertions.
- Injected fault/refusal seams for foundation ports (auth/connector/vault/filesystem/ACME/tunnel) so every refusal path is reachable without network or real keys.
- Fixed IDs/bytes/digests; no private keys/real credentials in fixtures; secret sentinels for redaction checks.
- Every malformed/invalid case asserts typed refusal/reason, structured redacted log, no state mutation, no uncaught throw/unhandled rejection.
- Battery IDs: `A11-UT-nn` (`unit-tests.md`); attack vectors `A11-AV-nn` (`attack-surface.md`).

## 5. Exit criteria when the foundation contract lands

- Implement the production adapter behind these signatures with `A11-UT-*`, `A11-AV-*`, and the validation trio (`npm test`, `npm run typecheck`, `npm run build`).
- Verify reference-adapter behavior does not regress and no foundation/sibling source is modified from this repo.
