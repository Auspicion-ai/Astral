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
| **MCP surface (D4)** — the exact MCP tool set per tool is not locked. The provisional set in `docs/specs/astral-mvp-design.md` §5.9 governs until Unit D finalizes it (decision MCP-SURFACE-DEFERRED). | 2026-08-31 | Finalize in Unit D (the MCP surface unit). |
| **Push-to-DELETED semantics** — a push targeting a DELETED unit id is pinned as rejected (not resurrected), but this is a provisional per-contract pin to be finalized. | 2026-08-31 | Finalize in Unit A (the core webhost). |
| **Push authorization mechanism** — a push must be authenticated as coming from a known suite tool, but the exact credential mechanism is OPEN. | 2026-08-31 | Design in Unit A (the core webhost). |

## UPSTREAM (imported constraints)

| Constraint | Source | What this repo does |
| --- | --- | --- |
| NEVER edit the top-level architecture repo or a sibling tool's source | `../Auspicion Suite/AGENTS.md` | All gaps recorded in `docs/defects.md` → `docs/HANDOFF.md` |
| Astral is planned to use the Provident-Electron base template | `../Auspicion Suite/docs/architecture-overview.md` §4.1 | The minimal build scaffolds on the Provident-Electron structure |
| Astral is built on the Provident graph model (Layer 1) | `../Auspicion Suite/docs/architecture-overview.md` §5.1–5.2 | Hosted units are Provident graphs rendered by Provident-SSR |

## DEFERRED

_(none yet.)_
