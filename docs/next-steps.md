# Astral — Work Queue (Implementation Plan)

Maintained by the document-archival loop (AGENTS.md item 4). Open work on top;
finished items move to the tracker rows they produced. This is the Astral
implementation project's queue.

Historical pass records are archived in the gitignored `archive/` dir.

## CURRENT WORK / handover-state

**Project setup (2026-09-01):** the Astral implementation project is scaffolded
in this folder. The behavior contract (`docs/specs/astral.md`) and the
feature-minimal design (`docs/specs/astral-mvp-design.md`) are copied from the
top-level architecture repo (`../Auspicion Suite/`). The implementation plan
below defines the units. No source code exists yet.

**A fresh supervisor should pick up:** run the TDD gate for **Unit A** (the
core webhost) — delegate role_test_writer to write the red tests from
`docs/specs/astral-mvp-design.md` §5.1–§5.4, then role_implementer to make them
green, then the adversarial → blind-greens → doc-review → trio gates.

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

| Unit | Status | Notes |
| --- | --- | --- |
| **A — Core webhost** | pending | Start here. TDD gate: role_test_writer (red) → role_implementer (green) → adversarial → blind-greens → doc-review → trio. |
| **B — Authoring + assets + site** | pending | Depends on Unit A (the hosted-unit model + push ingestion). |
| **C — Public serving** | pending | Depends on Unit A (serving). |
| **D — MCP surface** | pending | Depends on Units A–C. Finalizes the provisional MCP surface. |

## DONE

_(no units complete yet — project scaffolded 2026-09-01.)_
