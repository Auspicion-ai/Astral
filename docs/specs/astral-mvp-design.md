# Astral — Feature-Minimal Design (Business Webhost)

- **Status:** DESIGN — feature-minimal Astral business webhost, 2026-08-31; revised 2026-12-23 per decisions D-AST-01…10 (amends parts of ASTRAL-MVP-DEPLOYMENT). Refines `docs/specs/astral.md`.
- **Tool lifecycle:** PLANNED (see `docs/architecture-overview.md` §4.3, `docs/integration-matrix.md` §3.1).
- **Companion docs:** `docs/specs/astral.md` (the full per-component contract this design refines); `docs/specs/firmament.md` (bridge contract); `docs/architecture-overview.md` (component registry §4, layering §5, cross-cutting principles §6, integration summary §7); `docs/integration-matrix.md` (directed edges §3.2, interconnection design §4, MCP-GUI parity §5, flow examples §6); `docs/decisions.md` (ACTIVE decisions, esp. D1–D4, D2-CLARIFICATION, GRAPH-PUSH-FORMAT, D4-CARVEOUT-SCOPE, MCP-SURFACE-DEFERRED, D-AST-01…10).
- **Format:** compile-horizon-review (status / what the proposal asks / feasibility verdict / minimal feature set / behavior contract / integration contract / fail-states / gaps + costs-benefits). This is a documentation deliverable only — no code, no tests.

---

## 1. Status

**DESIGN — feature-minimal Astral business webhost, 2026-08-31; revised
2026-12-23.**

This document is the **feature-minimal design pass** of Astral, establishing it
as a **basic webhost for business online presence**. It refines the full
per-component contract in `docs/specs/astral.md` (the baseline). The original
2026-08-31 pass targeted direct VPS hosting + DNS + TLS-at-host and deferred
the Firmament bridge; the 2026-12-23 Astral–Firmament rulings (D-AST-01…10)
**amend** that deployment posture: Astral is a **Provident modular app** on
Provident-Node (D-AST-01) with **three deployment modes** (§2, §5.12) — own
webhost, modules sideloaded into another Provident app for combined projection
to Firmament, or tunnelling another locally-hosted web app via a generic
Firmament bridge target. TLS is **hybrid** (native TLS-at-host plus
trusted-proxy mode behind Firmament, D-AST-03); the phase-1 bridge is
live-or-fail and the offline fallback cache is deferred to a later phase with
the option-1 opt-in/encrypted/GUI-only policy (D-AST-08). Public viewers follow
the guest / authenticated non-guest / privileged-operator viewer model with
required OAuth/OIDC connectors (D-AST-02), and public presentation is an
additive stage-only/minimal projection without the foundation four
pane-placement zones (D-AST-04).

The proposal passed the three-agent gate with **PROCEED-WITH-RESHAPES** (the
validity review returned NOT VALID as stated; the critique + architecture review
produced a coherent resolution). The user approved the reshapes with a key
deployment clarification (ASTRAL-MVP-DEPLOYMENT), now amended by D-AST-01…10.

The MCP surface (`docs/pending.md` #2) remains **PROVISIONAL** per decision
MCP-SURFACE-DEFERRED; the provisional pins in this contract (§5.9) govern until
Astral's implementation pass finalizes them. D4 carve-out enforcement uses
first-class module-tool metadata (`mcpExposed`/`guiOnly`/`adminOnly`) and
privileged operator-gated panes (D-AST-10).

---

## 2. What the proposal asks

**Purpose (product identity, reshape #1).** Astral keeps its wiki role and adds
a **public-serving mode of the same hosted-unit mechanism**. Astral's purpose is
**"a webhost for hosted units, serving internal (wiki) and public (business-site)
audiences."** This does NOT re-scope Astral's purpose; it extends the existing
hosted-unit mechanism (§5.1) to serve a public audience. The same unit model,
state machine, and push ingestion serve both audiences.

**Scope.** The minimal pass establishes a basic webhost for business online
presence:
- Host **hosted units** (Provident graphs + metadata) and serve them publicly
  and to the intranet under the three viewer roles (guest public projection,
  authenticated non-guest viewers via required OAuth/OIDC connectors,
  privileged operator panes; D-AST-02).
- Provide a **management surface** (list/get/publish/unpublish/delete/update-metadata).
- Provide a **thin in-app Provident-graph editor** as the authoring path (reshape #4).
- Provide a **static-asset store** (images/CSS/JS, binary-capable per approved
  foundation extensions) under each unit's slug (reshape #6, D-AST-01).
- Provide a **site-level home + navigation** over PUBLISHED units (reshape #7).
- Provide **public presentation**: additive stage-only / owner-selected minimal
  formatting rendered without the foundation four pane-placement zones/chrome/
  tabs/menus/workspace (D-AST-04). Viewer-scoped realm layout is speculative
  (D-AST-04).
- Serve over **hybrid TLS**: direct VPS / internet-visible hosting with DNS
  addressing + native TLS-at-host (ACME/self-signed/SNI), plus trusted-proxy
  mode behind Firmament/an external proxy (D-AST-03).
- Support **three deployment modes**: own webhost; runtime signed-bundle module
  sideload into another Provident app for combined projection to Firmament
  (D-AST-05); and tunnelling another locally-hosted web app to Firmament via
  the Provident-Node host bridge subsystem with generic targets (D-AST-06).
- Enforce **public-serving security** fail-states (XSS, SSRF, path-traversal) (reshape #8).
- Order units by **monotonic `revision`**, not wall-clock last-modified (reshape #9).
- Use **scoped authenticated graph push** (declared ingestion route +
  `astral_push_graph` MCP tool, D-AST-09).

**Deployment modes (2026-12-23 rulings — authoritative).**
1. **Own webhost (D-AST-01/03):** Astral's modular app on Provident-Node serves
   its hosted units; native TLS-at-host for VPS deployments (ACME/Let's
   Encrypt, self-signed intranet, SNI/custom domains) or trusted-proxy mode
   behind Firmament/external proxy (peer allowlist, required
   `X-Forwarded-Proto: https`).
2. **Sideloaded combined app (D-AST-05):** Astral modules are installed into
   another Provident app via runtime signed-bundle sideload (operator-origin/
   stdio installer, packaged bundle from local path/tarball, verified,
   persisted under `module-artifacts/`, per-app ownership namespace, combined
   descriptor/assembly), and the combined app is projected to Firmament.
3. **Local web-app tunnel (D-AST-06):** Provident-Node's host bridge
   subsystem tunnels another locally-hosted web app to Firmament using a
   generic `local-web-app` bridge target.
4. **Firmament bridge (phase 1):** Firmament is an external service outside
   Provident-Node; the local bridge client is a Provident-Node host subsystem
   (outbound dial, mTLS, persistent connection, state machine, keepalive/
   reconnect, static address, operator-origin GUI config). Phase 1 is
   live-or-fail; the offline fallback cache is deferred (later phase: disabled
   by default, encrypted at rest, GUI-only enablement/keys, MCP read-only
   status, D-AST-08). End-to-end encrypted sessions are split from the cache
   and specified separately (D-AST-07).

**What this design does NOT cover.** Astral's own source, tests, or
implementation. The Firmament bridge's internal design (owned by Firmament's
contract; the local bridge client is owned by the Provident-Node host bridge
subsystem) is referenced only at Astral's boundary. Emerald's and
Astrographer's push-side behavior is owned by their own contracts; this design
pins Astral's receive-side contract. Deferred features (§4, §8) are out of the
minimal scope.

---

## 3. Feasibility verdict

**Verdict: FEASIBLE — APPROVED SCOPE WITH PROVIDENT-NODE FOUNDATION EXTENSIONS (D-AST-01).**

The feature-minimal scope is architecturally well-scoped and consistent with the
ACTIVE decisions and the 2026-12-23 rulings D-AST-01…10. The core extends the
existing `docs/specs/astral.md` contract: the hosted-unit model (§5.1), the
4-state machine (§5.1), and the `provident-graph/1` push ingestion (§5.2) are
retained and revised by D-AST-09. Astral is a Provident modular app on
Provident-Node; the capability ask is approved with foundation extensions:
module/public HTTP serving, binary asset store, native TLS/ACME/SNI +
trusted-proxy mode, OIDC/role viewer support, and signed-bundle module
sideload. Firmament remains an external service; the local bridge client is a
Provident-Node host bridge subsystem with generic targets.

**Feasibility conditions / risks:**
1. **Graph-push format is RESOLVED** (decisions GRAPH-PUSH-FORMAT, D-AST-09).
   `provident-graph/1` is the canonical contract with revision-authoritative
   ordering, idempotency precedence `(unitId, revision, contentHash)`, an
   honored `state` field, and scoped authenticated ingestion (§5.2). The
   4-state machine is retained because it implements this honored-`state`
   contract (reshape #5).
2. **Monotonic `revision` ordering (reshape #9).** The minimal pass replaces the
   wall-clock last-modified conflict check with a **monotonic `revision`** as the
   authoritative ordering key, fixing stale-push clock-skew (§5.2, §7.3). This is
   a refinement of the baseline's §6.3 stale-push fail-state, refined further by
   D-AST-09 precedence (exact replay no-op; equal/lower revision stale;
   metadata-only change requires higher revision).
3. **TLS hybrid (D-AST-03).** Native TLS-at-host (Let's Encrypt/ACME for public,
   self-signed for intranet, SNI/custom-domain cert store) and trusted-proxy
   mode behind Firmament (peer allowlist + required `X-Forwarded-Proto: https`).
   Cert/domain management is a **security-configuration feature** in privileged
   operator-gated panes (D4-CARVEOUT-SCOPE, D-AST-10); Astral surfaces active
   domain + TLS status **read-only** through both surfaces.
4. **In-app editor (reshape #4).** A thin in-app Provident-graph editor feeds the
   existing `astral_push_graph` ingestion. It is standalone (D2), reuses the
   pinned state machine + idempotency, and achieves D4 parity via the existing
   MCP tool (§5.5). No new architectural mechanism.
5. **Public-serving security.** XSS, SSRF, path-traversal, reserved route
   namespace, and viewer-role refusal fail-states are enumerated (§7.4–§7.6,
   §7.15–§7.16). Viewer roles require OAuth/OIDC connectors in Provident-Node
   (D-AST-02); guest viewers are restricted to the read-only public projection.
6. **Public presentation (D-AST-04).** Additive stage-only/minimal projection
   rendered without the foundation four pane-placement zones/chrome/tabs/menus/
   workspace; viewer-scoped realm layout is speculative/deferred.
7. **Module sideload and bridge (D-AST-05/06).** Runtime signed-bundle install
   into another Provident app and the Provident-Node host bridge subsystem with
   generic targets are approved foundation work; exact crypto/enrollment/
   keepalive details remain open design items in the Provident-Node corpus and
   `firmament.md` §7.3–7.4.
8. **MCP surface is OPEN** (`docs/pending.md` #2). D4 requires parity, but the
   exact MCP tool set is not enumerated. This design enumerates a **PROVISIONAL**
   MCP surface (§5.9) to be reconciled when #2 resolves (decision
   MCP-SURFACE-DEFERRED), with D4 carve-out enforcement via tool metadata +
   privileged operator panes (D-AST-10).

**Conclusion.** Astral is feasible as a feature-minimal business webhost with
the approved Provident-Node foundation extensions. The three deployment modes,
hybrid TLS, viewer roles, public presentation, signed-bundle sideload, and host
bridge subsystem are in scope; offline fallback cache and end-to-end encrypted
key-lifecycle details remain deferred/open as ruled. The one OPEN top-level
item (MCP surface) is a documentation/contract-resolution task, not an
architectural blocker; the PROVISIONAL MCP pins in §5.9 keep the TestWriter
unblocked.

---

## 4. The minimal feature set

**MINIMAL** (in scope for the feature-minimal pass):

| Feature | Where pinned |
| --- | --- |
| Hosted-unit model (unit id, slug, metadata) | §5.1 |
| 4-state machine (DRAFT/PUBLISHED/UNPUBLISHED/DELETED) | §5.1 |
| Provident-graph push ingestion (`provident-graph/1`, revision-authoritative precedence `(unitId, revision, contentHash)`, honored `state`, scoped authenticated route/MCP) | §5.2 |
| Monotonic `revision` ordering (authoritative, not wall-clock) | §5.2 |
| Management surface (list/get/publish/unpublish/delete/update-metadata) | §5.3 |
| Serving (`GET /<slug>`, 404 for non-PUBLISHED, reserved route namespace) | §5.4 |
| Viewer roles: guest public projection / authenticated non-guest via OAuth/OIDC / privileged operator panes | §5.11 |
| In-app Provident-graph editor (authoring path) | §5.5 |
| Static-asset store (binary images/CSS/JS under each unit's slug) | §5.6 |
| Site-level home + navigation over PUBLISHED units | §5.7 |
| Hybrid TLS: direct VPS + DNS + native TLS-at-host + trusted-proxy mode | §5.8 |
| Public presentation: additive stage-only/minimal projection (no four pane-placement zones) | §5.10 |
| Three deployment modes: own webhost, sideloaded combined app (signed bundle), host bridge tunnel of local web-app (generic targets) | §5.12 |
| Firmament bridge phase 1 (live-or-fail, mTLS, static address, host bridge subsystem) | §5.8, §5.12; `firmament.md` |
| Public-serving security (XSS, SSRF, path-traversal) | §7.4–§7.6, §7.15–§7.16 |

**DEFERRED** (explicitly out of the minimal pass; see §8 for cost/benefit):

| Feature | Status |
| --- | --- |
| Offline fallback cache | DEFERRED phase 1; later phase option 1 (opt-in, encrypted, GUI-only) per D-AST-08 |
| End-to-end encrypted session key-lifecycle contract details | SEPARATE contract (D-AST-07); key-lifecycle design open (`firmament.md` §7.4) |
| Viewer-scoped realm layout record | SPECULATIVE future foundation-contract feature (D-AST-04) |
| SEO | IMPLEMENTED (Unit L, 2026-12-23; additive local feature; §8.2 resolved) |
| Contact-form handler | DEFERRED |
| Solomon (cross-instance search) | DEFERRED |
| Augur fan-out (event backbone) | DEFERRED |
| Theming | DEFERRED |
| Multi-site | DEFERRED |
| Analytics | DEFERRED |
| Blog/CMS | DEFERRED |

---

## 5. Behavior contract

This is the concrete minimal contract a TestWriter can derive states and
fail-states from. Section numbering is referenced throughout the rest of this
document. Where a behavior is unchanged from the baseline, it is marked
"(baseline §N)".

### 5.1 Hosted-unit model + 4-state machine

Astral is a **host** of hosted units. A **hosted unit** is a Provident graph
(rendered by Provident-SSR) plus its metadata. The same mechanism serves both
the internal (wiki) and public (business-site) audiences (reshape #1).

**Hosted-unit identity.** Each hosted unit has a stable **unit id** (a string,
unique within an Astral instance) and a **slug** (the URL path segment under
which it is served). The unit id is assigned by the pushing tool and is the
idempotency key for pushes (§5.2). The slug is either supplied by the pushing
tool or derived from the unit id. (baseline §4.1)

**Hosted-unit states.** A hosted unit is in exactly one of (baseline §4.1,
retained per reshape #5):
- **DRAFT** — received but not yet published; not served.
- **PUBLISHED** — served at its slug.
- **UNPUBLISHED** — previously published, now withdrawn; not served, but retained
  (re-publishable).
- **DELETED** — removed from the store; not recoverable through the normal
  surface.

The 4-state machine is **retained** because it implements the pinned
GRAPH-PUSH-FORMAT honored-`state` contract (§5.2).

**Hosted-unit metadata.** Each unit carries: unit id, slug, title, source tool
(which tool pushed it), push timestamp, **monotonic `revision`** (§5.2), current
state, and a content hash (for change detection and idempotency, §5.2).
(baseline §4.1, with `revision` replacing last-modified as the authoritative
ordering key per reshape #9)

### 5.2 Provident-graph push ingestion

Astral receives page/app pushes as **Provident graphs** from Astrographer (#2)
and Emerald (#4) (`docs/integration-matrix.md` §3.2). The graph-push format is
**RESOLVED** (decision GRAPH-PUSH-FORMAT): the push payload is a Provident graph
serialized as JSON, versioned by a **schema version** field. **Canonical schema
version: `provident-graph/1`**, with mandatory idempotency `(unitId, revision,
contentHash)` and an honored `state` field. (baseline §4.2)

**Push request contract (receive-side).** A push is a request carrying:
- the **schema version** (must equal the supported version, else §7.1);
- the **unit id** (idempotency key);
- the **Provident graph** payload;
- the **state** (the pushed state — `PUBLISHED` or `DRAFT`; honored on create,
  §5.2);
- the **content hash** (SHA-256 of the canonical serialized graph; used for
  idempotency and change detection);
- the **monotonic `revision`** (the authoritative ordering key, §5.2);
- optional **slug** and **title**;
- the **source tool** identifier.

**Idempotency and precedence (canonical, decisions GRAPH-PUSH-FORMAT and D-AST-09).**
The idempotency key is `(unitId, revision, contentHash)`, with the monotonic
`revision` as the authoritative ordering key (NOT wall-clock last-modified):
- **Exact replay** of the current stored `(unitId, revision, contentHash)` →
  no-op success without changing state or timestamps.
- **Existing unit, different content hash, higher `revision`** → updated
  (graph replaced; stored revision becomes the pushed revision); state
  unchanged (a DRAFT stays DRAFT, a PUBLISHED stays PUBLISHED).
- **Existing unit, equal or lower `revision`** (including same hash with a
  different revision) → rejected as stale (§7.3).
- **Metadata-only change** (slug/title) requires a higher `revision` and bumps
  the stored revision; an equal/lower revision is stale.
- **Higher `revision` with the same content hash** applies a supplied
  slug/title and bumps the stored revision (metadata-only update); with no
  metadata it advances the stored revision as a no-op (preserves the GAP-1
  revision-advance behavior).
- **Content hash carried or derived:** the pusher may carry the content hash;
  server-side ingestion derives it from the canonical graph when omitted. The
  canonical serialization (GAP-7) is key-sorted (lexicographic, recursive)
  compact JSON, SHA-256 hashed.
- **Revision-gate resolution (2026-12-23):** this precedence refines the
  imported GRAPH-PUSH-FORMAT/D-AST-09 and supersedes the old same-hash-first
  IDEMPOTENCY-DISCRIMINATOR behavior for equal/lower revisions; metadata
  updates bump revision and slug changes keep assets servable.

**Push state transitions.**
- New unit id → unit created with the pushed **`state`** (a pushed `PUBLISHED`
  unit is created `PUBLISHED` — auto-publish; a pushed `DRAFT` unit is created
  `DRAFT`).
- Existing unit id, exact replay → no-op success (idempotent).
- Existing unit id, different content hash, higher `revision` → unit updated
  (graph replaced, revision bumped); state unchanged.
- Existing unit id, stale `revision` (≤ stored) → rejected (§7.3).

**Push authorization (D-AST-09).** A push must be authenticated as coming from
a known suite tool with the required scope via **scoped suite service
credentials** (agent/service token or the bridge mTLS channel) over a declared
authenticated ingestion route or the `astral_push_graph` MCP tool. An
unauthenticated or wrong-scope push is rejected (§7.2). The exact credential
provisioning belongs to the scoped service-auth contract.

### 5.3 Management surface

The management surface lists, inspects, and mutates hosted units. It is reachable
through both the GUI and MCP (D4) — see §5.9 for the MCP mapping. (baseline §4.3)

**Operations (each with a GUI and MCP form):**
- **List units** — return all hosted units with their metadata and state.
- **Get unit** — return a single unit's metadata and graph by unit id.
- **Publish unit** — transition a DRAFT or UNPUBLISHED unit to PUBLISHED (served
  at its slug). Publishing a PUBLISHED unit is a no-op success.
- **Unpublish unit** — transition a PUBLISHED unit to UNPUBLISHED (withdrawn
  from serving). Unpublishing a non-PUBLISHED unit is a no-op success.
- **Delete unit** — transition any unit to DELETED (removed from store).
  Deleting a DELETED unit is a no-op success.
- **Update metadata** — change a unit's slug/title (subject to slug-uniqueness,
  §7.5).
- **Set/get public presentation** — configure the per-unit public projection
  (stage-only / owner-selected minimal formatting; §5.10, D-AST-04).

Management GUI surfaces for owner/manager users are privilege-gated; security
configuration (custom domains, TLS/ACME, bridge credentials/certs/encrypted
session, later-phase cache) lives in **privileged operator-gated panes**
(D-AST-10, §5.9) and is not exposed through MCP.

**State-transition validity.** The valid transitions are exactly:
DRAFT→PUBLISHED, DRAFT→DELETED, PUBLISHED→UNPUBLISHED, PUBLISHED→DELETED,
UNPUBLISHED→PUBLISHED, UNPUBLISHED→DELETED. Any other transition (e.g.
PUBLISHED→DRAFT) is invalid and rejected (§7.6). (baseline §4.3)

**Slug uniqueness.** No two non-DELETED units may share a slug. A publish or
metadata update that would create a duplicate slug is rejected (§7.5).
(baseline §4.3)

### 5.4 Serving

A PUBLISHED unit is served over HTTP at `GET /<slug>`. A unit in any other state
returns a **page-not-found** response (§7.7). (baseline §4.1, §6.6)

**Slug grammar and reserved namespace (GAP-3 + D-AST-02).** A slug must be a
non-empty, non-whitespace string, ≤ 128 bytes, not starting with `_`, not
containing `/`, not `.`/`..`, with no control characters, and **not in the
reserved single-segment namespace** `mcp`, `auth`, `channel`, `bootstrap`,
`.well-known`, `_astral`, `_operator`. Reserved route prefixes are `/mcp`,
`/auth/*`, `/channel/*`, `/bootstrap/*`, `/.well-known/acme-challenge/*`,
`/_astral/*`, `/_operator/*`; reserved paths never fall through to unit/asset
serving. Asset paths are ≤ 1024 bytes, ≤ 16 segments, and reject traversal,
absolute paths, reserved namespaces, and control characters.

**Ownership seam (D-AST-01/D-33/D-36).** In the Provident-Node deployment,
`host-runtime` owns the public listener/route class, Host/Origin/CSP policy,
reserved namespace, guest/authenticated gate and binary asset serving, while
Astral supplies unit graphs/metadata/presentation through the declared
`PublicContentProviderPort`/`ContentAssetStorePort` seam. This repository's
standalone harness implements a local reference counterpart with the same
contract and records foundation gaps in `docs/defects.md`/`docs/HANDOFF.md`.

Serving is **local-first** (D2): it requires no Firmament connection. Serving
also works over the own-webhost path (direct VPS with hybrid TLS) and over the
Firmament bridge when configured; the presentation and audience depend on the
viewer role (§5.11):
- **Guest/anonymous visitor:** receives only the PUBLISHED **public
  projection** (stage-only / owner-selected minimal formatting, §5.10),
  read-only, without foundation zones/chrome/tabs/menus/workspace and without
  operator/admin/credential DOM.
- **Authenticated non-guest viewer:** validated through required OAuth/OIDC
  connectors; may view non-guest content in addition to the public projection.
- **Privileged user:** may additionally view operator-gated management/security
  panes.

The serving surface reserves route namespaces (`/mcp`, `/auth/*`, `/channel/*`,
`/bootstrap/*`, `/.well-known/acme-challenge/*`, `/_astral/*`, `/_operator/*`,
static asset roots); unit slugs cannot claim reserved names (`mcp`, `auth`,
`channel`, `bootstrap`, `.well-known`, `_astral`, `_operator`) (§7.16).
Uploaded executable assets (JS) are served under the public projection policy
and must not execute with owner/operator credentials (D-AST-02): the public host
is distinct from app/operator hosts, operator cookies are never set on the
public origin, and public HTML carries `script-src 'none'`. Asset responses
carry appropriate content-type and cache-control policy (`Cache-Control: public,
max-age=86400` bounded by `public.assetCacheMaxAgeSec`; HTML/app shell stays
`no-store`).

#### 5.4.1 HTTP surface (GAP-5 resolved; revised 2026-12-23)

The exact route spellings, methods, auth and error mapping are pinned in
`docs/specs/astral-revision-unit-contracts.md` §E.3/§F/§G/§I. Summary:
- Public: `GET /` (server-rendered sanitized public home HTML; JSON home via
  `Accept: application/json` or `?format=json`), `GET /<slug>` (public
  projection HTML), `GET /<slug>.json` (sanitized projection data),
  `GET /<slug>/<asset-path>` (PUBLISHED-only; nosniff; cache policy),
  `GET /robots.txt` and `GET /sitemap.xml` (SEO; see §8.2). Reserved
  paths never fall through to unit/asset serving. Public unit HTML carries a
  sanitized `<meta name="description">` from the unit title/slug and a
  `<link rel="canonical">` when the public host/origin is configured.
- Management/push (`/_astral/*`, Bearer auth): `POST /_astral/push`,
  `GET /_astral/public-status` (read-only), `GET /_astral/units`,
  `GET /_astral/units/<unitId>`, `POST /_astral/units/<unitId>/publish|unpublish|
  delete|metadata|assets`, `GET /_astral/units/<unitId>/assets`,
  `GET|POST /_astral/site-config`, `POST /_astral/mcp`, `POST /_astral/editor`.
  Old app-origin security-config routes `/_astral/domain` and `/_astral/tls`
  are removed; security config lives in operator-origin `/_operator/*` routes
  registered via the privileged operator pane registry (cookie + CSRF + fresh
  re-auth + operator host), never reachable from app/public/MCP.
- Public/agent MCP transport: `/mcp` on the app origin, Bearer auth, and
  `POST /_astral/mcp` (auth-gated harness alias). `tools/list` exposes only
  `mcpExposed:true` tools; non-exposed/unknown direct calls return
  non-enumerating `tool-unknown`.
- Error mapping: 400 malformed/schema/graph/push/asset/domain/TLS/presentation/
  SSRF; 401 unauthorized; 403 insufficient scope/operator/host-origin; 404
  page/unit/unknown route/unknown tool; 409 duplicate slug/invalid transition/
  stale push/push to DELETED; 413 body cap.

### 5.5 In-app Provident-graph editor (authoring path, reshape #4)

The minimal pass provides a **thin in-app Provident-graph editor** as the
authoring path. It is:
- **Standalone (D2):** it runs fully self-hosted with no cloud dependency.
- **Feeding the existing `astral_push_graph` ingestion:** the editor produces a
  Provident graph and pushes it through the same `provident-graph/1` ingestion
  (§5.2), reusing the pinned state machine and idempotency.
- **D4 parity via the existing MCP tool:** the editor's output is pushed through
  the existing `astral_push_graph` MCP tool (§5.9), so the authoring path is
  reachable through both the GUI (the editor) and MCP (the push tool). No new
  carve-out.

The editor is **thin**: it edits the Provident graph directly (not a full
WYSIWYG studio — that is Emerald's role, edge #4, §6.2). It is the minimal
in-app authoring surface for a business site.

### 5.6 Static-asset store (reshape #6)

Astral provides a **static-asset store** for images/CSS/JS, stored **under each
unit's slug**. Assets are served at `GET /<slug>/<asset-path>` for PUBLISHED
units. Asset upload/list are management operations (§5.9: `astral_upload_asset`,
`astral_list_assets`).

**Asset identity.** Each asset is identified by its unit's slug + a path within
that unit's asset namespace. Asset paths are validated against path-traversal
(§7.6) and reserved-path namespaces (§7.16).

**Binary asset support (D-AST-01).** The approved Provident-Node foundation
extensions include a **binary asset store** with content-type metadata and
size/type bounds (module storage is currently text-only/1 MiB and cannot hold
images/WASM); uploads are bounded and validated.

**Serving rule.** Assets are served only for PUBLISHED units. A request for an
asset under a non-PUBLISHED unit's slug returns page-not-found (§7.7). Asset
serving follows the viewer-role/public-projection rules (§5.4, §5.10, §5.11);
executable assets are subject to the public projection/CSP isolation policy so
they cannot run with owner/operator credentials.

### 5.7 Site-level home + navigation (reshape #7)

Astral provides a **site-level home** and **navigation** over PUBLISHED units.
The home page lists the PUBLISHED units (their titles/slugs) and the navigation
links between them. This is the minimal business-site shell: a home + a nav over
the published content. Theming, multi-site, and blog/CMS are DEFERRED (§4, §8).

### 5.8 Hybrid TLS: direct VPS hosting + DNS addressing + TLS-at-host + trusted proxy

Astral's public-serving path is **hybrid TLS** (D-AST-03): direct VPS /
internet-visible hosting with DNS addressing + native TLS-at-host, **and**
trusted-proxy mode behind Firmament or an external proxy.

- **Hosting.** In direct mode Astral runs on a VPS (or directly
  internet-visible host) with a public IP.
- **DNS addressing.** Custom domains map via DNS records (A/CNAME) directly to
  the VPS; in proxied/tunnel mode the Firmament public URL is used. Custom
  domains and SNI map per configured domain.
- **Native TLS-at-host (direct mode).** TLS terminates at Astral itself:
  **Let's Encrypt/ACME** for public certs (including `/.well-known/acme-challenge/*`
  path ownership); **self-signed** for intranet; SNI/custom-domain cert store;
  cert rotation/revocation and HSTS/HTTP→HTTPS behavior. There is **no silent
  plaintext fallback**: a `tls:true` flag without a real TLS listener is refused
  (§7.14).
- **Trusted-proxy mode (Firmament/external proxy).** Explicit trusted-proxy
  peer-address allowlist; required `X-Forwarded-Proto: https`; Host/origin
  validation preserved; plaintext direct listeners are not exposed.
- **Ownership/status seam (D-AST-03, Provident-Node D-34).** In the
  Provident-Node deployment `host-runtime` owns the real `node:https`
  listener/ACME/SNI/trusted-proxy policy and vault certificate refs (no TLS
  provider port); Astral consumes/surfaces read-only status and refuses any
  plaintext false assurance (`tls:true` without a real TLS listener →
  `tls-required`). The standalone harness mirrors a local `TlsConfig`/`TlsStatus`
  model (`mode: 'disabled'|'native'|'trusted-proxy'`, `listenerBound`,
  domain bindings with vault secret refs, trusted-proxy policy) and never
  reports `available` without that proof.
- **Domain grammar (GAP-8 resolved).** A custom domain is a non-empty string of
  dot-separated ASCII hostname labels (alphanumeric with internal hyphens only);
  rejects control chars, whitespace, `/`, `:`, `..`/leading/trailing dot,
  single-label, `_`-labels, and IDN.
- **Public host isolation (D-33/D-34).** The public host/listener/bind/port is
  distinct from app and operator hosts; public responses carry strict CSP
  (`default-src 'none'`, `frame-ancestors 'none'`, no `unsafe-inline`/
  `unsafe-eval`), `Referrer-Policy: no-referrer`, `X-Content-Type-Options:
  nosniff`, and HTML `Cache-Control: no-store`; public host has no
  app/operator/MCP/auth/channel/bootstrap/admin route or operator cookie.
- **Custom-domain config + TLS cert management are security-configuration
  features** in **privileged operator-gated panes** (D4-CARVEOUT-SCOPE,
  D-AST-10, §5.9 carve-out). They have **no MCP tool**.
- **Read-only status.** Astral surfaces the **active domain** and **TLS status**
  **read-only** through both surfaces (§5.9: `astral_get_public_status`).

**Firmament bridge (phase 1 — live-or-fail).** Firmament is an external
service outside Provident-Node (D-AST-01). The **local bridge client** is a
Provident-Node host bridge subsystem/provider port (D-AST-06): outbound dial,
mTLS, persistent connection, state machine, keepalive/reconnect, static-address
handling, operator-origin GUI config. Bridge targets are generic
`BridgeTarget = { targetId, kind: "provident-app" | "local-web-app", label? }`.
Phase 1 serves live-or-fail; the **offline fallback cache is deferred** to a
later phase (option-1 policy: disabled by default, encrypted at rest, GUI-only
enablement/keys, MCP read-only status, D-AST-08). The **end-to-end encrypted
session** (formerly "mirroring") is a separate contract (D-AST-07) whose key
lifecycle is an open design item (`firmament.md` §7.4).
`astral_configure_bridge` (and bridge credentials/cert/encrypted-session
config) is a GUI-only carve-out in privileged operator panes (D-AST-10).

### 5.9 MCP surface (D4)

D4 requires MCP-GUI parity for every non-security feature. The exact MCP surface
is OPEN (`docs/pending.md` #2) and stays **PROVISIONAL** (decision
MCP-SURFACE-DEFERRED). Module tools carry first-class `mcpExposed`/`guiOnly`/
`adminOnly` metadata enforced by MCP filtering, and security config lives in
privileged operator-gated panes via a generic operator-origin admin route/panel
contract (D-AST-10). **PROVISIONAL MCP surface** for the minimal pass:

| MCP tool | Signature (provisional) | Maps to | Carve-out |
| --- | --- | --- | --- |
| `astral_list_units` | `() → Unit[]` | List units (§5.3) | — |
| `astral_get_unit` | `(unit_id: string) → Unit` | Get unit (§5.3) | — |
| `astral_publish_unit` | `(unit_id: string) → Unit` | Publish unit (§5.3) | — |
| `astral_unpublish_unit` | `(unit_id: string) → Unit` | Unpublish unit (§5.3) | — |
| `astral_delete_unit` | `(unit_id: string) → Unit` | Delete unit (§5.3) | — |
| `astral_update_metadata` | `(unit_id: string, slug?: string, title?: string) → Unit` | Update metadata (§5.3) | — |
| `astral_set_public_presentation` | `(unit_id: string, presentation) → Unit` | Public presentation (§5.10, D-AST-04) | — |
| `astral_get_public_presentation` | `(unit_id: string) → Presentation` | Public presentation (§5.10, D-AST-04) | — |
| `astral_push_graph` | `(schema_version, unit_id, graph, revision, state, content_hash, slug?, title?, source_tool) → Unit` | Push ingestion (§5.2, D-AST-09) | — |
| `astral_upload_asset` | `(unit_id: string, asset_path: string, content, content_type) → Asset` | Static-asset store (§5.6, binary-capable) | — |
| `astral_list_assets` | `(unit_id: string) → Asset[]` | Static-asset store (§5.6) | — |
| `astral_set_site_config` | `(config) → SiteConfig` | Site-level home/nav (§5.7) | — |
| `astral_get_site_config` | `() → SiteConfig` | Site-level home/nav (§5.7) | — |
| `astral_get_public_status` | `() → PublicStatus` | Active domain + TLS status, read-only (§5.8) | — |
| `astral_bridge_status` | `() → BridgeStatus` | Bridge status (§5.8; target/encryptedSession fields, D-AST-06/07) | — |

(The in-app editor (§5.5) pushes through `astral_push_graph`; the duplicate
`astral_edit_graph` tool is removed to keep one authoring ingestion path. This
15-tool table is the unified provisional MCP surface for both `astral.md` §4.5
and this design; module tools carry `mcpExposed`/`guiOnly`/`adminOnly`
metadata with legacy defaults `true/false/false`, contradiction refusal
`tool-exposure-conflict`, malformed `tool-metadata-malformed`, and
non-enumerating `tool-unknown` for non-exposed direct calls.)

**Security-configuration carve-out (RESOLVED — decisions D4-CARVEOUT-SCOPE,
D-AST-07/08/10).** The following are **GUI-only in privileged operator-gated
panes** and have **no MCP tool**:
- `astral_set_custom_domain` — custom-domain config (§5.8).
- `astral_configure_tls` — TLS cert management (Let's Encrypt / self-signed / SNI) (§5.8).
- `astral_configure_bridge` — Firmament bridge config, bridge credentials, mTLS
  certificate lifecycle, end-to-end encrypted-session key handling (§5.8).
- later-phase `astral_configure_offline_cache` — cache enablement/keys
  (deferred in phase 1; later phase read-only status via MCP, D-AST-08).

These are security-configuration features per D4-CARVEOUT-SCOPE (TLS/secret
management + per-tool additions). Their tools are marked non-exposed
(`mcpExposed:false`/`guiOnly`), omitted from `tools/list`, and an MCP direct
call returns the same non-enumerating `tool-unknown` as an unknown tool (§7.8,
D-AST-10 / Provident-Node D-40 follow-up).

**Parity rule.** Every non-security feature in §5.1–§5.12 has a GUI form and an
MCP form. A feature reachable through only one surface is a D4 violation and a
review finding (`docs/integration-matrix.md` §5). (baseline §4.5)

### 5.10 Public presentation contract (D-AST-04)

Public presentation is an **additive public projection**:
- The owner selects a per-unit public presentation: **stage-only**, or minimal
  owner-selected formatting/theme tokens (validated app-scoped tokens).
- The public renderer renders the sanitized hosted-unit graph **without** the
  foundation four pane-placement zones (`top`/`left`/`stage`/`right`/`bottom`),
  pane chrome, tab strip, menus, workspace panes/zones, or operator/admin/
  credential DOM.
- The projection reuses the sanitized HTML/URL/CSS/Markdown model and strict
  CSP; invalid/unsupported presentations are refused (§7.17).
- Public presentation is a non-security feature: GUI and MCP parity
  (`astral_set_public_presentation` / `astral_get_public_presentation`).
- App/Electron 0.5.0 parity is untouched. **Viewer-scoped realm layout** is
  recorded as a speculative future foundation-contract feature, not current
  scope.

### 5.11 Viewer roles and authentication (D-AST-02)

- **Guest (anonymous visitor):** read-only access to the PUBLISHED public
  projection only; no mutations, module/runtime capabilities, MCP, operator/
  admin, or non-public records. Guest requests never receive an authenticated
  session or CSRF authority. Anonymous public visitors receive an **in-memory**
  guest session (D-35 follow-up; host `security-auth` owns production
  lifecycle) with canonical public cookie `provident_guest_session` (`public`
  origin; `SameSite=Lax; HttpOnly; Secure under TLS; Path=/; no Domain`;
  `Max-Age=floor(guest.sessionTtlMs/1000)`); refusals `guest-session-invalid`/
  `guest-session-expired`/`guest-session-revoked`/`guest-session-refused`/
  `guest-authority-forbidden`. Guest authority is read-only public-projection
  scope, outside any closed DoorAuthority/CallerClass union.
- **Authenticated non-guest viewer:** validates through **required OAuth/OIDC
  connectors** in Provident-Node; may view non-guest content (hosted units with
  `visibility: 'authenticated'`; default `'public'`) in addition to the public
  projection. Missing/invalid connector validation refuses (`auth-required`);
  guest public-host requests for authenticated-only units return non-enumerating
  404 (no existence leak).
- **Privileged user (owner/operator):** may additionally view operator-gated
  management and security-configuration panes (D-AST-10); operator panes require
  operator origin/host, admin cookie (`provident_operator_admin`, SameSite
  Strict), CSRF, fresh re-auth and role/scope; never app-origin/public/MCP.

An unauthenticated request for non-guest content is not served: on the public
host it returns non-enumerating 404 (no existence leak); other surfaces refuse
with auth semantics (§7.15). OAuth/OIDC connector validation is a required
Provident-Node `security-auth` capability for this stack (D-AST-01/02).

### 5.12 Deployment modes, runtime sideload, and generic bridge targets (D-AST-01/05/06)

- **Own webhost:** Astral's modular app serves PUBLISHED units directly with
  hybrid TLS (§5.8).
- **Sideloaded combined app (D-AST-05):** an operator-origin or local-stdio
  installer accepts a packaged Astral module bundle (local path/tarball),
  verifies digest/signature against a trust store, persists it under
  `module-artifacts/` with a **per-app ownership namespace**, supports
  controlled enable/disable, and records a combined descriptor/assembly
  identity. Modules remain trusted/no-sandbox code; malformed/unsigned/
  mismatched or namespace-violating bundles are refused (§7.18). The combined
  app can then be projected to a Firmament endpoint.
- **Local web-app tunnel (D-AST-06):** the Provident-Node host bridge subsystem
  tunnels another locally-hosted web app to Firmament using a generic
  `BridgeTarget` with `kind: "local-web-app"` (not limited to
  `astral|astrographer`). The bridge subsystem owns outbound dial, mTLS client
  identity, persistent connection, state machine, keepalive/reconnect, static
  address, and operator-origin GUI configuration.
- **Generic target descriptor:** `BridgeTarget = { targetId: string, kind:
  ("provident-app"|"local-web-app"), label?: string }` replaces the previous
  fixed enum in `firmament.md` §4.5.1; bridge status returns `target` and
  `encryptedSession` (replacing `localInstance`/`mirroring`).

---

## 6. Integration contract

Each of Astral's directed edges from `docs/integration-matrix.md` §3.2, with its
disposition in the minimal pass. Direction is as recorded in the matrix.

### 6.1 #2 — Astrographer → Astral (data, `GRAPH`, PLANNED) — KEPT

**Mechanism.** Astrographer pushes documentation as Provident graphs to Astral
for automatic wiki hosting and publishing. Astral's receive-side contract is §5.2
(push ingestion). The push format is the canonical `provident-graph/1` contract
(decision GRAPH-PUSH-FORMAT, §5.2).

**Value.** Astrographer's documents become Astral-hosted pages
(`docs/architecture-overview.md` §7). Astral gains content; Astrographer gains
automatic wiki hosting/publishing.

**Parity.** Publish/push UI on the GUI; publish MCP tool on the MCP surface
(`docs/integration-matrix.md` §5). No carve-out on this edge.

### 6.2 #4 — Emerald → Astral (data, `GRAPH` / `MCP`, PLANNED) — KEPT

**Mechanism.** Emerald connects to an existing Astral instance to export new
pages or manage existing ones. Emerald is Astral's design studio
(`docs/architecture-overview.md` §4.3, §7). Astral's receive-side is §5.2 (push
ingestion) and §5.3 (management surface). The push may travel as a graph push
(`GRAPH`) or through the MCP surface (`MCP`).

**Value.** Emerald provides a design studio for Astral-hosted pages/apps; Astral
gains a rich authoring path. Emerald gains a hosting/publishing target. The
in-app editor (§5.5) is the minimal in-app authoring surface; Emerald remains the
full design studio.

**Parity.** Page export/manage UI on the GUI; export/manage MCP tools on the MCP
surface. No carve-out on this edge (`docs/integration-matrix.md` §5).

### 6.3 #3 / #17 — Astral ↔ Firmament (data, `BRIDGE`, PLANNED) — KEPT (phase 1)

**Mechanism (revised by D-AST-01/03/06/07/08).** The Firmament bridge is part
of phase 1 as the **live-or-fail** tunnel (offline fallback cache deferred to a
later phase with option-1 policy; end-to-end encrypted session split into its
own contract). Astral's local bridge client is a **Provident-Node host bridge
subsystem/provider port** (outbound dial, mTLS, persistent connection, state
machine, keepalive/reconnect, static address, operator-origin GUI config);
Firmament remains an external service. Bridge targets are generic
`BridgeTarget = { targetId, kind: ("provident-app"|"local-web-app"), label? }`.
Astral's own-webhost path continues to work directly with hybrid native TLS or
trusted-proxy mode. `astral_configure_bridge` (and bridge credentials/certs/
encrypted-session config) is a GUI-only carve-out in privileged operator-gated
panes (§5.9, D-AST-10).

**Value.** A local, intranet-internal host (D2) gains a reachable remote
presence — a static web address — without storing/relaying data through the
remote (`docs/integration-matrix.md` §4.2 Firmament). The generic
`local-web-app` target also supports tunnelling another locally-hosted web app
(D-AST-06).

### 6.4 #8 — Solomon ↔ Astral (search, `SOLOMON`, PLANNED) — DEFERRED

**Mechanism.** Solomon cross-instance search (baseline §5.4) is **DEFERRED** in
the minimal pass. Astral's PUBLISHED units are not indexed for cross-instance
search in the minimal scope.

### 6.5 #5 / #6 — Augur fan-out (event, `AUGUR`, PLANNED) — DEFERRED

**Mechanism.** Augur event fan-out (baseline §5.7) is **DEFERRED** in the minimal
pass. Astral does not publish/consume `astral.unit.*` or `emerald.document.*`
events through Augur in the minimal scope.

### 6.6 Edge summary

| Edge | Direction | Mechanism | Disposition | Astral's side |
| --- | --- | --- | --- | --- |
| #2 | Astrographer→Astral | `GRAPH` | KEPT | §5.2 push ingestion (revision-authoritative, scoped auth) |
| #3 | Astral→Firmament | `BRIDGE` | KEPT (phase 1, live-or-fail; cache deferred) | §5.8, §5.12 host bridge subsystem + generic targets |
| #4 | Emerald→Astral | `GRAPH`/`MCP` | KEPT | §5.2, §5.3 |
| #8 | Solomon↔Astral | `SOLOMON` | DEFERRED | — |
| #17 | Firmament→Astral | `BRIDGE` | KEPT (phase 1) | §5.8, §5.12 host bridge subsystem |
| #5/#6 | Augur fan-out | `AUGUR` | DEFERRED | — |
| — | Local web-app → Firmament (generic target) | `BRIDGE` | KEPT (D-AST-06) | §5.12 host bridge subsystem, `local-web-app` target |

---

## 7. Fail-states

Every documented fail-state, with the condition and the resulting behavior. A
TestWriter can derive a test per row. Rows marked "(baseline §N)" are unchanged
from the baseline; new rows are the minimal-pass additions.

### 7.1 Unsupported schema version
**Condition:** a push carries a schema version other than the supported
`provident-graph/1` (§5.2). (baseline §6.1)
**Result:** push rejected; no unit created or modified; error returned to the
pusher.

### 7.2 Unauthenticated / unauthorized push
**Condition:** a push is not authenticated as coming from a known suite tool
with the required scope (§5.2, D-AST-09). (baseline §6.2)
**Result:** push rejected; no unit created or modified; error returned.

### 7.3 Stale push (monotonic `revision`)
**Condition:** a push carries a `revision` **lower than or equal to** the stored
unit's `revision`, unless it is an exact replay of the current `(unitId,
revision, contentHash)` (§5.2, reshape #9, D-AST-09). This replaces the
baseline's wall-clock last-modified check (§6.3) and fixes stale-push clock-skew.
**Result:** push rejected; stored unit unchanged; error returned. The stored
unit's `revision` is authoritative; a wall-clock timestamp is not trusted for
ordering. Exact replay is a no-op success; metadata-only change requires a
higher revision.

### 7.4 XSS (public-serving security)
**Condition:** a PUBLISHED unit's rendered content (or a served asset) contains
untrusted markup/script that is not sanitized on render (§5.4, §5.6).
**Result:** the served page must not execute untrusted script. Rendered content
is sanitized; a unit whose content fails sanitization is not served as-is (it
is served sanitized or rejected). This is a public-serving security fail-state.

### 7.5 SSRF (public-serving security)
**Condition:** a served unit or asset references a server-side fetch to an
internal/private address (e.g. a request that would reach the VPS's internal
network, metadata endpoints, or localhost) (§5.4, §5.6).
**Result:** the server-side fetch is blocked; no internal/private address is
reachable through the public-serving path. This is a public-serving security
fail-state.

### 7.6 Path-traversal (public-serving security)
**Condition:** a `GET /<slug>/<asset-path>` request (or a slug/asset-path) uses
`..` or absolute-path traversal to escape the unit's asset namespace or the
hosted-unit store (§5.4, §5.6).
**Result:** the request is rejected; no file outside the unit's asset namespace
is served. This is a public-serving security fail-state.

### 7.7 Page not found
**Condition:** a `GET /<slug>` (or `GET /<slug>/<asset-path>`) request targets a
slug with no PUBLISHED unit (unit is DRAFT, UNPUBLISHED, DELETED, or absent)
(§5.4, §5.6). (baseline §6.6)
**Result:** HTTP 404 (page-not-found) response.

### 7.8 MCP access to security configuration
**Condition:** an MCP call attempts to reach a security-configuration feature
(custom-domain config, TLS/ACME cert management, bridge config/credentials/cert
lifecycle, end-to-end encrypted-session key handling, later-phase cache
enablement/keys) (§5.9).
**Result:** the tool is marked non-exposed (`mcpExposed:false`/`guiOnly`),
omitted from `tools/list`, and a direct call returns the same non-enumerating
`tool-unknown` as an unknown/disabled/withdrawn tool (D-AST-10, Provident-Node
D-40 follow-up; supersedes the earlier "not available via MCP" enumeration
wording). This is the D4 carve-out, not a defect.

### 7.9 Duplicate slug
**Condition:** a publish or metadata update would give a non-DELETED unit a slug
already held by another non-DELETED unit (§5.3). (baseline §6.4)
**Result:** operation rejected; no state change; error returned.

### 7.10 Invalid state transition
**Condition:** an operation requests a transition outside the valid set
DRAFT→PUBLISHED, DRAFT→DELETED, PUBLISHED→UNPUBLISHED, PUBLISHED→DELETED,
UNPUBLISHED→PUBLISHED, UNPUBLISHED→DELETED (§5.3). (baseline §6.5)
**Result:** operation rejected; no state change; error returned.

### 7.11 Push to a DELETED unit id
**Condition:** a push targets a unit id that is in DELETED state (§5.1).
(baseline §6.10)
**Result:** the push is rejected with an error; the DELETED unit is not
resurrected. (Finalized in Unit A — `DeletedUnitPushError`.)

### 7.12 Malformed graph payload
**Condition:** a push carries a Provident graph that fails schema validation
(§5.2). (baseline §6.11)
**Result:** push rejected; no unit created or modified; error returned.

### 7.13 Unknown unit id on management operation
**Condition:** a get/publish/unpublish/delete/update-metadata/upload-asset/
list-assets operation targets a unit id that does not exist (§5.3, §5.6).
(baseline §6.12)
**Result:** operation rejected; error returned; no state change.

### 7.14 TLS / domain status unavailable
**Condition:** the active domain or TLS status cannot be determined (e.g. no
cert issued, cert expired, domain not configured, ACME renewal failed, or
`tls:true` configured without a real TLS listener in direct mode) (§5.8).
**Result:** `astral_get_public_status` reports the unavailable/error state
read-only; the public-serving path may be unavailable until TLS/domain config is
resolved (GUI-only privileged operator pane, §5.9); no silent plaintext
fallback is permitted (`tls:true` without a real native TLS listener refuses
`tls-required`). In trusted-proxy mode, missing trusted-proxy allowlist,
missing/wrong `X-Forwarded-Proto: https`, or over-hop/header bounds are refused
(`trusted-proxy-refused`). **(GAP-9 resolved)** A present-but-undeterminable
`certExpiresAt` makes the TLS status unavailable read-only: `available: false`
with reason `"invalid cert expiry"`; a non-string `certExpiresAt` is rejected
with `InvalidTlsConfigError`.

### 7.15 Viewer authentication / role refusal (D-AST-02)
**Condition:** a guest/anonymous viewer requests non-guest content or any
mutation/operator surface; an authenticated viewer lacks scope for a privileged
operator pane; required OAuth/OIDC validation fails (§5.4, §5.11).
**Result:** guest restricted to read-only public projection; non-guest content
requires a valid OAuth/OIDC-authenticated session (public host returns
non-enumerating 404 for authenticated-only units; other surfaces refuse with
auth semantics); privileged panes refused without sufficient privilege; no
mutation; no session/CSRF/operator authority leak.

### 7.16 Reserved route/slug refusal (D-AST-02)
**Condition:** a slug or asset path collides with reserved namespaces
(`/mcp`, `/auth/*`, `/channel/*`, `/bootstrap/*`,
`/.well-known/acme-challenge/*`, static asset roots) or attempts path traversal
(§5.4, §5.6).
**Result:** slug/publish/asset operation or request rejected; nothing served or
written outside the namespace; 404/refusal as appropriate.

### 7.17 Invalid public presentation (D-AST-04)
**Condition:** owner sets an unsupported public presentation/template or one
referencing disallowed surfaces (operator/admin/credential DOM, unsanitized
markup) (§5.10).
**Result:** operation rejected; prior presentation retained; no state change.

### 7.18 Invalid/unsigned module sideload bundle (D-AST-05)
**Condition:** runtime sideload install/update supplies a missing, malformed,
untrusted, or signature/digest-mismatched bundle, or violates the per-app
ownership namespace (§5.12).
**Result:** install/update rejected; no module activated; error logged; existing
modules unaffected.

---

## 8. Gaps + costs-benefits

What the minimal pass defers and the cost/benefit of each deferral. The MCP
surface (`docs/pending.md` #2) stays provisional.

### 8.1 Firmament bridge — REVISED (phase 1 live-or-fail; host bridge subsystem)
**Ruling (D-AST-01/03/06/07/08).** The Firmament bridge is **in phase 1** as a
live-or-fail tunnel: Firmament is an external service; the local bridge client is
a Provident-Node host bridge subsystem/provider port (outbound dial, mTLS,
persistent connection, state machine, keepalive/reconnect, static address,
operator-origin GUI config); bridge targets are generic (`provident-app` or
`local-web-app`). Astral's own webhost still works directly via hybrid TLS
(native TLS-at-host + trusted-proxy mode). The **offline fallback cache is
deferred** to a later phase with option-1 policy (disabled by default,
encrypted at rest, GUI-only enablement/keys, MCP read-only status). The
**end-to-end encrypted session** is split into its own contract (D-AST-07) whose
key lifecycle remains an open design item (`firmament.md` §7.4).
**Remaining follow-up.** Implement the Provident-Node foundation extensions and
resolve NAT keepalive/reconnect/static-address and mTLS enrollment details
(`firmament.md` §7.3).

### 8.2 SEO — IMPLEMENTED (Unit L, 2026-12-23)
**Gap.** Search-engine optimization (metadata, sitemaps, structured data) was
deferred.
**Resolution.** The additive local SEO subset is implemented without any
foundation dependency: public `GET /robots.txt` (`text/plain`,
`User-agent: *`, `Allow: /`, and `Sitemap: https://<publicHost>/sitemap.xml`
when a public host is configured); public `GET /sitemap.xml`
(`application/xml`, `<urlset>` with home and PUBLISHED **public** units only,
XML-escaped, deterministic slug order; authenticated-only/draft/unpublished/
deleted units and titles are excluded; relative locations when no public host is
configured); and sanitized public unit HTML `<meta name="description">` +
`<link rel="canonical">` (canonical only when public origin configured).
`sitemap.xml` is a reserved public slug. No foundation ask is needed; structured
data beyond this additive subset remains optional future work.

### 8.3 Contact-form handler (DEFERRED)
**Gap.** A contact-form handler (form submission + delivery) is deferred.
**Cost.** Business sites cannot collect form submissions through the minimal
pass.
**Benefit.** Avoids a server-side form-processing surface (and its security
surface) in the minimal scope.

### 8.4 Solomon (DEFERRED)
**Gap.** Cross-instance search (baseline §5.4) is deferred.
**Cost.** Astral's hosted content is not part of a searchable whole across
instances in the minimal pass.
**Benefit.** Removes the peer-network/auth surface from the minimal scope.

### 8.5 Augur fan-out (DEFERRED)
**Gap.** Augur event fan-out (baseline §5.7) is deferred.
**Cost.** Automatic event propagation across the suite is not available in the
minimal pass.
**Benefit.** Removes the event-backbone dependency from the minimal scope.

### 8.6 Offline fallback cache (DEFERRED phase 1) and end-to-end encrypted session (SEPARATE contract)
**Ruling (D-AST-07/08).** D-AST-07 splits the offline fallback cache from the
end-to-end encrypted session (formerly "mirroring"). D-AST-08 defers the cache
from phase 1: phase 1 serves live-or-fail; the later-phase cache is option 1
(disabled by default, encrypted at rest, GUI-only enablement/keys, MCP read-only
status/staleness). Cached content under an active encrypted session must remain
encrypted and never expose plaintext/private keys to Firmament. The
encrypted-session contract's key lifecycle/handoff/recovery remains open
(`firmament.md` §7.4).

### 8.7 Theming, multi-site, analytics, blog/CMS (DEFERRED)
**Gap.** Theming, multi-site, analytics, and blog/CMS are deferred.
**Cost.** Business sites cannot be themed, run multiple sites, collect
analytics, or use a blog/CMS through the minimal pass.
**Benefit.** Keeps the minimal scope to the core hosting contract; each is
additive and does not change the hosted-unit model.

### 8.8 MCP surface (`docs/pending.md` #2) — stays PROVISIONAL
**Gap.** The exact MCP tool set per tool is not enumerated. This design pins a
PROVISIONAL MCP surface (§5.9) for D4 parity.
**Cost of resolving.** Enumerating the final MCP tool set and signatures across
all tools; reconciling the provisional names in §5.9.
**Benefit.** Makes D4 parity verifiable; lets a TestWriter derive the MCP
fail-states (§7.8) and the parity rule (§5.9) against a stable surface. Per
decision MCP-SURFACE-DEFERRED, the surface stays provisional until Astral's
implementation pass finalizes it. D-AST-10 pins the carve-out mechanism:
first-class module-tool metadata (`mcpExposed`/`guiOnly`/`adminOnly`) enforced
by MCP filtering + privileged operator-gated panes via a generic
operator-origin admin route/panel contract.

### 8.9 Public presentation and viewer roles — RESOLVED (D-AST-02, D-AST-04)
**Ruling.** Guest/anonymous viewers see only the read-only PUBLISHED public
projection; authenticated non-guest viewers validate through required
OAuth/OIDC connectors; privileged users see operator panes. Public presentation
is an additive stage-only/owner-minimal projection without the foundation four
pane-placement zones; viewer-scoped realm layout is speculative/deferred.
**Remaining follow-up.** Draft the Provident-Node foundation extension contracts
(public/guest read path, OIDC/role viewer support, public projection renderer).

### 8.10 Module sideload / combined-app projection — RESOLVED (D-AST-05)
**Ruling.** Runtime signed-bundle install into another Provident app via
operator-origin/stdio installer, verified and persisted under
`module-artifacts/`, with per-app ownership namespace and combined assembly;
modules remain trusted/no-sandbox code. **Remaining follow-up.** Draft the
installer/trust-store/namespace contract in the Provident-Node design corpus.

### 8.11 Provident-Node foundation extensions — APPROVED SCOPE (D-AST-01)
The capability ask is approved with extensions to Provident-Node: module/public
HTTP route serving, binary asset store, native TLS/ACME/SNI + trusted-proxy
mode, OIDC/role viewer support, signed-bundle module sideload, and the host
bridge subsystem with generic targets. These are approved scope whose detailed
L2/L3 contracts remain to be drafted before implementation.

---

## 9. Cross-reference index

- Baseline contract: `docs/specs/astral.md` §4.1–§4.5 (behavior), §5 (integration), §6 (fail-states), §7 (gaps).
- Firmament contract: `docs/specs/firmament.md` §4.1–§4.5, §6, §7.
- Component registry: `docs/architecture-overview.md` §4.3 (Astral), §4.1 (Provident-Node/Provident-Electron).
- Layering: `docs/architecture-overview.md` §5.1–5.2 (Astral in Layer 2, on Layer 1).
- Cross-cutting principles: `docs/architecture-overview.md` §6 (D1–D4).
- Integration summary: `docs/architecture-overview.md` §7 (Astrographer→Astral, Emerald→Astral, Astral→Firmament).
- Directed edges: `docs/integration-matrix.md` §3.2 #2/#3/#4/#8/#17.
- Interconnection design: `docs/integration-matrix.md` §4.2 (Firmament, Solomon).
- MCP-GUI parity + carve-out: `docs/integration-matrix.md` §5.
- Decisions: `docs/decisions.md` D1–D4, D2-CLARIFICATION, GRAPH-PUSH-FORMAT, D4-CARVEOUT-SCOPE, MCP-SURFACE-DEFERRED, ASTRAL-MVP-DEPLOYMENT, D-AST-01…10.
- Open questions: `docs/architecture-overview.md` §8; `docs/integration-matrix.md` §7; `docs/pending.md` #2.
