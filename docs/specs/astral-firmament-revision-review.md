# Astral–Firmament revision — Proposal Review (2026-12-23)

- **Status:** PASS WITH RESHAPES — proposal-review gate record for the revised
  scope (D-AST-01…10 + approved Provident-Node foundation extensions).
- **Scope:** `docs/handoff/2026-12-23-astral-firmament/README.md`, revised
  `docs/specs/astral.md` and `docs/specs/astral-mvp-design.md`,
  `docs/decisions.md`, `docs/pending.md`, `docs/next-steps.md`, the handoff
  reference copies (`docs/handoff/2026-12-23-astral-firmament/**`), and the
  pre-ruling Units A–D implementation (`src/`, `tests/`).
- **Gate order:** `role_validity` ∥ `role_critique` → `role_architecture_review`
  → `role_change_analysis`. Reviewers were independent and read-only.
- **Authority:** no suite ruling D-AST-01…10 is reopened; the reshapes below are
  Astral-repo contract clarifications/errata, implementation-boundary
  declarations, and tracker reconciliation.

---

## 1. Validity review (role_validity)

**Verdict: VALID WITH RESHAPES.**

The revised direction is consistent with D1–D4 and D-AST-01…10: local-first
serving remains independent of Firmament, the bridge is phase-1 live-or-fail,
viewer roles/public presentation/hybrid TLS/signed-bundle/generic bridge targets
are feasible, and the deferred/open items (offline cache, E2E encrypted-session
key lifecycle, viewer-scoped realm layout, provisional MCP surface) are
correctly fenced. However, the revised specs as imported were not yet
self-consistent/derivable. Blockers recorded:

1. Prior Astral-internal pins were dropped in the re-import: HTTP surface
   spellings/error mapping/sanitization (GAP-5/6), canonical serialization
   (GAP-7), slug grammar (GAP-3 + reserved namespaces), domain grammar (GAP-8),
   and invalid `certExpiresAt` behavior (GAP-9), while `docs/defects.md` and
   `docs/HANDOVER.md` still assert them.
2. Ownership wording conflict: D-33/D-34/D-36/D-37/D-39/D-40 assign the public
   listener/route class/CSP/TLS/content store/bridge client/bundle installer/
   admin registry to Provident-Node foundation components, while the revised
   Astral specs still describe Astral itself as the serving/TLS owner and do
   not name the foundation ports.
3. MCP carve-out error conflict: §6.7/§7.8 say "not available via MCP" (an
   existence leak) while D-AST-10 / Provident-Node D-40 follow-up require hidden
   tools omitted from `tools/list` and direct calls returning non-enumerating
   `tool-unknown`.
4. The two revised spec files disagree on the MCP tool table (10 vs 15 tools)
   and the old trackers say both "13 tools final" and "provisional". The
   duplicate `astral_edit_graph` must be removed from MCP; the 15-tool
   provisional set in `astral-mvp-design.md` §5.9 is the unified table.
5. Push precedence conflicts with the still-ACTIVE `IDEMPOTENCY-DISCRIMINATOR`
   row; same-hash-higher-revision and metadata-only pushes were ambiguous; the
   existing store ignored metadata-only pushes and accepted same-hash lower
   revisions.
6. Guest session/cookie/refusal details were not named in the Astral specs.
7. Workstreams E–K were not written as Astral-repo deliverables vs foundation
   contracts.
8. Hybrid TLS `PublicStatus`/`TlsStatus` shapes and trusted-proxy status were
   unpinned; the old `PublicStore` reported `available:true` with no listener
   (the `tls:true` false assurance D-AST-03 forbids); app-origin
   `/_astral/domain` and `/_astral/tls` conflict with operator-origin D-40.
9. Bridge state/status naming and phase-1 `encryptedSession`/no-cache semantics
   were unpinned.
10. Cross-doc staleness: Solomon/Augur deferred status in the baseline spec,
    stale "provisional DELETED push" wording, missing `docs/specs/firmament.md`,
    stale `../Auspicion Suite` provenance paths, unenumerated reserved
    namespaces, and missing scoped push credential mapping.

## 2. Critique review (role_critique)

**Verdict: directionally sound, not yet a derivable test contract.**

Key findings:

- Much of E–K is Provident-Node foundation work (security-auth guest/OIDC,
  host-runtime public listener/TLS, content-store, module-system signed bundles,
  mcp-surface filtering, security-auth admin registry). Astral cannot edit or
  reimplement the production foundation; foundation gaps must go to
  `docs/defects.md`/`docs/HANDOFF.md` and `docs/pending.md`.
- The current implementation is a single-origin bearer-token in-memory
  prototype. Public pages, uploaded JS, management, operator config and MCP
  share one listener, which would place uploaded executable assets beside
  operator credentials unless host separation and public-host isolation are
  enforced.
- Old TLS availability is a false-assurance path.
- Reserved slugs (`mcp`, `auth`, `channel`, `bootstrap`, `.well-known`, etc.)
  are not rejected; bounds are unenforced; `/auth/x` resolves as a slug+asset.
- Content hash trust/derive mismatch (HTTP trusts body hash, MCP derives) can
  drop updates; metadata updates do not bump revision; slug changes orphan
  assets keyed by slug.
- No public-vs-authenticated unit visibility model exists for fail-state
  6.13/7.15.
- Legacy `GET /` JSON home and `GET /<slug>.json` need explicit disposition;
  home should be a sanitized public projection (JSON can remain an explicit
  negotiated format).
- Trackers contradict each other (`MCP-SURFACE-DEFERRED` resolved vs pending;
  `ASTRAL-MVP-DEPLOYMENT` stale; `next-steps` says complete above new open work).

## 3. Architecture review (role_architecture_review)

**Verdict: PASS WITH REQUIRED CLARIFICATIONS.**

The architecture reviewer concluded that the revised scope is architecturally
sound and implementable in this repo only if:

- Astral keeps its standalone in-memory HTTP harness and adds clearly labeled
  **local reference adapters/seams** for foundation-owned behavior while
  recording foundation ownership gaps in `docs/defects.md`/`docs/HANDOFF.md`;
- pure-seam-only would leave most revised behavior untestable and conflict with
  the TDD gate; reimplementing production Provident-Node/TLS/ACME/OIDC/
  content-store/installer/bridge behavior here would violate D-AST-01/05/06 and
  the no-sibling-edit rule;
- the spec contradictions/gaps are pinned first in a docs-only reconciliation
  unit before code.

Reference-adapter boundary: real `node:http` listeners are used only for local
harness surface-isolation tests (public vs app/operator); no real TLS/ACME,
real OAuth/OIDC flows, real network tunnel, real filesystem `content/` store/
FileAccessEvent/reconstruction, real module installer/trust persistence, or
real admin authority implementation. Adapters mirror foundation
`shared-contracts` shapes/refusal names and are named as reference adapters.
Astral-local decision recorded: **`AST-IMPL-REFERENCE-ADAPTERS`**.

Required clarifications AR-01…AR-11:

| ID | Resolution |
| --- | --- |
| **AR-01** | Revision precedence supersedes old `IDEMPOTENCY-DISCRIMINATOR`: exact replay of current `(unitId, revision, contentHash)` with absent/identical metadata is no-op; higher revision + same hash + absent/identical metadata advances revision only; higher revision + metadata change updates metadata/bumps; higher revision + different hash replaces graph/applies metadata/bumps keeping state; equal/lower revision is stale; exact triple with differing metadata at same revision is stale; new unit honors pushed state; DELETED push refused; timestamps never order; server recomputes key-sorted compact JSON SHA-256 and **rejects supplied content_hash mismatch**; omit-and-derive allowed. MCP push carries/derives `state` + `content_hash`. |
| **AR-02** | Unified provisional 15-tool MCP set (`astral-mvp-design.md` §5.9; `astral.md` §4.5 updated); remove `astral_edit_graph`; carve-out tools marked `mcpExposed:false/guiOnly:true`, omitted from `tools/list`, direct call returns same non-enumerating `tool-unknown` as unknown tools (remove distinct "not available via MCP" message); phase 1 does not register offline-cache tool. |
| **AR-03** | Per-unit `visibility: 'public' \| 'authenticated'` (default `'public'`) in Astral hosted-unit metadata; guest sees only PUBLISHED public projection; authenticated non-guest viewer (injected validated OIDC/OAuth claims) also sees authenticated units; guest request for an authenticated unit returns non-enumerating 404 on public host; non-public states never served. Foundation gap: `HostedUnitMetadata` lacks unit-level visibility. |
| **AR-04** | Public host/listener/bind/port distinct from app/operator; public surface serves only public routes (`/`, `/<slug>`, `/<slug>/<asset-path>`, reserved `/.well-known/acme-challenge/*`), no `/_astral/*`, `/mcp`, `/auth/*`, `/channel/*`, `/bootstrap/*`, admin/operator routes or operator cookies; app/operator surface hosts management/push/MCP/operator panes and does not serve public units; uploaded JS/assets only on public surface under public CSP, never beside operator endpoints/credentials; reference harness models distinct `createServer` instances/hosts/ports. |
| **AR-05** | Reserved root list (case-insensitive): `mcp`, `auth`, `channel`, `bootstrap`, `.well-known`, `_astral`, `admin`, `operator`, `assets`, `static`, `favicon.ico`, `robots.txt`; any slug starting `_`/`.`; `.well-known/acme-challenge/*`; reserved temp prefix `.provident-tmp-*`. Slug grammar ≤128 bytes, no whitespace/control/`/`, not `.`/`..`, reserved names refused; asset path relative, no leading `/`, no `.`/`..`, no backslash/NUL/control, percent-decode-until-stable (GAP-10), depth ≤16, bytes ≤1024, segment ≤255; enforced at push create/metadata/publish/upload/routing; canonical refusals `public-slug-refused`/`public-route-reserved`/`path-refused`/`content-store-path-refused`. |
| **AR-06** | Hybrid TLS shapes: `TlsConfig.mode: 'disabled'\|'native'\|'trusted-proxy'`; native per-domain bindings with vault secret refs/ACME/HSTS; trusted-proxy peer allowlist (max 64 CIDRs), required `X-Forwarded-Proto: https`, hop/header bounds; inline keys/certs refused `secret-ref-invalid`/`secret-value-refused`; `TlsStatus` shared shape (`mode`, `active`, `listenerBound`, `domains[{domain, certificateRef?, state, expiresAt?: number, refusal?}]`, `lastErrorRefusal?`); `PublicStatus` read-only wrapper `{ publicHost, domain?, available, tlsStatus, lastErrorRefusal? }`; `available:true` only with bound native TLS listener + active non-expired domain or valid trusted-proxy policy; bare `tls:true`/unbound refuses `tls-required`; domain grammar GAP-8 and invalid expiry GAP-9 restored; config routes moved off app-origin to operator-origin panes (app/public/MCP refused); read-only status never on public origin. |
| **AR-07** | Scoped push credential carries `toolId`, `scopes` (including `astral:push`), optional expiry; validated from transport (`Authorization: Bearer` on app/operator ingestion route; MCP principal/credential; injected bridge mTLS identity); **never accept body `authToken` or body `source_tool` as authority**; mismatch/wrong scope/unknown/expired refuses (no mutation, no raw token leak); keep `POST /_astral/push` as standalone reference route; foundation gaps for missing general module HTTP route capability and scoped service-auth contract. |
| **AR-08** | Bridge `BridgeTarget = { targetId, kind:'provident-app'\|'local-web-app', label? }`; wire `BridgeStatus` no `schemaVersion`: `{ bridgeId, state, target, staticAddress?, encryptedSession:boolean }`; `offline-caching` wire-valid but phase-1 unreachable with `bridge-cache-unsupported`; no cache storage/limits/records and no encrypted-session key-lifecycle fields; `BridgeConfigRecord` has `schemaVersion` + vault refs only; read-only `astral_bridge_status`, GUI-only `astral_configure_bridge` operator pane metadata, injected `BridgePort` reference adapter; tunnel implementation foundation-owned. |
| **AR-09** | Restore dropped GAP pins in `astral-mvp-design.md` adapted to revised contract: §5.4.1 HTTP surface (surface split/public/app/operator/MCP/error map), slug grammar/reserved namespaces, canonical serialization, domain grammar/cert expiry, list ordering, duplicate slug, invalid transition, push-to-DELETED, unknown unit, asset path normalization, state-transition table. Add `docs/specs/firmament.md` verbatim reference copy with ownership header. |
| **AR-10** | Canonical `PublicPresentationConfig` (`schemaVersion`, `unitId`, `mode:'stage-only'\|'minimal'`, `version`, `updatedAt`; optional `themeTokens`, `layoutRef`, `allowedNodeKinds`, `sanitizerGrammarVersion`, `updatedBy`); phase 1 refuses `layoutRef`; theme tokens allowlisted; invalid refuses `public-presentation-refused` retaining prior; sanitized server-rendered HTML with no top/left/stage/right/bottom zone markup, pane chrome/tabs/menus/workspace, operator/admin/credential DOM; strict CSP/no-store/nosniff/no-referrer; asset cache policy bounded by `public.assetCacheMaxAgeSec`. |
| **AR-11** | Tracker/decision hygiene: update `docs/decisions.md` (`IDEMPOTENCY-DISCRIMINATOR` amended/superseded, MCP provisional status, `AST-IMPL-REFERENCE-ADAPTERS`, AR clarifications), `docs/pending.md` (visibility/scoped creds/foundation gaps/provisional MCP), `docs/next-steps.md` (new unit queue, remove stale complete text), `docs/defects.md`/`docs/HANDOFF.md` (GAP-11+), reconcile actual test count (baseline run: 315 tests; handoff said 298), label/archive pre-ruling Unit A–D greens artifacts as historical. |

## 4. Change-analysis (role_change_analysis)

**Verdict: APPROVE WITH CONDITIONS.**

Conditions and dispositions:

1. **Docs-only Unit S first** — completed before source changes; spec/tracker
   reconciliation applied (this record, AR-01…AR-11, unit contracts).
2. **Unit-contract alignment** — the draft unit contracts were corrected to the
   architecture split S / E / F / G / H / I / J / K, adding the dedicated binary
   content-store reference-adapter unit (H) and separate surface/TLS/operator
   (F), viewers/presentation (G), bridge/bundle (I), MCP/exposure (J), and
   integration (K) units. The two open points were ruled as follows:
   - **Authenticated-unit guest response:** non-enumerating **404
     page-not-found** on the public host (AR-03). No redirect in phase 1.
   - **Content-hash mismatch reason:** Astral-local `content-hash-mismatch` on
     `MalformedPushError`; existing Astral error reasons remain Astral-local and
     are not claimed as foundation canonical names.
3. **Test baseline reconciliation:** baseline run verified **315 tests / 16
   files** (A 79: push 33 + management 35 + server 11; B 88: assets 20 + site 7
   + editor 7 + security 13 + server 12 + adversarial 29; C 44: public 15 +
   server 10 + adversarial 19; D 104: mcp 62 + protocol 12 + server 6 +
   adversarial 24). The old 298 count is stale and is reconciled by the
   tracker/doc-review pass; pre-ruling A–D greens artifacts are labeled
   historical, not silently rewritten. Deliberate supersessions are recorded in
   Unit K's supersession map (old push same-hash-first, JSON-default home, old
   TLS modes/app-origin config routes, 13-tool/`astral_edit_graph`/“not
   available via MCP” behavior).

Impact/risk: existing A–D tests must be migrated to the revised precedence,
canonical hash verification, 15-tool surface, split surfaces, operator routes,
and revised TLS shapes; these are deliberate supersessions, not regressions.
No unresolved contradiction requires a user ruling; no suite ruling is
reopened. Deferred/open items remain unimplemented as listed in §6.

Execution order: Unit S (done) → E (foundation reference layer + scoped
revision push) → F (surface split/reserved/hybrid TLS/operator panes) → G
(viewers/guest/visibility/presentation) → H (binary content store/provider port)
→ I (bridge/bundle/projection) → J (MCP/exposure/operator wiring) → K
(integration/blind-greens/doc review/trackers). Each unit gets red→green→
adversarial→blind-greens→doc-review→trio→tracker updates.

## 5. Gate resolutions / errata

**Gate outcome: PASS WITH RESHAPES — proposal review, spec reconciliation, and
change-analysis conditions satisfied; Unit S complete.** No suite ruling is
reopened. Implementation proceeds only via the per-unit red→green→adversarial→
blind-greens→doc-review cycles under
`docs/specs/astral-revision-unit-contracts.md` and the architecture unit split.
Foundation gaps GAP-11…20 are recorded in `docs/defects.md`/`docs/HANDOFF.md`;
no Provident-Node/Firmament/Suite-Design source is edited.

## 6. Open/deferred items honored in phase 1

- Offline fallback cache — DEFERRED (D-AST-08); only `bridge-cache-unsupported`
  seam/refusal; no cache storage/records/limits/keys/tool.
- End-to-end encrypted-session key lifecycle/handoff/recovery — OPEN/DEFERRED
  (`firmament.md` §7.4, D-AST-07); `encryptedSession` boolean seam only.
- NAT keepalive/reconnect/static-address + mTLS enrollment/rotation/revocation
  — OPEN (`firmament.md` §7.3); status/state reference only.
- Viewer-scoped realm layout — SPECULATIVE (D-AST-04); not implemented.
- MCP surface — PROVISIONAL 15-tool table until Unit J finalizes it.
- Real foundation runtime capabilities (TLS/ACME, OIDC flows, filesystem
  content store, installer/trust persistence, bridge tunnel, admin authority) —
  reference adapters/seams only; production owned by Provident-Node.
- Deferred product features: Solomon, Augur fan-out, SEO, contact form,
  theming, multi-site, analytics, blog/CMS.
