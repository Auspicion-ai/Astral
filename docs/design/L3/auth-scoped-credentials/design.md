# L3 design — Scoped suite service credentials adoption

- **Status:** PLAN ONLY — contract pinned in Provident-Node commit `00be67b`; **production implementation pending** — green adoption awaits foundation implementation (FR-ASTRAL-11 / GAP-11).
- **Date:** 2026-12-23
- **Companion:** [`unit-tests.md`](./unit-tests.md), [`attack-surface.md`](./attack-surface.md), `docs/foundation-requests/PROVIDENT-NODE-DISPOSITION.md`, `docs/foundation-requests/` FR-ASTRAL-11, `docs/defects.md` GAP-11, `docs/specs/astral-revision-unit-contracts.md`.
- **Current Astral seam / integration points:** `src/reference/credentials.ts` (`ScopedCredentialVerifier`), `src/domain/store.ts` (`authenticatePush`), `src/server/index.ts` (`POST /_astral/push`), `src/mcp/server.ts` (`astral_push_graph`).
- **Dependencies / consumers:** Provident-Node `security-auth` FR-ASTRAL-11. Consumers: push HTTP/MCP/bridge adapters, operator credential provisioning UI (GUI-only), audit/log redaction.

## 1. Scope and boundary

This L3 pass plans Astral-side function signatures, validation/refusal/log
contracts, and test seams for adopting the foundation contract requested by
**FR-ASTRAL-11 (GAP-11)**. No production code changes in this pass; the
standalone reference adapter/seam remains current until the Provident-Node production implementation
lands. Astral does not edit sibling source.

## 2. Planned TypeScript-style signatures

```ts
export interface ScopedServiceCredential {
  schemaVersion: 1;
  credentialId: string;
  tokenHash: string; // one-way hash only; never returned by lookup/logged/echoed
  toolId: string;
  scopes: readonly string[]; // closed scopedServiceScopes; phase 1 includes 'astral:push'
  createdAt: string;
  version: number;
  expiresAt?: string;
  revokedAt?: string;
  rotatedFromCredentialId?: string;
  bridgeIdentityFingerprintRef?: string;
  label?: string;
  createdBy?: string;
  lastUsedAt?: string;
  requestId?: string;
}
export type PublicScopedServiceCredential = Omit<ScopedServiceCredential, 'tokenHash'>;
export interface ScopedServiceCredentialDecision { toolId: string; scopes: readonly string[]; }
export interface ScopedServiceCredentialPort {
  verifyTransport(input: {
    transport: 'http-bearer' | 'mcp-bearer' | 'bridge-mtls';
    token?: string; // Authorization: Bearer only; body/query/cookie never authority
    bridgeIdentityFingerprint?: string; // maps to the registered credential record
    sourceTool?: string; // must equal credential.toolId else scope-insufficient
    requiredScope?: string;
    now?: number;
  }): Outcome<ScopedServiceCredentialDecision>;
}
export interface ScopedServiceCredentialProvisioningPort {
  provision(input: { toolId: string; scopes: string[]; expiresAt?: string }): Promise<Outcome<{ credentialId: string; tokenSecret: string }>>;
  rotate(input: { credentialId: string; scopes?: string[]; expiresAt?: string }): Promise<Outcome<{ credentialId: string; tokenSecret: string; rotatedFromCredentialId: string }>>;
  revoke(input: { credentialId: string; reason?: string }): Promise<Outcome<PublicScopedServiceCredential>>;
}
export function verifyScopedServiceCredential(input: unknown): Outcome<ScopedServiceCredentialDecision>;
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
