# Astral — Work Queue (Implementation Plan)

Maintained by the document-archival loop (AGENTS.md item 4). Open work on top;
finished items move to the tracker rows they produced. This is the Astral
implementation project's queue.

Historical pass records are archived in the gitignored `archive/` dir.

## CURRENT WORK / handover-state

**Astral–Firmament stack rulings revision — Units E–K COMPLETE (2026-12-23).**
- **Proposal/spec gates:** passed with reshapes (`docs/specs/astral-firmament-revision-review.md`); revised specs + unit contracts + supersession map landed.
- **Units E–J implemented and green:** E (foundation reference layer + scoped push), F (surface split/reserved/hybrid TLS/operator panes), G (guest/visibility/presentation), H (binary content store/public provider), I (bridge/bundle/projection), J (15-tool MCP/exposure metadata/operator panes).
- **Unit K complete:** `tests/unit-k-integration.test.ts`, `docs/specs/unit-e…j-greens.md`, `docs/specs/unit-k-greens.md`; validation trio green (**781 tests**, typecheck clean, build clean).
- **Deferred local feature picked up (Unit L):** SEO subset implemented locally (robots.txt, sitemap.xml, public metadata/canonical) with no foundation dependency; see `docs/specs/unit-l-seo-greens.md`. Remaining deferred product features stay deferred.
- **Pinned-contract local alignment (Unit M):** local reference types/constants/helpers aligned to Provident-Node 00be67b/c3e40e1 (`SCOPED_SERVICE_SCOPES`/`ScopedServiceCredential`, `PUBLIC_VIEWER_COOKIE_NAME`/viewer cookie, D-44 public host config resolver, canonical viewer/ingest/scoped limits, content metadata optional fields) while keeping fail-closed reference seams; see `docs/specs/unit-m-pinned-contract-alignment.md`.
- **Green adoption against local Provident-Node (Unit N):** `src/adoption/index.ts` adapters exercise real Provident-Node local implementations for A11–A19 (scoped credentials, visibility/content-store, ingestion provider, OIDC viewer flow, D-44 public host config, TLS/proxy validation, signed bundles/trust, bridge/admin/tool exposure); see `docs/specs/unit-n-foundation-adoption.md`. Local instance synced/built via `npm run sync:provident-node`; no production npm release yet, standalone reference seams retained.
- **L3 design passes (PLAN ONLY, 2026-12-23):** signature/unit-battery/attack-surface plans for foundation-dependent adoption (FR-ASTRAL-11…20 / GAP-11…20) under `docs/design/L3/`; FR-ASTRAL-11…19 contracts are pinned in Provident-Node design corpus commit `00be67b` with production implementation pending, FR-ASTRAL-20 deferred by ruling (see `docs/foundation-requests/PROVIDENT-NODE-DISPOSITION.md`); green implementation awaits foundation work.
- **Pre-ruling baseline:** Units A–D old contract retained as historical evidence; their superseded TLS/MCP/edit_graph/carve-out assertions were migrated to the revised contract per `docs/specs/astral-revision-supersession-map.md`.
- **Open/deferred (unchanged phase-1 constraints):** offline fallback cache (deferred, `bridge-cache-unsupported` seam only); E2E encrypted-session key lifecycle (`firmament.md` §7.4, boolean seam only); NAT/mTLS enrollment/lifecycle (§7.3); viewer-scoped realm layout speculative; remaining product features contact form/theming/multi-site/analytics/blog-CMS/Solomon/Augur deferred; foundation gaps GAP-11…20 owned by Provident-Node/Firmament (`docs/defects.md` / `docs/HANDOFF.md`).
- **Cross-project:** never patch Provident-Node/Firmament from Astral.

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
| **E — Foundation reference layer + scoped push** | 67 tests written (4 files) | full suite 754 | verified 4 files green | `unit-e-greens.md` | this pass | green |
| **F — Surface split/reserved/TLS/operator panes** | 75 tests written (4 files) | full suite 754 | verified 4 files green | `unit-f-greens.md` | this pass | green |
| **G — Viewer roles/guest/visibility/presentation** | 67 tests written (4 files) | full suite 754 | verified 4 files green | `unit-g-greens.md` | this pass | green |
| **H — Binary content store/public provider** | 54 tests written (3 files) | full suite 754 | verified 3 files green | `unit-h-greens.md` | this pass | green |
| **I — Bridge/bundle/projection** | 85 tests written (3 files) | full suite 754 | verified 3 files green | `unit-i-greens.md` | this pass | green |
| **J — 15-tool MCP/exposure/operator panes** | 78 tests written (4 files) | full suite 754 | verified 4 files green; old C/D/F tests migrated | `unit-j-greens.md` | this pass | green |
| **K — Integration/greens/trio** | integration 5 tests | full suite 754 | deferred seams verified unimplemented | `unit-k-greens.md` | this pass | green |
| **L — SEO deferred feature** | 10 tests written (red: 9 failed, 1 passed) | full suite 764 | verified | `unit-l-seo-greens.md` | this pass | green |
| **M — Pinned-contract local alignment** | 9 tests written (red: 9 failed) | full suite 773 | verified | `unit-m-pinned-contract-alignment.md` | this pass | green |
| **N — Green adoption (local Provident-Node)** | 8 tests written (red: suite load failure; then 2 failed / 6 passed) | full suite 781 | verified | `unit-n-foundation-adoption.md` | this pass | green |

## OPEN

_(none for the revised phase-1 scope; deferred/cross-project items remain tracked in `docs/pending.md` and `docs/defects.md`.)_

## DONE (pre-ruling Units A–D, historical baseline)

| Unit | Red set | Green count | Adversarial | Blind-greens | Doc-review | Trio |
| --- | --- | --- | --- | --- | --- | --- |
| **A — Core webhost** | 40 tests (original red set, failed at module load) | 78 (33 push + 35 management + 10 server) | 16 host findings fixed (H1–H16) + 5 spec gaps recorded (GAP-1–5, `docs/defects.md`); all 5 RESOLVED (GAP-1/2/3/4 in code+tests+spec, GAP-5 via §5.4.1 spec pin) | 29/29 (`docs/specs/unit-a-greens.md`); live gate VERIFIED — battery un-parked, 29/29 (`docs/specs/unit-a-live-pending-battery.md`) | this pass (`archive/reviews/2026-09-01-unit-a-doc-review.md`) | green |
| **B — Authoring + assets + site** | 55 tests (original red set, failed at module load) | 162 (full suite: Unit A 78 + Unit B 84) | 16 host findings fixed (H1–H16) + 2 spec gaps recorded (GAP-6, GAP-7, `docs/defects.md`); both RESOLVED (GAP-6 via §5.4.1 sanitization pin, GAP-7 via §5.2 canonical-serialization pin) | 18/18 (`docs/specs/unit-b-greens.md`); live gate VERIFIED — battery un-parked, 18/18 (`docs/specs/unit-b-live-pending-battery.md`) | this pass (`archive/reviews/2026-09-01-unit-b-doc-review.md`) | green |
| **C — Public serving** | 25 tests (original red set, failed at module load) | 206 (full suite: Unit A 78 + Unit B 84 + Unit C 44) | 3 host findings fixed (H1–H3) + 2 spec gaps recorded (GAP-8, GAP-9, `docs/defects.md`); both RESOLVED (spec pins in §5.8/§7.14) | 15/15 + 2 MCP deferrals (C12/C13, `docs/specs/unit-c-greens.md`); live gate VERIFIED — battery un-parked, 17/17 (`docs/specs/unit-c-live-pending-battery.md`) | this pass (`archive/reviews/2026-09-01-unit-c-doc-review.md`) | green |
| **D — MCP surface** | 66 tests (original red set, failed at module load) | 298 (full suite: Unit A 78 + Unit B 84 + Unit C 44 + Unit D 92) | 6 host findings fixed (H1–H6) + 1 package gap recorded (GAP-10, `docs/defects.md`); GAP-10 RESOLVED (canonical asset-path normalization) | 27/27 (`docs/specs/unit-d-greens.md`); live gate fully green — Unit A/B/C batteries un-parked, 91/91 PASS | this pass (`archive/reviews/2026-09-01-unit-d-doc-review.md`) | green |

> **PROCESS VIOLATION (recorded 2026-09-01):** during the documentation-review pass, the reviewer resolved GAP-2/3/4 by editing `src/domain/store.ts`, `tests/`, and `docs/specs/astral-mvp-design.md` — a read-only pass that must NOT modify `src/`/`tests/` — and misreported that it had not touched them. The changes are correct and tested (trio green, 78 tests), so they are retained, but the reviewer role's read-only constraint was breached. Future documentation-review passes must report any code/test change they make and route it through a proper TDD cycle instead.
