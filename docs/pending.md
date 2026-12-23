# Astral — Pending / Open Questions

Maintained by the document-archival loop (AGENTS.md item 4). Three kinds of
rows: (a) UPSTREAM — constraints owned by the top-level architecture repo or a
sibling tool that this repo must respect; (b) DEFERRED — lower-value gaps parked
until a use case surfaces; (c) SPECULATIVE / IN GATE — in-flight proposals with
their recorded constraints.

Retired PARKED and SPECULATIVE rows are archived in the gitignored `archive/`
dir.

## OPEN / SPECULATIVE

| Item | Date | Constraint / revisit condition |
| --- | --- | --- |
| **Astral–Firmament rulings reconciliation** — revised contract (`docs/specs/astral.md`, `astral-mvp-design.md`) per D-AST-01…10 vs pre-ruling Units A–D; viewer roles/guest sessions + required OIDC/OAuth; server-rendered public presentation without four-zone chrome; hybrid TLS; push precedence/scoped auth; signed-bundle sideload; bridge/generic targets; MCP/tool-metadata/operator panes. | 2026-12-23 | Proposal-review gate completed (`docs/specs/astral-firmament-revision-review.md`); pending implementation of Units E–J per `docs/specs/astral-revision-unit-contracts.md`; do not implement before spec gate/change-analysis. |
| **Hosted-unit visibility extension (`HostedUnitMetadata.visibility`)** | 2026-12-23 | Foundation gap GAP-12; Astral-local `visibility: 'public'\|'authenticated'` reference field until shared-contracts adds it. |
| **Scoped suite service credentials + ingestion route capability** | 2026-12-23 | Foundation gaps GAP-11/GAP-13; Astral reference transport-auth seam + `/_astral/push` harness route; production host seam pending. |
| **OAuth/OIDC connector/claim port + public host config naming** | 2026-12-23 | Foundation gaps GAP-14/GAP-15; Astral fail-closed seams/options. |
| **Real host-runtime TLS/content-store/bridge/admin authority implementations** | 2026-12-23 | Foundation gaps GAP-16…GAP-19; Astral local reference adapters only; no sibling edits. |
| **Firmament NAT keepalive/reconnect/static-address + mTLS enrollment/rotation/revocation** | 2026-12-23 | Open in `docs/specs/firmament.md` §7.3; owned mostly by Firmament/Provident-Node, Astral exposes status/read-only. |
| **End-to-end encrypted-session key lifecycle/handoff/recovery** | 2026-12-23 | Open in `docs/specs/firmament.md` §7.4; separate contract (D-AST-07); phase 1 keeps boolean seam only. |
| **Offline fallback cache (later phase)** | 2026-12-23 | DEFERRED phase 1 (D-AST-08); later option 1 disabled by default, encrypted, GUI-only enablement/keys, MCP read-only status/staleness. Phase 1 only `bridge-cache-unsupported`. |
| **Viewer-scoped realm layout** | 2026-12-23 | SPECULATIVE foundation-contract feature (D-AST-04); not current scope. |
| **MCP surface per tool** | 2026-12-23 | Remains PROVISIONAL (unified 15-tool table per D-AST-10/revised §5.9) until Astral Unit J implementation finalizes it. |

## RESOLVED

| Item | Date | Resolution |
| --- | --- | --- |
| **MCP surface (D4)** — the exact MCP tool set per tool is not locked. The provisional 15-tool table in `docs/specs/astral-mvp-design.md` §5.9 governs until the revised Unit J finalizes it (decision MCP-SURFACE-DEFERRED, revised per D-AST-10). | 2026-08-31; revised 2026-12-23 | **SUPERSEDED/REOPENED (2026-12-23):** the old Unit D 13-tool surface + distinct "not available via MCP" behavior was superseded by D-AST-10/AR-02; revised provisional 15-tool surface with exposure metadata + non-enumerating `tool-unknown` is implemented in Unit J. |
| **Push-to-DELETED semantics** — a push targeting a DELETED unit id is pinned as rejected (not resurrected). | 2026-08-31 | Finalized in Unit A: `DeletedUnitPushError` (§7.11) rejects the push; the DELETED unit is not resurrected. Tested in `tests/unit-a-push.test.ts`. |
| **Push authorization mechanism** — a push must be authenticated as coming from a known suite tool. | 2026-08-31 | **AMENDED 2026-12-23 (D-AST-09):** scoped suite service credentials (`toolId`, scopes incl. `astral:push`, expiry; transport Bearer/MCP/bridge mTLS) replace flat body `authToken` in the revised contract (Unit G/E); legacy `authorizedTokens` compatibility remains for harness tests. See GAP-11/GAP-13. |

## UPSTREAM (imported constraints)

| Constraint | Source | What this repo does |
| --- | --- | --- |
| NEVER edit the top-level architecture repo or a sibling tool's source | `../Suite-Design/AGENTS.md` (historically `../Auspicion Suite/AGENTS.md`) | All gaps recorded in `docs/defects.md` → `docs/HANDOFF.md` |
| Astral is a Provident modular app on Provident-Node (amends earlier Provident-Electron base-template reference for this stack) | Suite-Design D-AST-01, Provident-Node `strata/L1/astral-firmament-extensions.md` | Astral consumes approved Provident-Node foundation extensions; see handoff package |
| Astral is planned to use the Provident-Electron base template (historic baseline) | `../Suite-Design/docs/architecture-overview.md` §4.1 (historically `../Auspicion Suite/...`) | Earlier minimal build scaffolds on the Provident-Electron structure; amended by D-AST-01 for the Provident-Node stack |
| Astral is built on the Provident graph model (Layer 1) | `../Suite-Design/docs/architecture-overview.md` §5.1–5.2 (historically `../Auspicion Suite/...`) | Hosted units are Provident graphs rendered by Provident-SSR |

## DEFERRED

_(none yet.)_
