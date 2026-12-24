# FR-ASTRAL-13 — Declared authenticated module HTTP ingestion route / provider seam

- **Filed:** 2026-12-23
- **Owner requested:** Provident-Node `host-runtime` (foundation)
- **Gap:** GAP-13 (`docs/defects.md`; `docs/HANDOFF.md` Round 2)
- **Priority / status:** P1 — production push needs a declared host-runtime route capability (D-AST-09 vs D-33/D-40) — **CONTRACT PINNED — PRODUCTION IMPLEMENTATION PENDING** (Provident-Node design corpus, commit `00be67b`; see [PROVIDENT-NODE-DISPOSITION.md](PROVIDENT-NODE-DISPOSITION.md); not yet implemented in production)
- **Related:** D-AST-09; D-33/D-40 (`astral-firmament-extensions.md`); `docs/defects.md` GAP-13; `docs/specs/astral.md` §4.2/§6.1–§6.3

## 1. Use case

D-AST-09 requires `provident-graph/1` push over a declared authenticated ingestion route. D-33 assigns the public listener surface to host-runtime and D-40 grants modules operator-origin admin routes, but modules have no general HTTP route/provider seam for service-to-service push. Astral runs a standalone reference route `POST /_astral/push` (`src/server/index.ts`) and an MCP push tool; production deployment cannot declare the route without a host-runtime contract.

## 2. Requested contract

- Pin a host-runtime-declared authenticated route/provider seam for module HTTP ingestion (or formally designate MCP/bridge mTLS as the only production push transport).
- Specify route registration/ownership, host/origin binding, method/path grammar, body limits, timeout/abort, and how the host dispatches to the module provider without granting general arbitrary-route authority.
- Reuse the scoped suite credential contract (FR-ASTRAL-11): `toolId`, scope `astral:push`, expiry/revocation, and bridge mTLS identity where applicable.
- Keep the public surface isolated: ingestion routes must never be served on the public host/route class or reachable by guests; operator/app origins remain distinct.
- Pin canonical refusals and error mapping (401 auth, 403 scope, 400 malformed/schema/graph/hash, 409 stale/deleted/conflict, 413 size) and no-mutation guarantees.

## 3. Acceptance rows

- A declared ingestion route accepts a valid scoped push on the app/operator or bridge transport and rejects unauthenticated/wrong-scope/public-origin calls.
- Request bounds, JSON/graph validation, canonical content-hash verification, revision precedence, and error mapping match D-AST-09/AR-01.
- The route is absent from the public listener and from guest/authenticated-viewer surfaces; MCP/bridge parity remains available.
- Route declaration/registration is bounded and operator/host-controlled; no module can claim an arbitrary public route or impersonate another module.

## 4. Security and invariants

Ingestion is a privileged service-to-service surface. Fail closed on missing credential/route authority; never expose it on the public host; never trust body tokens or caller-declared origins; enforce body/size/timeout bounds.

## 5. Consumer workaround / current Astral seam

Astral does not patch the foundation and keeps the standalone reference adapter/seam documented in `docs/defects.md` GAP-13 and `docs/HANDOFF.md` Round 2. This request asks the owning foundation to pin/implement the production contract; Astral will adopt it once published.

## 6. Compatibility and non-goals

- Preserve phase-1 fail-closed behavior and existing reference-adapter shapes where possible; new fields/shapes are additive/versioned or explicitly refusal-pinned.
- Do not implement later-phase deferred items ahead of their contracts (see FR-ASTRAL-20 for GAP-20).
- Do not edit sibling-tool source from Astral; this filing is the handoff artifact for the owning project.

## 7. Provident-Node disposition (2026-12-24)

- **Ruling:** D-42 (accepted 2026-12-23; see `../Provident-Node/strata/L1/reviews/astral-firmament-rulings.md` and `astral-gap-decisions.md`).
- **What updated:** Host-owned `POST /channel/ingest/<module>/<operation>` (`pushGraph`), `ModuleIngestionProviderPort`, `ingest.*` bounds, D-41 auth/mTLS reuse, refusal mapping; cases `SC-IT-64`, `HR-IT-51`, `MS-IT-62`, `MCP-IT-48`; guide `docs/guides/suite-services.md`.
- **Still open:** Provident-Node route/provider/MCP push production implementation. Note pinned route path differs from the reference `POST /_astral/push` route.
- **Status:** Contract pinned in the Provident-Node design corpus; production implementation pending. No part of this FR was rejected.
