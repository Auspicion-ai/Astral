# FR-ASTRAL-19 — BridgePort outbound tunnel/keepalive/static address and admin route/panel authority

- **Filed:** 2026-12-23
- **Owner requested:** Provident-Node `host-runtime` / `mcp-surface` / `security-auth` (foundation)
- **Gap:** GAP-19 (`docs/defects.md`; `docs/HANDOFF.md` Round 2)
- **Priority / status:** P1 — required for D-AST-06 bridge deployment and D-AST-10 operator panes — **CONTRACT PINNED — PRODUCTION IMPLEMENTATION PENDING** (Provident-Node design corpus, commit `00be67b`; see [PROVIDENT-NODE-DISPOSITION.md](PROVIDENT-NODE-DISPOSITION.md); not yet implemented in production)
- **Related:** D-AST-06; D-39/D-40 (`astral-firmament-extensions.md`); `docs/defects.md` GAP-19; `docs/specs/astral.md` §4.4–§4.5/§6.8–§6.9/§6.16–§6.17

## 1. Use case

D-AST-06/D-39 require a host bridge subsystem/provider port: outbound dial, mTLS, persistent connection, state machine, keepalive/reconnect/backoff, static address, generic `BridgeTarget = {targetId, kind: 'provident-app' | 'local-web-app', label?}`, config vault refs, and no phase-1 offline cache. D-AST-10/D-40 require generic operator-origin admin route/panel registry authority/dispatch for GUI-only security configuration. The handoff has shared-contracts types/ports only, no host-runtime/mcp-surface/security-auth implementation. Astral provides reference `BridgeReferencePort`/`AstralBridgeService` (`src/reference/bridge.ts`) and `OperatorPaneRegistry`/`OperatorAuthGate` (`src/reference/operator-panes.ts`) with no real tunnel/network/admin authority runtime.

## 2. Requested contract

- Implement `BridgePort` host runtime: in-memory/persistent bridge state machine (`disconnected|connecting|connected|failed`; `offline-caching` unreachable in phase 1 with `bridge-cache-unsupported`), outbound mTLS dial, bounded connect/handshake/keepalive timeouts, reconnect backoff/jitter/max attempts, static-address provisioning/status, config record validation (vault refs only, no inline keys/certs), generic targets.
- Pin wire status/config shapes (no `schemaVersion` on `BridgeStatus`/`BridgeTarget`; `schemaVersion:1` on `BridgeConfigRecord`), canonical refusals (`bridge-target-invalid`/`bridge-target-unknown`, `bridge-state-refused`, `bridge-auth-failed`, `bridge-connect-failed`, `bridge-id-unknown`, `bridge-static-address-unavailable`, `secret-ref-invalid`/`secret-value-refused`, `bridge-cache-unsupported`).
- Implement `AdminRoutePanelPort`/operator registry authority/dispatch: operator-surface-only route/panel registration, bounds/collision/unknown/invalid refusals (`admin-route-*`/`admin-panel-*`/`panel-unreachable`), operator-origin Host/Origin/cookie/CSRF/fresh-reauth/role/scope gate, audit redaction, and Astral privileged panels (custom domain, TLS/ACME/SNI, bridge config/credentials/certs, encrypted-session seam, deferred offline cache).
- Keep security configuration GUI-only operator-origin: no MCP tool; app/public/MCP origins refused; read-only status (`astral_bridge_status`, public status) remains app/MCP-visible; bridge config/cache/key actions are operator-only.
- Document and enforce phase-1 exclusions: no offline cache storage/records; E2E encrypted-session boolean seam only; no private key material in status/logs/events.

## 3. Acceptance rows

- A configured generic target connects/transitions/fails/retries per state machine and exposes static address only when connected with a provisioned address; cache requests refuse `bridge-cache-unsupported`.
- Config validation accepts vault refs only and refuses inline certs/keys/lifecycle/cache fields; status shapes carry no schemaVersion/secret/key fields.
- Operator registry accepts valid operator-surface routes/panels, refuses non-operator/duplicate/over-limit/malformed registrations, and operator gate refuses app/public/MCP/guest/viewer/missing-cookie/bad-CSRF/stale-reauth calls with canonical reasons.
- Admin routes/panels are never reachable from public/app/MCP; audit records contain no cookie/CSRF/secret values; read-only status tools remain exposed without write/config tools.

## 4. Security and invariants

Bridge mTLS/tunnel and operator admin are privileged trust boundaries: fail closed on origin/host/cookie/CSRF/re-auth/role/scope; vault refs only; no secret/key leakage; no cache or key-lifecycle implementation beyond explicit phase-1 refusal/seams.

## 5. Consumer workaround / current Astral seam

Astral does not patch the foundation and keeps the standalone reference adapter/seam documented in `docs/defects.md` GAP-19 and `docs/HANDOFF.md` Round 2. This request asks the owning foundation to pin/implement the production contract; Astral will adopt it once published.

## 6. Compatibility and non-goals

- Preserve phase-1 fail-closed behavior and existing reference-adapter shapes where possible; new fields/shapes are additive/versioned or explicitly refusal-pinned.
- Do not implement later-phase deferred items ahead of their contracts (see FR-ASTRAL-20 for GAP-20).
- Do not edit sibling-tool source from Astral; this filing is the handoff artifact for the owning project.

## 7. Provident-Node disposition (2026-12-24)

- **Ruling:** D-39/D-40 (accepted 2026-12-23; see `../Provident-Node/strata/L1/reviews/astral-firmament-rulings.md` and `astral-gap-decisions.md`).
- **What updated:** `BridgePort`/`BridgeTarget`/`BridgeStatus`/`BridgeConfigRecord` live-or-fail/no phase-1 cache/vault refs; `AdminRoutePanelPort` operator-origin registry, `ToolExposureMetadata`, default MCP `modulePort`; cases `SC-IT-59/60/61`, `HR-IT-52/53`, `MCP-IT-46/49`, `MS-IT-61`, `SEC-IT-57`, `BSU-IT-62/63`, `FND-IT-44`, `OH-IT-71`.
- **Still open:** Provident-Node bridge subsystem/admin registry/tool exposure production implementation.
- **Status:** Contract pinned in the Provident-Node design corpus; production implementation pending. No part of this FR was rejected.
