# FR-ASTRAL-15 — Public listener/env/CLI and public-host configuration naming

- **Filed:** 2026-12-23
- **Owner requested:** Provident-Node `host-runtime` / `shared-contracts` (foundation; coordinator gap)
- **Gap:** GAP-15 (`docs/defects.md`; `docs/HANDOFF.md` Round 2)
- **Priority / status:** P2 — blocks production configuration of the public host/listener from a pinned contract — **CONTRACT PINNED — PRODUCTION IMPLEMENTATION PENDING** (Provident-Node design corpus, commit `00be67b`; see [PROVIDENT-NODE-DISPOSITION.md](PROVIDENT-NODE-DISPOSITION.md); not yet implemented in production)
- **Related:** D-AST-03/D-33; `docs/defects.md` GAP-15; handoff `shared-contracts/detailed-plan.md` coordinator gap

## 1. Use case

Shared-contracts notes a coordinator gap: the public listener/env/CLI names and public host configuration are not pinned. Astral exposes standalone options `publicHost` / `appHost` / `operatorHost` and host-separation validation (`src/server/hosts.ts`, `src/server/index.ts`), including distinct public/app/operator hosts/listeners, but a production deployment cannot configure the host from a documented name/default.

## 2. Requested contract

- Pin the canonical configuration names/defaults for public, app, and operator hosts/listeners (env vars, CLI flags, config fields), including bind address/port vs advertised host distinction.
- Specify required host separation: public host distinct from app and operator hostnames (and listener/bind/port where applicable); equal/missing-shared values refuse with typed `HostOriginError` (`host-origin-refused` / `config-invalid`).
- Document precedence between env/config/CLI and how secrets (if any) are referenced; no secret values in config/status/logs.
- Specify startup validation and refusal behavior for missing/mismatched host configuration (fail closed, never start a shared public/app origin silently).
- Provide defaults suitable for local standalone development without weakening production host separation.

## 3. Acceptance rows

- A production config names public/app/operator hosts/listeners from the pinned contract; missing/equal values fail startup with a typed refusal.
- Host/Origin/forwarded-header handling uses the configured values consistently across public, app, and operator surfaces (no public `/_astral`/`/mcp`/`/_operator` exposure).
- Status/read-only config reports the active names without leaking secrets; tests cover host-header/Origin spoofing and misconfiguration.

## 4. Security and invariants

Host separation is a security invariant for D-AST-03/D-33; public/app/operator must not collapse onto one origin accidentally. Configuration errors must fail closed and be observable without leaking values.

## 5. Consumer workaround / current Astral seam

Astral does not patch the foundation and keeps the standalone reference adapter/seam documented in `docs/defects.md` GAP-15 and `docs/HANDOFF.md` Round 2. This request asks the owning foundation to pin/implement the production contract; Astral will adopt it once published.

## 6. Compatibility and non-goals

- Preserve phase-1 fail-closed behavior and existing reference-adapter shapes where possible; new fields/shapes are additive/versioned or explicitly refusal-pinned.
- Do not implement later-phase deferred items ahead of their contracts (see FR-ASTRAL-20 for GAP-20).
- Do not edit sibling-tool source from Astral; this filing is the handoff artifact for the owning project.

## 7. Provident-Node disposition (2026-12-24)

- **Ruling:** D-44 (accepted 2026-12-23; see `../Provident-Node/strata/L1/reviews/astral-firmament-rulings.md` and `astral-gap-decisions.md`).
- **What updated:** Pinned default `http://public.localhost:3779`/bind `127.0.0.1`, `PROVIDENT_PUBLIC_*`, `--public-*`, `publicHost`/`publicPort`/`publicBindHost`, `HostOrigins.public`, precedence/separation/status; cases `SC-IT-66`, `HR-IT-55`, `PKG-IT-46`; guides `docs/guides/public-hosting.md`/`astral-foundation-extensions.md`.
- **Still open:** Provident-Node config/CLI/listener/status production implementation.
- **Status:** Contract pinned in the Provident-Node design corpus; production implementation pending. No part of this FR was rejected.
