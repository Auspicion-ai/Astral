# FR-ASTRAL-11 — Scoped suite service credentials for push ingestion

- **Filed:** 2026-12-23
- **Owner requested:** Provident-Node `security-auth` (foundation)
- **Gap:** GAP-11 (`docs/defects.md`; `docs/HANDOFF.md` Round 2)
- **Priority / status:** P1 — blocks production authenticated suite push/ingestion per D-AST-09 — **CONTRACT PINNED — PRODUCTION IMPLEMENTATION PENDING** (Provident-Node design corpus, commit `00be67b`; see [PROVIDENT-NODE-DISPOSITION.md](PROVIDENT-NODE-DISPOSITION.md); not yet implemented in production)
- **Related:** D-AST-09; `docs/specs/astral.md` §6.1–§6.3/§6.10–§6.11; `docs/defects.md` GAP-11; `docs/handoff/2026-12-23-astral-firmament/provident-node/strata/L2/shared-contracts/interface.md`

## 1. Use case

Astral push ingestion must authenticate a calling suite tool and bind its authority to a `toolId`, required scope (`astral:push`), expiry/revocation, and optionally a bridge mTLS identity. The same credential mechanism must work for HTTP `POST /_astral/push`, MCP `astral_push_graph`, and bridge mTLS delivery. Today Astral carries a local reference seam (`src/reference/credentials.ts` `ScopedCredentialVerifier`; `AuthorizedCredential` in `src/domain/types.ts`) and transport-only Bearer injection (`src/server/index.ts`, `POST /_astral/push`), because the foundation has no pinned credential/scope schema.

## 2. Requested contract

- Pin the scoped suite service credential record/format: `{token, toolId, scopes: string[], expiresAt?}` or its foundation-owned equivalent, with explicit scope vocabulary (at minimum `astral:push`; other suite scopes may be registered).
- Pin transport rules: Bearer credential on HTTP, MCP principal/credential binding, and injected bridge-mTLS identity; body-supplied tokens/`authToken` are never authority.
- Pin expiry, revocation, rotation, and how `toolId` is matched to a supplied `source_tool` (mismatch refused).
- Pin the refusal names: unauthenticated (`auth-required`), missing/wrong scope (`scope-insufficient`), expired (`auth-required`), revoked/unknown tool.
- Provide provisioning/administration ownership (host/operator) with no secret material in logs, errors, MCP results, or public responses.

## 3. Acceptance rows

- A valid scoped credential is accepted on HTTP push, MCP push, and bridge-mTLS identity; all three derive the same effective `toolId`/scope decision.
- A missing/unknown/expired/revoked token is refused with no state mutation; a wrong-scope credential or `source_tool` mismatch is refused `scope-insufficient` with no state mutation.
- A valid credential cannot be forged by body `authToken` or by supplying a different `source_tool`.
- Token values never appear in logs, errors, status, MCP output, or FileAccessEvent; the contract is versioned and documented in `docs/guides/*`.

## 4. Security and invariants

Credential values are host-held secrets; transport-only validation and redaction are mandatory. Scope/tool binding must be fail-closed. No ambient tool identity or trust in caller-supplied `source_tool`.

## 5. Consumer workaround / current Astral seam

Astral does not patch the foundation and keeps the standalone reference adapter/seam documented in `docs/defects.md` GAP-11 and `docs/HANDOFF.md` Round 2. This request asks the owning foundation to pin/implement the production contract; Astral will adopt it once published.

## 6. Compatibility and non-goals

- Preserve phase-1 fail-closed behavior and existing reference-adapter shapes where possible; new fields/shapes are additive/versioned or explicitly refusal-pinned.
- Do not implement later-phase deferred items ahead of their contracts (see FR-ASTRAL-20 for GAP-20).
- Do not edit sibling-tool source from Astral; this filing is the handoff artifact for the owning project.

## 7. Provident-Node disposition (2026-12-24)

- **Ruling:** D-41 (accepted 2026-12-23; see `../Provident-Node/strata/L1/reviews/astral-firmament-rulings.md` and `astral-gap-decisions.md`).
- **What updated:** Canonical `ScopedServiceCredential`/`scopedServiceScopes`/`scopedService.*` limits/fault points; security-auth/host-runtime/mcp-surface/module-system design contracts; guide `docs/guides/suite-services.md`; cases `SC-IT-63`, `SEC-IT-58`, `HR-IT-51`, `MS-IT-62`, `MCP-IT-47/48`, `EJ-IT-78`.
- **Still open:** Provident-Node production credential store/provisioning/verification/Bearer+bridge-mTLS implementation and release.
- **Status:** Contract pinned in the Provident-Node design corpus; production implementation pending. No part of this FR was rejected.
