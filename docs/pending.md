# Astral — Pending / Open Questions

Maintained by the document-archival loop (AGENTS.md item 4). Three kinds of
rows: (a) UPSTREAM — constraints owned by the top-level architecture repo or a
sibling tool that this repo must respect; (b) DEFERRED — lower-value gaps parked
until a use case surfaces; (c) SPECULATIVE / IN GATE — in-flight proposals with
their recorded constraints.

Retired PARKED and SPECULATIVE rows are archived in the gitignored `archive/`
dir.

## OPEN / SPECULATIVE

_(none — the MCP surface (D4) was the only OPEN item and is now RESOLVED.)_

## RESOLVED

| Item | Date | Resolution |
| --- | --- | --- |
| **MCP surface (D4)** — the exact MCP tool set per tool is not locked. The provisional set in `docs/specs/astral-mvp-design.md` §5.9 governs until Unit D finalizes it (decision MCP-SURFACE-DEFERRED). | 2026-08-31 | **RESOLVED (2026-09-01, Unit D).** The MCP surface is finalized and exposed at `POST /_astral/mcp` (auth-gated): the 13 provisional tools + the 3 GUI-only security-config carve-outs (§7.8, D4-CARVEOUT-SCOPE). Decision MCP-SURFACE-DEFERRED is resolved. Verified by `docs/specs/unit-d-greens.md` (27/27) and the un-parked Unit A/B/C live batteries (91/91 total). |
| **Push-to-DELETED semantics** — a push targeting a DELETED unit id is pinned as rejected (not resurrected). | 2026-08-31 | Finalized in Unit A: `DeletedUnitPushError` (§7.11) rejects the push; the DELETED unit is not resurrected. Tested in `tests/unit-a-push.test.ts`. |
| **Push authorization mechanism** — a push must be authenticated as coming from a known suite tool. | 2026-08-31 | Finalized in Unit A: the store accepts a configured `authorizedTokens` set; a push must carry a matching `authToken` (§7.2). The `/_astral/*` HTTP surface additionally requires a Bearer token. Tested in `tests/unit-a-push.test.ts` + `tests/unit-a-server.test.ts`. |

## UPSTREAM (imported constraints)

| Constraint | Source | What this repo does |
| --- | --- | --- |
| NEVER edit the top-level architecture repo or a sibling tool's source | `../Auspicion Suite/AGENTS.md` | All gaps recorded in `docs/defects.md` → `docs/HANDOFF.md` |
| Astral is planned to use the Provident-Electron base template | `../Auspicion Suite/docs/architecture-overview.md` §4.1 | The minimal build scaffolds on the Provident-Electron structure |
| Astral is built on the Provident graph model (Layer 1) | `../Auspicion Suite/docs/architecture-overview.md` §5.1–5.2 | Hosted units are Provident graphs rendered by Provident-SSR |

## DEFERRED

_(none yet.)_
