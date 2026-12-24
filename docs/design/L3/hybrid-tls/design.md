# L3 design — Native TLS/ACME/SNI/cert-vault and trusted-proxy adoption

- **Status:** PLAN ONLY — contract pinned in Provident-Node commit `00be67b`; **production implementation pending** — green adoption awaits foundation implementation (FR-ASTRAL-16 / GAP-16).
- **Date:** 2026-12-23
- **Companion:** [`unit-tests.md`](./unit-tests.md), [`attack-surface.md`](./attack-surface.md), `docs/foundation-requests/PROVIDENT-NODE-DISPOSITION.md`, `docs/foundation-requests/` FR-ASTRAL-16, `docs/defects.md` GAP-16, `docs/specs/astral-revision-unit-contracts.md`.
- **Current Astral seam / integration points:** `src/domain/public.ts` (`TlsConfig`, `TlsStatus`, `PublicStore.configureTls`, `validateTrustedProxyRequest`), operator `/_operator/astral/tls`, MCP read-only status.
- **Dependencies / consumers:** Provident-Node `host-runtime` FR-ASTRAL-16. Consumers: host-runtime TLS listener, operator TLS pane, public/MCP status, trusted-proxy gate.

## 1. Scope and boundary

This L3 pass plans Astral-side function signatures, validation/refusal/log
contracts, and test seams for adopting the foundation contract requested by
**FR-ASTRAL-16 (GAP-16)**. No production code changes in this pass; the
standalone reference adapter/seam remains current until the owning foundation
lands. Astral does not edit sibling source.

## 2. Planned TypeScript-style signatures

```ts
export interface TlsHostRuntimePort {
  configureTls(config: TlsConfig): Promise<Outcome<TlsStatus>>;
  getStatus(): Outcome<PublicStatus>;
  bindDomain(binding: TlsDomainBinding): Promise<Outcome<TlsStatus>>;
  renewCertificate(domain: string): Promise<Outcome<TlsStatus>>;
  validateTrustedProxyRequest(policy: TrustedProxyPolicy, request: {
    peerAddress: string; forwardedProto?: string; host?: string; origin?: string; hops?: number; headerBytes?: number;
  }): Outcome<true>;
}
export interface TlsCertificateVaultPort {
  resolveSecretRef(ref: string): Promise<Outcome<{ material: Uint8Array; expiresAt?: number }>>;
}
export function normalizeTlsConfig(input: unknown): Outcome<TlsConfig>;
```

## 3. State, invariants, validation order, refusals and logging

- Modes only `disabled|native|trusted-proxy`; native requires `listenerBound:true` + valid domain binding/secret ref/ACME-or-self-signed proof; bare `tls:true` refuses `tls-required` with prior state retained.
- Vault refs only (`vault://...`); inline keys/certs/secret-like fields refused `secret-ref-refused`/`secret-value-refused`; no secret in status/logs/errors.
- Domain grammar/duplicates (`tls-domain-conflict`); expiry unavailable (`tls-certificate-unavailable`, GAP-9); ACME bounded `tls.*`; failure `tls-acme-failed`.
- Trusted proxy: CIDR/IP allowlist, exact `X-Forwarded-Proto: https`, hop/header bounds, Host/Origin preserved; violation `trusted-proxy-refused`/`host-origin-refused`; direct plaintext refused.
- Security config actions operator/GUI-only; read-only status app/MCP.
- Log: `{level:'error'|'warn', subsystem:'astral.tls', event:'tls.refused', operation, refusal, correlationId/requestId, subject:<domain|'tls'>, field, detail:{redacted:true}}`.

## 4. Test seams and fixtures

- Deterministic injected clock (`now`) for expiry/reauth/rotation; no ambient wall-clock assertions.
- Injected fault/refusal seams for foundation ports (auth/connector/vault/filesystem/ACME/tunnel) so every refusal path is reachable without network or real keys.
- Fixed IDs/bytes/digests; no private keys/real credentials in fixtures; secret sentinels for redaction checks.
- Every malformed/invalid case asserts typed refusal/reason, structured redacted log, no state mutation, no uncaught throw/unhandled rejection.
- Battery IDs: `A16-UT-nn` (`unit-tests.md`); attack vectors `A16-AV-nn` (`attack-surface.md`).

## 5. Exit criteria when the foundation contract lands

- Implement the production adapter behind these signatures with `A16-UT-*`, `A16-AV-*`, and the validation trio (`npm test`, `npm run typecheck`, `npm run build`).
- Verify reference-adapter behavior does not regress and no foundation/sibling source is modified from this repo.
