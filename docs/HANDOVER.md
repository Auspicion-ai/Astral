# Astral — Project Handover / Session Handoff

**Date:** 2026-12-25
**Head at handoff:** `cf0f38a` (working tree clean)
**For:** the next Astral project agent / operator.

This document is the current session handoff for the Astral implementation
project. Read it first, then `docs/next-steps.md` (work queue), `docs/pending.md`
(open/deferred), and `docs/specs/astral.md` / `docs/specs/astral-mvp-design.md`
(the behavior contracts).

---

## 1. Current state summary

Astral is the Auspicion Suite webhost — a locally-runnable webhost for business
online presence. The **revised Astral–Firmament scope (D-AST-01…10, D-33…D-44)
is implemented and verified** through Units A–N:

- **Baseline / revised units A–K:** core webhost, authoring/assets/site, public
  serving, MCP surface, and revised Units E–K (revision-authoritative push and
  scoped auth, surface split/reserved namespaces/hybrid TLS/operator panes,
  guest/OIDC/visibility/public presentation, binary content store/public
  provider, bridge/bundle/projection, unified 15-tool MCP + exposure metadata +
  operator panes, integration/verification/tracker reconciliation).
- **Unit L:** deferred SEO subset implemented locally (`/robots.txt`,
  `/sitemap.xml`, public meta description/canonical) with no foundation
  dependency.
- **Unit M:** Astral local reference constants/types/helpers aligned to the
  pinned Provident-Node contracts.
- **Unit N:** green adoption adapters (`src/adoption/index.ts`) over the local
  Provident-Node project instance for FR-ASTRAL-11…19, with battery
  `tests/unit-n-foundation-adoption.test.ts`.

**Validation baseline (verified at handoff):**

| Check | Result |
| --- | --- |
| `npm test` | **781 passed / 781** (42 files) |
| `npm run typecheck` | clean |
| `npm run build` | clean (`dist/server/index.js`) |

---

## 2. Foundation / Provident-Node handoff state

- **Provident-Node local project** is the implementation instance; **no
  production npm release exists yet**.
- Local Provident-Node commits consumed: design contracts `00be67b` +
  ProfileLayout sync `c3e40e1`, implementation commits through `decd1f5`
  (content-store, security-auth credentials/viewer/bundle trust/admin registry,
  module-system content/bundle/exposure/ingestion, host-runtime public
  host/TLS/ACME/OIDC/bridge/ingestion, mcp-surface Astral tools).
- Provisioned as `node_modules/provident-node` (gitignored local copy, built
  `dist`) via the script **`npm run sync:provident-node`**
  (`scripts/sync-local-provident-node.mjs`; source defaults to sibling
  `../Provident-Node`, override with `PROVIDENT_NODE_SOURCE`). Re-run that
  script after pulling Provident-Node changes or after any `npm install` that
  removes the local copy.
- Astral does **not** edit sibling source. FR-ASTRAL-11…20 are filed in
  `docs/foundation-requests/`, with the Provident-Node disposition in
  `docs/foundation-requests/PROVIDENT-NODE-DISPOSITION.md`:
  - **FR-ASTRAL-11…19:** contracts pinned and **implemented in the local
    Provident-Node project**; Astral adoption is green via Unit N. Production
    npm-release adoption remains pending.
  - **FR-ASTRAL-20:** deferred by accepted ruling D-AST-07/D-AST-08, not
    rejected (phase 1 seams only: `encryptedSession:boolean`,
    `bridge-cache-unsupported`; no cache storage/records/keys).

---

## 3. Session changes committed (newest first)

| Commit | Summary |
| --- | --- |
| `cf0f38a` | Unit N — green adoption adapters over local Provident-Node instance + sync script/tests/docs. |
| `26b0540` | Unit M — local reference contracts aligned to pinned Provident-Node shapes. |
| `6ce572a` | L3 design passes aligned to pinned Provident-Node contracts. |
| `651610d` | Recorded Provident-Node disposition of FR-ASTRAL-11…20. |
| `b06b684` | Recorded L3 design passes in trackers. |
| `1dc3794` | Added L3 design passes for foundation-dependent adoption (FR-ASTRAL-11…20). |
| `8ee8df6` | Implemented deferred SEO subset (Unit L). |
| `22f640a` | Filed FR-ASTRAL-11…20 for Astral foundation gaps. |
| `844d9b8` | Completed revised Astral scope Units E–K: verification and trackers. |
| `16c3b50` | Revised Astral–Firmament spec gate and Unit E partial baseline. |

---

## 4. Key artifacts / where to look

- **Behavior contracts:** `docs/specs/astral.md`, `docs/specs/astral-mvp-design.md`,
  `docs/specs/astral-revision-unit-contracts.md`, `docs/specs/firmament.md`.
- **Revised-scope review / decisions:** `docs/specs/astral-firmament-revision-review.md`,
  `docs/specs/astral-revision-supersession-map.md`, `docs/decisions.md`.
- **Unit green artifacts:** `docs/specs/unit-a…d-greens.md` (historical
  pre-ruling), `unit-e…k-greens.md`, `unit-l-seo-greens.md`,
  `unit-m-pinned-contract-alignment.md`, `unit-n-foundation-adoption.md`.
- **Foundation requests / disposition:** `docs/foundation-requests/README.md`,
  `FR-ASTRAL-11…20-*.md`, `PROVIDENT-NODE-DISPOSITION.md`.
- **L3 design passes (PLAN/ADOPTION):** `docs/design/L3/README.md` and per-gap
  components `auth-scoped-credentials`, `hosted-unit-visibility`,
  `ingestion-route`, `oauth-oidc-viewer`, `public-host-config`, `hybrid-tls`,
  `content-store-public`, `signed-bundles`, `bridge-admin-authority`,
  `firmament-later-phase`.
- **Active trackers:** `docs/next-steps.md`, `docs/pending.md`,
  `docs/defects.md`, `docs/HANDOFF.md` (foundation issue handoff),
  `docs/decisions.md`.
- **Adoption layer:** `src/adoption/index.ts`; sync script
  `scripts/sync-local-provident-node.mjs`.

---

## 5. Remaining / deferred work

- **Production Node release adoption:** when Provident-Node publishes a real
  production npm release, switch from the local `node_modules/provident-node`
  copy to the released package (or re-run local sync for development) and run
  the full validation trio; no Astral behavior change is currently required.
- **FR-ASTRAL-20 deferred by ruling:** Firmament NAT keepalive/mTLS
  enrollment/rotation/revocation (`firmament.md` §7.3), E2E encrypted-session
  key lifecycle/handoff/recovery (§7.4), later-phase offline fallback cache
  (D-AST-08). Phase 1 keeps only the pinned fail-closed seams.
- **Deferred product features:** contact form, theming, multi-site, analytics,
  blog/CMS, Solomon, Augur fan-out (SEO is now implemented in Unit L).
- **Speculative:** viewer-scoped realm layout (D-AST-04).
- **Architecture-level provisional:** per-tool MCP surface remains provisional
  per MCP-SURFACE-DEFERRED (revised 15-tool surface implemented in Unit J).

---

## 6. How to resume

1. Read this file, `docs/next-steps.md`, `docs/pending.md`, and
   `docs/foundation-requests/PROVIDENT-NODE-DISPOSITION.md`.
2. Ensure the local foundation instance is present/built:
   `npm run sync:provident-node` (requires sibling `../Provident-Node`).
3. Run the validation trio:
   ```sh
   npm test
   npm run typecheck
   npm run build
   ```
4. Never patch `../Provident-Node` or `../Firmament` from this repo; record
   cross-project gaps in `docs/defects.md` and `docs/HANDOFF.md`.
5. Follow `AGENTS.md` gates (TDD red→green→verify, adversarial review, archival
   loop, tracker updates) for any new unit.

---

## 7. Historical note

Pre-ruling Units A–D (old contract) remain in the tree and their historical
green artifacts are retained in `docs/specs/unit-a…d-greens.md`; their
superseded TLS/MCP/edit-graph/carve-out assertions were migrated to the revised
contract per `docs/specs/astral-revision-supersession-map.md`.
