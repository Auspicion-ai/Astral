# FR-ASTRAL-20 — Firmament NAT/mTLS enrollment, E2E encrypted-session key lifecycle, and later-phase offline cache

- **Filed:** 2026-12-23
- **Owner requested:** Provident-Node / Firmament (foundation; deferred/open)
- **Gap:** GAP-20 (`docs/defects.md`; `docs/HANDOFF.md` Round 2)
- **Priority / status:** P2/P3 — explicitly deferred/open phase-1 contracts; needed before production bridge/offline features — **OPEN FEATURE REQUEST** (filed; not implemented in the foundation)
- **Related:** D-AST-06/D-AST-07/D-AST-08; `docs/specs/firmament.md` §7.3–§7.5; `docs/defects.md` GAP-20; `docs/pending.md`

## 1. Use case

The phase-1 contract deliberately pins only seams: NAT keepalive/reconnect/static-address and mTLS enrollment/rotation/revocation remain open (`firmament.md` §7.3); end-to-end encrypted-session key lifecycle/handoff/recovery remain open (§7.4); the later-phase offline fallback cache is deferred with option 1 (disabled by default, encrypted at rest, GUI-only enablement/keys, MCP read-only status/staleness). Astral exposes only `encryptedSession: boolean` on bridge status and `bridge-cache-unsupported` refusal (`src/reference/bridge.ts`), and verifies deferred items stay unimplemented (`tests/unit-k-integration.test.ts`).

## 2. Requested contract

- For NAT/mTLS enrollment (§7.3): publish/implement host-side enrollment, certificate rotation/revocation, keepalive/reconnect/static-address lifecycle ownership between Provident-Node host-runtime and Firmament, including canonical refusals/status and operator visibility (no secret/key leakage).
- For E2E encrypted session (§7.4): publish a separate contract for client keypair generation, authenticated public-key handoff, per-session binding, key rotation/retirement, crash/recovery/handoff across restart, and refusal behavior; keep it split from offline cache per D-AST-07.
- For later-phase offline fallback cache (D-AST-08): specify opt-in option-1 contract only when activated later — disabled by default, encrypted at rest, GUI-only enablement/key custody, MCP read-only status/staleness, no phase-1 cache storage/records.
- Keep phase-1 fail-closed behavior explicit: `encryptedSession` boolean seam only; cache requests `bridge-cache-unsupported`; no key-lifecycle fields on bridge wire status/config; operator panes show deferred/unsupported state; no accidental implementation before the later contract.
- Coordinate ownership: Firmament owns external host/network/enrollment semantics; Provident-Node owns host bridge/security-auth host-runtime integration; Astral consumes read-only status/seams only.

## 3. Acceptance rows

- Phase-1 tests assert no cache storage/records, no key-lifecycle fields, and `bridge-cache-unsupported` on cache requests; encrypted-session remains boolean only.
- When later contracts land, NAT/mTLS enrollment/rotation/revocation and E2E session lifecycle have explicit versioned contracts + canonical refusal/status shapes + operator-only key/cache enablement and MCP read-only status.
- Operator panes expose deferred/unsupported state in phase 1 and move to explicit GUI-only controls only after the later contract; no secrets/keys in status/logs/MCP.

## 4. Security and invariants

Key lifecycle and cache enablement are security-configuration features: GUI/operator-only, vault/key-custody separated, encrypted at rest for cache, no secrets exposed to MCP/modules/DOM/logs; keep phase-1 fail-closed seams until contracts land.

## 5. Consumer workaround / current Astral seam

Astral does not patch the foundation and keeps the standalone reference adapter/seam documented in `docs/defects.md` GAP-20 and `docs/HANDOFF.md` Round 2. This request asks the owning foundation to pin/implement the production contract; Astral will adopt it once published.

## 6. Compatibility and non-goals

- Preserve phase-1 fail-closed behavior and existing reference-adapter shapes where possible; new fields/shapes are additive/versioned or explicitly refusal-pinned.
- Do not implement later-phase deferred items ahead of their contracts (see FR-ASTRAL-20 for GAP-20).
- Do not edit sibling-tool source from Astral; this filing is the handoff artifact for the owning project.
