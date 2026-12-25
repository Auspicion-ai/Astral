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
| **L3 design passes for foundation-dependent adoption (FR-ASTRAL-11…20)** | 2026-12-23 | FR-ASTRAL-11…19 contracts pinned in Provident-Node `00be67b` and implemented in local Node project (commits through `decd1f5`); Unit N adoption adapters implemented in `src/adoption/index.ts` and green against local instance (synced/built via `npm run sync:provident-node`). Production npm release pending; standalone reference seams remain. FR-ASTRAL-20 remains deferred by ruling. |
| **Hosted-unit visibility extension (`HostedUnitMetadata.visibility`)** | 2026-12-23 | Foundation gap GAP-12: contract pinned and implemented in local Provident-Node `content-store`/shared-contracts (`'public'\|'authenticated'`, default `'public'`); Astral Unit N adoption exercised locally; production npm release adoption pending. |
| **Scoped suite service credentials + ingestion route capability** | 2026-12-23 | Foundation gaps GAP-11/GAP-13: contracts D-41/D-42 implemented in local Provident-Node (`ScopedServiceCredential`, `ModuleIngestionProviderPort`, `POST /channel/ingest/<module>/<operation>` `pushGraph`); Astral Unit N adoption exercised locally; production npm release adoption pending. Astral reference seam + `/_astral/push` harness route remain. |
| **OAuth/OIDC connector/claim port + public host config naming** | 2026-12-23 | Foundation gaps GAP-14/GAP-15: contracts D-43/D-44 implemented in local Provident-Node (`OAuthOidcConnectorPort`/`PublicViewerSession`/`PublicViewerAuthState`, `PROVIDENT_PUBLIC_*`/`--public-*`/`publicHost` etc.); Astral Unit N adoption exercised locally; production npm release adoption pending. Astral fail-closed seams/options remain. |
| **Real host-runtime TLS/content-store/bridge/admin authority implementations** | 2026-12-23 | Foundation gaps GAP-16…GAP-19: contracts implemented in local Provident-Node (D-34/D-37/D-38/D-39/D-40, including `content-store` #19 and host-runtime TLS/OIDC/bridge/admin implementations); Astral Unit N adoption exercised locally; production npm release adoption pending. Standalone reference adapters remain; no sibling edits. |
| **Firmament NAT keepalive/reconnect/static-address + mTLS enrollment/rotation/revocation** | 2026-12-23 | Deferred/open by D-AST-07/D-AST-08 (not rejected); phase-1 seams pinned (`encryptedSession:boolean`, `bridge-cache-unsupported`); later contract open in `docs/specs/firmament.md` §7.3; owned mostly by Firmament/Provident-Node, Astral exposes status/read-only. |
| **End-to-end encrypted-session key lifecycle/handoff/recovery** | 2026-12-23 | Deferred/open by accepted ruling D-AST-07 (not rejected); phase 1 keeps boolean seam only; later contract in `docs/specs/firmament.md` §7.4. |
| **Offline fallback cache (later phase)** | 2026-12-23 | DEFERRED phase 1 (D-AST-08); later option 1 disabled by default, encrypted, GUI-only enablement/keys, MCP read-only status/staleness. Phase 1 only `bridge-cache-unsupported`. |
| **Viewer-scoped realm layout** | 2026-12-23 | SPECULATIVE foundation-contract feature (D-AST-04); not current scope. |
| **MCP surface per tool** | 2026-12-23 | Revised provisional 15-tool surface implemented/finalized in Unit J (AR-02/D-AST-10); remains provisional at architecture level per MCP-SURFACE-DEFERRED. |

## RESOLVED

| Item | Date | Resolution |
| --- | --- | --- |
| **SEO (deferred product feature)** | 2026-12-23 | **IMPLEMENTED (Unit L):** local additive robots.txt/sitemap.xml/public meta description+canonical; no foundation dependency; see `docs/specs/astral-mvp-design.md` §8.2 and `docs/specs/unit-l-seo-greens.md`. |
| **Astral–Firmament rulings reconciliation (Units E–K)** | 2026-12-23 | **IMPLEMENTED 2026-12-23:** Units E–J implemented, Unit K verification; 754 tests / typecheck / build green; old contract tests migrated; foundation gaps GAP-11…20 remain cross-project handoff items. |
| **MCP surface (D4)** — the exact MCP tool set per tool is not locked. The provisional 15-tool table in `docs/specs/astral-mvp-design.md` §5.9 governs until the revised Unit J finalizes it (decision MCP-SURFACE-DEFERRED, revised per D-AST-10). | 2026-08-31; revised 2026-12-23 | **SUPERSEDED/REOPENED (2026-12-23):** the old Unit D 13-tool surface + distinct "not available via MCP" behavior was superseded by D-AST-10/AR-02; the revised provisional 15-tool surface with exposure metadata + non-enumerating `tool-unknown` is implemented in Unit J (2026-12-23) and verified by `docs/specs/unit-j-greens.md`. |
| **Push-to-DELETED semantics** — a push targeting a DELETED unit id is pinned as rejected (not resurrected). | 2026-08-31 | Finalized in Unit A: `DeletedUnitPushError` (§7.11) rejects the push; the DELETED unit is not resurrected. Tested in `tests/unit-a-push.test.ts`. |
| **Push authorization mechanism** — a push must be authenticated as coming from a known suite tool. | 2026-08-31 | **AMENDED 2026-12-23 (D-AST-09):** scoped suite service credentials (`toolId`, scopes incl. `astral:push`, expiry; transport Bearer/MCP/bridge mTLS) replace flat body `authToken` in the revised contract (Unit E; guest/viewer sessions are Unit G); legacy `authorizedTokens` compatibility remains for harness tests. See GAP-11/GAP-13. |

## UPSTREAM (imported constraints)

| Constraint | Source | What this repo does |
| --- | --- | --- |
| NEVER edit the top-level architecture repo or a sibling tool's source | `../Suite-Design/AGENTS.md` (historically `../Auspicion Suite/AGENTS.md`) | All gaps recorded in `docs/defects.md` → `docs/HANDOFF.md` |
| Astral is a Provident modular app on Provident-Node (amends earlier Provident-Electron base-template reference for this stack) | Suite-Design D-AST-01, Provident-Node `strata/L1/astral-firmament-extensions.md` | Astral consumes approved Provident-Node foundation extensions; see handoff package |
| Astral is planned to use the Provident-Electron base template (historic baseline) | `../Suite-Design/docs/architecture-overview.md` §4.1 (historically `../Auspicion Suite/...`) | Earlier minimal build scaffolds on the Provident-Electron structure; amended by D-AST-01 for the Provident-Node stack |
| Astral is built on the Provident graph model (Layer 1) | `../Suite-Design/docs/architecture-overview.md` §5.1–5.2 (historically `../Auspicion Suite/...`) | Hosted units are Provident graphs rendered by Provident-SSR |

## DEFERRED

_(none yet.)_
