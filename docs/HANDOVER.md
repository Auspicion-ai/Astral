# Astral — Project Handover / Update

> **AMENDED 2026-12-23 — read this first:** the Astral–Firmament stack rulings
> `D-AST-01…10` and the approved Provident-Node foundation extensions revised
> `docs/specs/astral.md` and `docs/specs/astral-mvp-design.md`. The implementation
> recorded below (Units A–D) reflects the earlier feature-minimal contract and
> is now **behind the revised contract**; its actual baseline is **315 tests**
> (the older "298" count is stale). The proposal-review/spec gates for the
> revised scope have **passed with reshapes** (see
> `docs/specs/astral-firmament-revision-review.md` and
> `docs/specs/astral-revision-unit-contracts.md`), and Units E–K have been
> implemented/verified per-unit under the Astral gates (754 tests green). See
> `docs/handoff/2026-12-23-astral-firmament/README.md` for the handoff, copied
> reference contracts/census, and foundation gaps GAP-11…20 in
> `docs/defects.md`/`docs/HANDOFF.md`.

**Date:** 2026-09-01 (amended 2026-12-23)
**For:** a fresh project agent opening this repo (the Astral implementation project).

This document records the current state of the Astral project, the changes made
in the most recent pass, and what a fresh agent should pick up next. Read this
first, then `docs/next-steps.md` (the work queue) and `docs/specs/astral-mvp-design.md`
(the feature-minimal design).

---

## 1. Project state summary

Astral is the Auspicion Suite webhost — a locally-runnable webhost for business
online presence. This repo holds its source, tests, and implementation. The
behavior contract is `docs/specs/astral.md`; the feature-minimal design is
`docs/specs/astral-mvp-design.md`.

**Unit A (core webhost) is IMPLEMENTED and GREEN.** The hosted-unit model +
4-state machine, `provident-graph/1` push ingestion, management surface, and
serving are implemented in `src/domain/store.ts` + `src/domain/types.ts`, with
an HTTP server in `src/server/index.ts`.

- **Tests:** 78 pass (3 files: `unit-a-push`, `unit-a-management`, `unit-a-server`).
- **Trio:** `npm test` green, `npm run typecheck` clean, `npm run build` clean.
- **Gate artifacts:** `docs/specs/unit-a-greens.md` (blind-greens) and
  `docs/specs/unit-a-live-pending-battery.md` (live-scenario battery — un-parked
  and VERIFIED, 29/29, once Unit D exposed the MCP surface).

**Unit B (authoring + assets + site) is IMPLEMENTED and GREEN.** The in-app
Provident-graph editor (§5.5), static-asset store (§5.6), and site-level home +
navigation (§5.7) are implemented in `src/domain/editor.ts`,
`src/domain/assets.ts`, `src/domain/site.ts`, with the public-serving security
(XSS `src/domain/render.ts`, SSRF `src/domain/ssrf.ts`) and the HTTP surface
extensions (asset + home routes) in `src/server/index.ts`.

- **Tests:** 84 pass (6 files: `unit-b-assets`, `unit-b-site`, `unit-b-editor`,
  `unit-b-security`, `unit-b-server`, `unit-b-adversarial`). Full suite: **162**
  (Unit A 78 + Unit B 84).
- **Trio:** `npm test` green, `npm run typecheck` clean, `npm run build` clean.
- **Gate artifacts:** `docs/specs/unit-b-greens.md` (blind-greens, 18/18) and
  `docs/specs/unit-b-live-pending-battery.md` (live-scenario battery — un-parked
  and VERIFIED, 18/18, once Unit D exposed the MCP surface).

**Unit C (public serving) is IMPLEMENTED and GREEN.** Direct VPS hosting + DNS
addressing + TLS-at-host (§5.8), public-serving security (XSS/SSRF/path-
traversal, §7.4–§7.6), and read-only public status (§7.14) are implemented in
`src/domain/public.ts` (`PublicStore`, `getPublicStatus`, `setCustomDomain`,
`configureTls`), with the public-status + GUI-only config routes
(`GET /_astral/public-status`, `POST /_astral/domain`, `POST /_astral/tls`) in
`src/server/index.ts`.

- **Tests:** 44 pass (3 files: `unit-c-public`, `unit-c-server`,
  `unit-c-adversarial`). Full suite: **206** (Unit A 78 + Unit B 84 + Unit C 44).
- **Trio:** `npm test` green, `npm run typecheck` clean, `npm run build` clean.
- **Gate artifacts:** `docs/specs/unit-c-greens.md` (blind-greens, 15/15 + 2 MCP
  deferrals) and `docs/specs/unit-c-live-pending-battery.md` (live-scenario
  battery — un-parked and VERIFIED, 17/17, once Unit D exposed the MCP surface).

**Unit D (MCP surface) is IMPLEMENTED and GREEN.** The provisional MCP surface
(§5.9) — the 13 tools + the 3 GUI-only security-config carve-outs (§7.8) — is
implemented in `src/mcp/server.ts` (`AstralMcpServer`), exposed over HTTP at
`POST /_astral/mcp` (auth-gated) in `src/server/index.ts`, and wraps the Unit
A/B/C domain stores. This finalizes decision MCP-SURFACE-DEFERRED.

- **Tests:** 92 pass (3 files: `unit-d-mcp`, `unit-d-server`,
  `unit-d-adversarial`). Full suite: **298** (Unit A 78 + Unit B 84 + Unit C 44 +
  Unit D 92).
- **Trio:** `npm test` green, `npm run typecheck` clean, `npm run build` clean.
- **Gate artifacts:** `docs/specs/unit-d-greens.md` (blind-greens, 27/27) and the
  un-parked Unit A/B/C live-scenario batteries (all VERIFIED against the MCP
  surface).

## 2. Changes made in this pass (2026-09-01)

The defects list (`docs/defects.md`) was reviewed and 4 GAPs were resolved via
user decisions. All are **spec clarifications + small implementation/test
additions** — no architectural change.

| GAP | Resolution | What changed |
| --- | --- | --- |
| **GAP-1** — idempotency-key contradiction (§5.2 vs GRAPH-PUSH-FORMAT) | contentHash discriminator + revision advances | Spec-only: §5.2 prose rewritten. The discriminator is `(unitId, contentHash)`; a same-contentHash push is a no-op but the stored `revision` advances if higher; the strict-retry key is `(unitId, revision, contentHash)`. |
| **GAP-2** — pusher-supplied slug/title ignored on update | **Take effect on update** | `store.ts` update path now applies `req.slug`/`req.title` (subject to slug-uniqueness §5.3); §5.2 push-transition table updated; 2 tests added. |
| **GAP-3** — slug containing `/` ambiguous with asset-path route | Reject `/` in slugs | `assertValidSlug` now rejects `/` (reserved as the slug/asset separator for §5.6); §5.4 "Slug grammar" pinned; 1 test added. |
| **GAP-4** — `list()` tie-break for equal revisions unspecified | Revision asc, tie-break by unit id | `list()` sort updated to `revision asc \|\| unitId asc`; §5.3 List-units pinned; 1 test added. |

**Spec files updated:** `docs/specs/astral-mvp-design.md` §5.2 (idempotency +
push transitions), §5.3 (List-units ordering), §5.4 (Slug grammar).
**Source updated:** `src/domain/store.ts` (update path, `assertValidSlug`,
`list()`).
**Tests added:** `tests/unit-a-push.test.ts` (GAP-2 ×2, GAP-3), `tests/unit-a-management.test.ts` (GAP-4).

### Unit B pass (2026-09-01)

Unit B (authoring + assets + site) was implemented and green: **84 tests** (16
assets + 7 site + 7 editor + 13 security + 12 server + 29 adversarial), full
suite **162**. The adversarial pass fixed **16 host findings (H1–H16)** and
recorded **2 spec gaps (GAP-6, GAP-7)** in `docs/defects.md`:

| GAP | Symptom | Status |
| --- | --- | --- |
| **GAP-6** — §5.4.1 vs §7.4 serve-raw-JSON vs serve-sanitized contradiction | The spec does not state whether the JSON serving path returns raw graph or sanitized content. | **RESOLVED (doc-review pass).** §5.4.1 now pins the serving path as the sanitization point (sanitized + SSRF-scanned before serve; assets served with nosniff + content-type allowlist), matching the implementation (H1 fix). |
| **GAP-7** — §5.2 "canonical serialized graph" undefined | The content-hash contract never defines the canonical serialization, so semantically-identical graphs hash differently across tools. | **RESOLVED (2026-09-01).** §5.2 now pins the canonical serialization as key-sorted (lexicographic, recursive) compact JSON, making contentHash tool-independent. Matches the implementation (H5 fix in `editor.ts`). |

**Source added:** `src/domain/editor.ts` (§5.5), `src/domain/assets.ts` (§5.6),
`src/domain/site.ts` (§5.7), `src/domain/render.ts` (§7.4 XSS),
`src/domain/ssrf.ts` (§7.5 SSRF); `src/server/index.ts` extended with the asset
+ home routes.
**Tests added:** `tests/unit-b-assets.test.ts`, `tests/unit-b-site.test.ts`,
`tests/unit-b-editor.test.ts`, `tests/unit-b-security.test.ts`,
`tests/unit-b-server.test.ts`, `tests/unit-b-adversarial.test.ts` (H1–H16
regression tests).
**Spec updated (doc-review pass):** `docs/specs/astral-mvp-design.md` §5.4.1 now
enumerates the asset routes (`POST`/`GET /_astral/units/<unitId>/assets`) and
the home route (`GET /`), plus the asset/SSRF error mapping — closing the
route-spelling gap the blind-greens artifact flagged.

### Unit C pass (2026-09-01)

Unit C (public serving) was implemented and green: **44 tests** (15 public + 10
server + 19 adversarial), full suite **206**. The adversarial pass fixed **3
host findings (H1–H3)** and recorded **2 spec gaps (GAP-8, GAP-9)** in
`docs/defects.md`:

| GAP | Symptom | Status |
| --- | --- | --- |
| **GAP-8** — §5.8 custom-domain grammar unpinned | The spec says custom domains "map via DNS (A/CNAME)" but never defines a valid domain grammar; the implementation enforces an ad hoc grammar (H2 fix) with no spec authority. | **RESOLVED (2026-09-01).** §5.8 "Domain grammar" pin added; matches the implementation. |
| **GAP-9** — §7.14 undeterminable `certExpiresAt` behavior unpinned | The spec lists the unavailable conditions but is silent on a present-but-unparseable/malformed expiry; the implementation (H1 fix) treats it as unavailable. | **RESOLVED (2026-09-01).** §7.14 "(GAP-9 resolved)" pin added; matches the implementation. |

**Source added:** `src/domain/public.ts` (§5.8 `PublicStore` + `getPublicStatus`
state machine, §5.9 MCP/GUI-only tool lists, §7.14 unavailable fail-state);
`src/server/index.ts` extended with the public-status + GUI-only config routes
(`GET /_astral/public-status`, `POST /_astral/domain`, `POST /_astral/tls`).
**Tests added:** `tests/unit-c-public.test.ts`, `tests/unit-c-server.test.ts`,
`tests/unit-c-adversarial.test.ts` (H1–H3 regression tests).
**Spec updated (doc-review pass):** `docs/specs/astral-mvp-design.md` §5.4.1 now
enumerates the public-status + GUI-only config routes (`GET /_astral/public-status`,
`POST /_astral/domain`, `POST /_astral/tls`) and their error mapping — closing
the route-spelling gap the blind-greens artifact flagged.

## 3. Open items

- **GAP-6 and GAP-7** (recorded 2026-09-01 in `docs/defects.md`) — both spec gaps
  from Unit B's adversarial pass are now **RESOLVED** (GAP-6 via the §5.4.1
  sanitization pin; GAP-7 via the §5.2 canonical-serialization pin). They were
  Astral-internal spec gaps for the owning spec to resolve, not sibling-tool
  defects.
- **GAP-8 and GAP-9** (recorded 2026-09-01 in `docs/defects.md`) — the two spec
  gaps from Unit C's adversarial pass are now **RESOLVED** (GAP-8 via the §5.8
  domain-grammar pin; GAP-9 via the §7.14 undeterminable-`certExpiresAt` pin).
  They were Astral-internal spec gaps for the owning spec to resolve, not
  sibling-tool defects.
- **GAP-10** (recorded 2026-09-01 in `docs/defects.md`) — the package gap from
  Unit D's adversarial pass is now **RESOLVED** (canonical asset-path
  normalization in `assets.ts`). It was an Astral-internal requirement gap, not
  a sibling-tool defect.
- **`docs/pending.md`** — the **MCP surface (D4)** was the only OPEN item and is
  now **RESOLVED** (Unit D finalized the surface). Push-to-DELETED semantics and
  the push authorization mechanism were **RESOLVED in Unit A** (see the
  tracker's RESOLVED section).

## 4. What a fresh agent should pick up next

**Revised scope Units E–K are implemented and green (2026-12-23).** The
revised contract (`docs/specs/astral.md`, `docs/specs/astral-mvp-design.md`,
`docs/specs/astral-revision-unit-contracts.md`) is implemented across Units
E–J, with Unit K verification artifacts (`docs/specs/unit-e…k-greens.md`) and
the revised phase-1 integration tests. Final validation trio: **781 tests
passing**, `npm run typecheck` clean, `npm run build` clean. Unit L also implemented the deferred SEO subset locally (robots.txt, sitemap.xml, public metadata/canonical) without any foundation dependency. Unit M aligned local reference types/constants/helpers to the pinned Provident-Node contracts (00be67b/c3e40e1). Unit N added green adoption adapters (`src/adoption/index.ts`) exercising the local Provident-Node project instance for A11–A19; production npm release remains pending and standalone reference seams remain intact.

Pre-ruling Units A–D remain historical baseline evidence; their superseded
TLS/TLS-carve-out/13-tool-MCP assertions were migrated to the revised contract
(`docs/specs/astral-revision-supersession-map.md`). Cross-project foundation
gaps GAP-11…20 remain open handoff items in `docs/defects.md` /
`docs/HANDOFF.md`; deferred phase-1 items (offline cache, E2E encrypted-session
key lifecycle, NAT/mTLS enrollment, viewer-scoped realm layout) remain tracked in
`docs/pending.md` and are intentionally unimplemented beyond their pinned seams.

## 5. Process notes

- Follow `AGENTS.md` (the gate topology, TDD, the archival loop).
- The top-level architecture repo is `../Suite-Design/` (historically referenced as `../Auspicion Suite/`) — read it for the
  shared constraints and decisions; never edit it or a sibling tool's source.
- The four design constraints (D1–D4) and Astral's key decisions
  (ASTRAL-MVP-DEPLOYMENT, GRAPH-PUSH-FORMAT, D4-CARVEOUT-SCOPE,
  MCP-SURFACE-DEFERRED) are in `docs/decisions.md`.
