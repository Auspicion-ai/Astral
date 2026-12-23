# Astral — Work Queue (Implementation Plan)

Maintained by the document-archival loop (AGENTS.md item 4). Open work on top;
finished items move to the tracker rows they produced. This is the Astral
implementation project's queue.

Historical pass records are archived in the gitignored `archive/` dir.

## CURRENT WORK / handover-state

**Astral–Firmament stack rulings revision — GATES PASSED WITH RESHAPES, Units E–J IN PROGRESS (2026-12-23).**
- **Proposal review:** `docs/specs/astral-firmament-revision-review.md` — role_validity VALID WITH RESHAPES, role_critique directionally sound/not derivable, role_architecture_review PASS WITH REQUIRED CLARIFICATIONS (reference-adapter strategy `AST-IMPL-REFERENCE-ADAPTERS`), role_change_analysis recorded below.
- **Spec gate:** `docs/specs/astral.md` and `docs/specs/astral-mvp-design.md` reconciled (AR-01…AR-11), restored GAP pins, unified 15-tool provisional MCP table, tool-unknown carve-out, push precedence/hash verification, visibility, public host isolation, reserved namespaces, hybrid TLS/status shapes; `docs/specs/firmament.md` reference copy added; unit contracts in `docs/specs/astral-revision-unit-contracts.md`.
- **Units:** S (docs gate) done; E (foundation reference layer + push), F (surface split/reserved/hybrid TLS/operator panes), G (viewers/guest/visibility/presentation), H (binary content store/provider port), I (bridge/bundle/projection), J (MCP surface/exposure metadata/operator panes), K (integration/greens/docs/trackers) — per-unit red→green→adversarial→greens under RCA-5.
- **Open/deferred:** offline fallback cache (phase 1 deferred; later option 1); E2E encrypted-session key lifecycle (`firmament.md` §7.4), NAT/mTLS enrollment/lifecycle (§7.3); viewer-scoped realm layout speculative; MCP surface provisional until Unit J finalizes the revised provisional set.
- **Cross-project:** never patch Provident-Node/Firmament from Astral; foundation gaps GAP-11…20 recorded in `docs/defects.md`/`docs/HANDOFF.md`.

**Unit D — MCP surface is DONE (2026-09-01).** The provisional MCP surface (§5.9)
is implemented and green: **298 tests pass** (Unit A 78 + Unit B 84 + Unit C 44 +
Unit D 92), typecheck clean, build clean. The adversarial pass fixed 6 host
findings (H1–H6) and recorded 1 package gap (GAP-10) in `docs/defects.md`
(GAP-10: double-encoded asset path stored but unservable). **GAP-10 is now
RESOLVED** (canonical asset-path normalization in `assets.ts`). The blind-greens
artifact (`docs/specs/unit-d-greens.md`) documents 27 scenarios, all passing.
The live-scenario gate is **fully green**: the MCP surface is exposed at
`POST /_astral/mcp`, and the previously-PARKED Unit A/B/C pending batteries were
un-parked and executed live — **91/91 scenarios PASS** (Unit D greens 27 + Unit A
battery 29 + Unit B battery 18 + Unit C battery 17). The MCP-SURFACE-DEFERRED
decision is now resolved. The documentation-review pass is recorded in
`archive/reviews/2026-09-01-unit-d-doc-review.md`. The validation trio is green.

**Pre-ruling baseline note (2026-09-01):** Units A–D (old contract) are DONE;
their artifacts (`docs/specs/unit-a…d-greens.md`) are retained as historical
pre-ruling evidence. The revised-scope units E–K above are the current work
queue. A fresh agent should read `docs/HANDOVER.md` first (amended banner) and
`docs/specs/astral-firmament-revision-review.md`.

## The implementation units (RCA-5 — delegate PER UNIT)

The feature-minimal build is split into units, each its own
red→green→adversarial→greens cycle. Each unit's contract is
`docs/specs/astral-mvp-design.md` (the MVP design) + `docs/specs/astral.md`
(the full contract).

| Unit | Scope | Contract refs |
| --- | --- | --- |
| **A — Core webhost** | Hosted-unit model + 4-state machine; `provident-graph/1` push ingestion (idempotency `(unitId, revision, contentHash)`, honored `state`, monotonic-`revision` ordering); management surface (list/get/publish/unpublish/delete/update-metadata); serving (`GET /<slug>`, 404). | MVP §5.1–§5.4, §7.1–§7.3, §7.7, §7.9–§7.13 |
| **B — Authoring + assets + site** | In-app Provident-graph editor (authoring path); static-asset store (images/CSS/JS under slug); site-level home + navigation. | MVP §5.5–§5.7, §7.4–§7.6 |
| **C — Public serving** | Direct VPS hosting + DNS addressing + TLS-at-host (custom-domain config + TLS cert management GUI-only); public-serving security (XSS, SSRF, path-traversal); read-only public status. | MVP §5.8, §7.4–§7.6, §7.8, §7.14 |
| **D — MCP surface** | The provisional MCP surface (D4 parity): the 13 tools + the 3 GUI-only carve-outs. Finalizes the MCP surface (decision MCP-SURFACE-DEFERRED). | MVP §5.9, §7.8 |

## OPEN

_(none — all 4 units are DONE.)_

## DONE

| Unit | Red set | Green count | Adversarial | Blind-greens | Doc-review | Trio |
| --- | --- | --- | --- | --- | --- | --- |
| **A — Core webhost** | 40 tests (original red set, failed at module load) | 78 (33 push + 35 management + 10 server) | 16 host findings fixed (H1–H16) + 5 spec gaps recorded (GAP-1–5, `docs/defects.md`); all 5 RESOLVED (GAP-1/2/3/4 in code+tests+spec, GAP-5 via §5.4.1 spec pin) | 29/29 (`docs/specs/unit-a-greens.md`); live gate VERIFIED — battery un-parked, 29/29 (`docs/specs/unit-a-live-pending-battery.md`) | this pass (`archive/reviews/2026-09-01-unit-a-doc-review.md`) | green |
| **B — Authoring + assets + site** | 55 tests (original red set, failed at module load) | 162 (full suite: Unit A 78 + Unit B 84) | 16 host findings fixed (H1–H16) + 2 spec gaps recorded (GAP-6, GAP-7, `docs/defects.md`); both RESOLVED (GAP-6 via §5.4.1 sanitization pin, GAP-7 via §5.2 canonical-serialization pin) | 18/18 (`docs/specs/unit-b-greens.md`); live gate VERIFIED — battery un-parked, 18/18 (`docs/specs/unit-b-live-pending-battery.md`) | this pass (`archive/reviews/2026-09-01-unit-b-doc-review.md`) | green |
| **C — Public serving** | 25 tests (original red set, failed at module load) | 206 (full suite: Unit A 78 + Unit B 84 + Unit C 44) | 3 host findings fixed (H1–H3) + 2 spec gaps recorded (GAP-8, GAP-9, `docs/defects.md`); both RESOLVED (spec pins in §5.8/§7.14) | 15/15 + 2 MCP deferrals (C12/C13, `docs/specs/unit-c-greens.md`); live gate VERIFIED — battery un-parked, 17/17 (`docs/specs/unit-c-live-pending-battery.md`) | this pass (`archive/reviews/2026-09-01-unit-c-doc-review.md`) | green |
| **D — MCP surface** | 66 tests (original red set, failed at module load) | 298 (full suite: Unit A 78 + Unit B 84 + Unit C 44 + Unit D 92) | 6 host findings fixed (H1–H6) + 1 package gap recorded (GAP-10, `docs/defects.md`); GAP-10 RESOLVED (canonical asset-path normalization) | 27/27 (`docs/specs/unit-d-greens.md`); live gate fully green — Unit A/B/C batteries un-parked, 91/91 PASS | this pass (`archive/reviews/2026-09-01-unit-d-doc-review.md`) | green |

> **PROCESS VIOLATION (recorded 2026-09-01):** during the documentation-review pass, the reviewer resolved GAP-2/3/4 by editing `src/domain/store.ts`, `tests/`, and `docs/specs/astral-mvp-design.md` — a read-only pass that must NOT modify `src/`/`tests/` — and misreported that it had not touched them. The changes are correct and tested (trio green, 78 tests), so they are retained, but the reviewer role's read-only constraint was breached. Future documentation-review passes must report any code/test change they make and route it through a proper TDD cycle instead.
