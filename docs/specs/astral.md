# Astral — Per-Component Behavior Contract

- **Status:** DRAFT — per-component contract, 2026-08-31; revised 2026-12-23
  per decisions D-AST-01…10.
- **Tool lifecycle:** PLANNED (see `docs/architecture-overview.md` §4.3, `docs/integration-matrix.md` §3.1).
- **Companion docs:** `docs/architecture-overview.md` (component registry §4, layering §5, cross-cutting principles §6, integration summary §7, open questions §8); `docs/integration-matrix.md` (directed edges §3.2, interconnection design §4, MCP-GUI parity §5, flow examples §6, open questions §7); `docs/decisions.md` (ACTIVE decisions, esp. FIRMAMENT-AUTH, FIRMAMENT-DATAFLOW, D2-CLARIFICATION, D4, GRAPH-PUSH-FORMAT, D4-CARVEOUT-SCOPE, D-AST-01…10); `docs/pending.md` (open question #2).
- **Format:** compile-horizon-review (status / what the proposal asks / feasibility verdict / behavior contract / integration contract / fail-states / gaps + costs-benefits). This is a documentation deliverable only — no code, no tests.

---

## 1. Status

**DRAFT — per-component contract, 2026-08-31; revised 2026-12-23.**

Astral is a **PLANNED** tool, built as a **Provident modular app** on
Provident-Node (decision D-AST-01). This contract pins the behavior Astral's
own repo must honor once it is built. It is derived from the top-level
architecture (`docs/architecture-overview.md`), the directed integration edges
(`docs/integration-matrix.md` §3.2), and the ACTIVE decisions
(`docs/decisions.md`). The 2026-12-23 Astral–Firmament rulings (D-AST-01…10)
revise the deployment modes, viewer/authentication model, public presentation,
TLS model, module sideloading, bridge placement/targets, encrypted sessions,
offline cache deferral, push ingestion contract, and D4 carve-out mechanism.
The exact MCP surface remains OPEN (`docs/pending.md` #2) and PROVISIONAL.

**Three deployment modes (D-AST-01/03/05/06):**
1. **Own webhost** — Astral's modular app serves its hosted units directly
   (native TLS-at-host in VPS mode, or trusted-proxy mode).
2. **Sideloaded combined app** — Astral's modules are installed into another
   Provident app via a runtime signed-bundle sideload and the combined app is
   projected to Firmament.
3. **Local web-app tunnel** — Provident-Node's host bridge subsystem tunnels
   another locally-hosted web app to Firmament using a generic `local-web-app`
   bridge target.

---

## 2. What the proposal asks

**Purpose.** Astral is a **locally-runnable webhost** (`docs/architecture-overview.md`
§4.3) that hosts pages and apps pushed to it by other suite tools and serves
them publicly and to the intranet. It is the suite's "wiki/publishing host":
documentation pushed as Provident graphs becomes Astral-hosted pages
(`docs/architecture-overview.md` §7).

**Scope.**
- Receive page/app pushes from other suite applications (Astrographer,
  Emerald) and serve hosted content under three deployment modes: own webhost,
  sideloaded combined app projected to Firmament, or tunnelling another
  locally-hosted web app (D-AST-01, D-AST-05, D-AST-06).
- Provide a page/app management surface (list, inspect, publish/unpublish,
  delete) reachable through both the GUI and MCP (D4), with security
  configuration in privileged operator-gated panes (D-AST-10).
- Serve **public viewers in three roles (D-AST-02):** guest (anonymous visitors,
  read-only public projection), authenticated non-guest viewers validated via
  required OAuth/OIDC connectors (non-guest content), and privileged users who
  can also view operator panes.
- Present owner-intended minimal formatting / stage-only public projection
  without the foundation four pane-placement zones (D-AST-04).
- Connect to a Firmament remote over the host bridge subsystem with generic
  targets to gain a **static web address** (D-AST-06).
- Support hybrid TLS: native TLS-at-host + trusted-proxy mode (D-AST-03).
- Participate in Solomon cross-instance search (`docs/integration-matrix.md`
  §3.2 #8).

**Design goals.**
- **Local-first (D2):** Astral must run fully self-hosted on an intranet with
  no cloud dependency for its core hosting function. The Firmament bridge is an
  optional, additive utility, never required for core function
  (`docs/decisions.md` D2, D2-CLARIFICATION).
- **Interconnection (D3):** Astral both gains (receives pushes, gains a public
  address) and provides (hosts pages, is searchable) utility when combined with
  other tools (`docs/decisions.md` D3).
- **MCP-GUI parity (D4, D-AST-10):** every non-security design feature is
  reachable through both the GUI and optionally exposable MCP endpoints;
  security configuration (bridge credentials, certificate lifecycle,
  encrypted-session configuration, later-phase cache enablement/keys) is
  GUI-only in privileged operator-gated panes via first-class tool metadata.
- **Foundation (D-AST-01):** Astral is a Provident modular app built on the
  Provident graph model (Layer 1) and Provident-Node, using approved foundation
  extensions (module/public HTTP serving, binary asset store, native TLS/ACME,
  OIDC/role viewer support, signed-bundle module sideload).

**What this contract does NOT cover.** Astral's own source, tests, or
implementation. The Firmament bridge's internal design (owned by Firmament's
contract) is referenced only at Astral's boundary. Emerald's and
Astrographer's push-side behavior is owned by their own contracts; this
contract pins Astral's receive-side contract.

---

## 3. Feasibility verdict

**Verdict: FEASIBLE — PLANNED, with one OPEN item that must resolve before
the contract is final.**

Astral is architecturally well-scoped and consistent with the ACTIVE decisions
and the 2026-12-23 rulings (D-AST-01…10). The local-first core (D2) is
straightforward: a Provident modular app on Provident-Node that hosts Provident
graphs and serves them over HTTP to an intranet and public audiences, with
guest/authenticated/privileged viewer roles and additive stage-only/minimal
public presentation. The interconnection edges are all PLANNED and their
mechanisms are already pinned in the matrix (`docs/integration-matrix.md` §3.2):
graph push (#2, #4), Firmament bridge (#3, #17), Solomon search (#8). The
Firmament data-flow and auth models are RESOLVED (FIRMAMENT-DATAFLOW:
tunnel/address-proxy preserving D2; offline fallback cache deferred phase 1;
FIRMAMENT-AUTH: mTLS + optional end-to-end encrypted session split from the
cache per D-AST-07/08) (`docs/decisions.md`). Firmament is an external service
outside Provident-Node; the local bridge client is a Provident-Node host bridge
subsystem/provider port with generic targets (D-AST-01/06).

**Feasibility risks / conditions:**
1. **Graph-push format is RESOLVED** (decision GRAPH-PUSH-FORMAT, refined by
   D-AST-09). The Provident graph push schema version, revision-authoritative
   ordering, idempotency precedence, and scoped authentication are pinned:
   `provident-graph/1` carries `(unitId, revision, contentHash)` and an honored
   `state` field (§4.2).
2. **MCP surface is OPEN** (`docs/pending.md` #2). D4 requires parity, but the
   exact MCP tool set is not enumerated. This contract enumerates a
   **PROVISIONAL** MCP surface (§4.5) to be reconciled when #2 resolves; D4
   carve-out enforcement uses first-class tool metadata and privileged
   operator-gated panes (D-AST-10).
3. **D4 carve-out scope is RESOLVED** (decisions D4-CARVEOUT-SCOPE, D-AST-10).
   The precise set of "security configuration features" blocked from MCP is the
   minimum set (Firmament auth, Augur broker creds, TLS/secret management) +
   per-tool additions. This contract pins the minimum set for Astral (§4.5) per
   the matrix §5 minimum (Firmament bridge auth/credentials, certificate
   lifecycle, encrypted-session configuration, later-phase cache
   enablement/keys, TLS/custom-domain management).
4. **Foundation extensions approved (D-AST-01).** Astral is a Provident modular
   app on Provident-Node. The capability ask is approved with foundation
   extensions: module/public HTTP serving, binary asset store, native
   TLS/ACME/SNI + trusted-proxy mode, OIDC/role viewer support, and
   signed-bundle module sideload. These extensions must be contracted in the
   Provident-Node design corpus before implementation.
5. **Dependency on Provident-SSR / Provident-Node.** Astral's feasibility rests
   on the Provident foundation (Layer 1) being able to render and serve pushed
   graphs. Provident-SSR is EXISTING; the hosting runtime is Provident-Node
   (browser shell/runtime; the earlier Provident-Electron base-template
   reference is superseded for this stack by D-AST-01). The push format must be
   compatible with the Provident graph model.

**Conclusion.** Astral is feasible as specified. The one OPEN item (MCP surface)
is a documentation/contract-resolution task, not an architectural blocker; the
PROVISIONAL MCP pins in this contract keep the TestWriter unblocked. The
foundation extensions in condition 4 are approved scope, not open decisions;
their detailed contracts remain to be drafted in the Provident-Node strata.

---

## 4. Behavior contract

This is the concrete contract a TestWriter can derive states and fail-states
from. Section numbering is referenced throughout the rest of this document.

### 4.1 The webhost model

Astral is a **host** of pages/apps. A **hosted unit** is a Provident graph
(rendered by Provident-SSR) plus its metadata. Astral's core function is to
receive, store, serve, and manage these units.

**Hosted-unit identity.** Each hosted unit has a stable **unit id** (a
string, unique within an Astral instance) and a **slug** (the URL path segment
under which it is served). The unit id is assigned by the pushing tool and is
the idempotency key for pushes (§4.2). The slug is either supplied by the
pushing tool or derived from the unit id.

**Hosted-unit states.** A hosted unit is in exactly one of:
- **DRAFT** — received but not yet published; not served to the network.
- **PUBLISHED** — served at its slug (guest public projection and/or
  authenticated non-guest view, per §4.1.1).
- **UNPUBLISHED** — previously published, now withdrawn; not served, but
  retained (re-publishable).
- **DELETED** — removed from the store; not recoverable through the normal
  surface.

**Serving.** A PUBLISHED unit is served over HTTP at `GET /<slug>`. A unit in
any other state returns a **page-not-found** response (§6.6). Serving is
local-first: it requires no Firmament connection (D2). The serving surface
reserves the route namespace used by Provident-Node and infrastructure paths
(`/mcp`, `/auth/*`, `/channel/*`, `/bootstrap/*`,
`/.well-known/acme-challenge/*`, `/_astral/*`, `/_operator/*`, and static asset
roots); units cannot claim reserved slugs `mcp`, `auth`, `channel`, `bootstrap`,
`.well-known`, `_astral`, `_operator` (§6.14). Asset serving follows the same
PUBLISHED gating and role model; uploaded executable assets (JS) are served only
under the public projection policy and must not execute with owner/operator
credentials (D-AST-02, §4.1.1). In the Provident-Node deployment `host-runtime`
owns the public listener/route class, Host/Origin/CSP, reserved namespace,
guest/authenticated gate and binary asset serving; Astral supplies unit
graphs/metadata/presentation through the declared
`PublicContentProviderPort`/`ContentAssetStorePort` seam
(`docs/specs/astral-revision-unit-contracts.md` §E). Public host/listener/port
is distinct from app/operator hosts (D-33/D-34).

**Hosted-unit metadata.** Each unit carries: unit id, slug, title, source tool
(which tool pushed it), push timestamp, **monotonic `revision`** (authoritative
ordering key, §4.2), current state, and a content hash (for change detection
and idempotency, §4.2).

#### 4.1.1 Viewer roles and public projection (D-AST-02, D-AST-04)

Astral serves three viewer roles:
- **Guest (anonymous visitor):** may view only the PUBLISHED **public
  projection** (stage-only / owner-selected minimal formatting, §4.1.2),
  read-only; no mutation, module/runtime capabilities, MCP, operator/admin
  access, or non-public records.
- **Authenticated non-guest viewer:** validated through the required
  OAuth/OIDC connectors in Provident-Node; may view non-guest content in
  addition to the public projection.
- **Privileged user (owner/operator):** may additionally view operator-gated
  panes for management and security configuration (D-AST-10).

Authentication is validated by OAuth/OIDC connectors; anonymous visitors are
treated as guests and never receive an authenticated session, CSRF authority,
or operator access. An unauthenticated request for non-guest content (hosted
units marked `visibility: 'authenticated'`; default `'public'`) is not served:
on the public host it returns a non-enumerating **404 page-not-found** (an
explicit auth redirect may replace this in a later phase, pinned to avoid
existence leaks); management/API surfaces refuse with auth semantics. Anonymous public
visitors receive an in-memory guest session with canonical public cookie
`provident_guest_session` (`public` origin; `SameSite=Lax; HttpOnly; Secure
under TLS; Path=/; no Domain`; Max-Age from `guest.sessionTtlMs`), read-only
`public-projection-read` scope, no mutation/module/runtime/MCP/operator
authority, and no durable profile state; refusals `guest-session-invalid`/
`guest-session-expired`/`guest-session-revoked`/`guest-session-refused`/
`guest-authority-forbidden` (`docs/specs/astral-revision-unit-contracts.md`
§E.1). Guest sessions are outside the closed DoorAuthority/CallerClass unions.
Privileged operator panes require operator origin/host, operator admin cookie
(`provident_operator_admin`, SameSite Strict), CSRF, fresh re-auth and
role/scope; they are never app-origin, public or MCP reachable.

#### 4.1.2 Public presentation contract (D-AST-04)

Public presentation is an **additive public projection**: the owner selects a
public presentation per unit (stage-only, or minimal owner-selected formatting
/ theme tokens), rendered without the foundation four pane-placement zones
(`top`/`left`/`stage`/`right`/`bottom`), pane chrome, tab strip, menus, or
workspace panes/zones. The projection excludes operator/security/admin DOM and
credential surfaces and reuses the sanitized render/CSP model. App/Electron
0.5.0 parity is untouched. A viewer-scoped realm layout record is recorded as a
**speculative future foundation-contract feature** (D-AST-04), not current
scope.

### 4.2 Provident-graph push ingestion

Astral receives page/app pushes as **Provident graphs** from Astrographer (#2)
and Emerald (#4) (`docs/integration-matrix.md` §3.2). The graph-push format is
**RESOLVED** (decision GRAPH-PUSH-FORMAT): the push payload is a Provident
graph serialized as JSON, versioned by a **schema version** field. **Canonical
schema version: `provident-graph/1`**, with mandatory idempotency `(unitId,
revision, contentHash)` and an honored `state` field.

**Push request contract (receive-side, D-AST-09).** A push is a request carrying:
- the **schema version** (must equal the supported version, else §6.1);
- the **unit id** (idempotency key);
- the **Provident graph** payload;
- the **state** (the pushed state — `PUBLISHED` or `DRAFT`; honored on create,
  §4.2);
- the **content hash** (SHA-256 of the canonical serialized graph; used for
  idempotency and change detection; carried or derived server-side);
- the **monotonic `revision`** (integer assigned by the pushing tool; the
  authoritative ordering key);
- optional **slug** and **title**;
- the **source tool** identifier.

**Idempotency and conflict precedence (canonical, decisions GRAPH-PUSH-FORMAT
and D-AST-09).** The **monotonic `revision`** is the authoritative ordering key
— not wall-clock last-modified. Precedence is pinned as:
- **Exact replay:** a push matching the current stored `(unitId, revision,
  contentHash)` is a no-op success without changing state or timestamps.
- **New unit id →** created with the pushed **`state`** (a pushed `PUBLISHED`
  unit is created `PUBLISHED` — auto-publish; a pushed `DRAFT` unit is created
  `DRAFT`).
- **Existing unit, different content hash, higher `revision` →** unit updated
  (graph replaced, revision becomes the pushed revision); state unchanged (a
  DRAFT stays DRAFT, a PUBLISHED stays PUBLISHED).
- **Existing unit, equal or lower `revision` (including same hash with a
  different revision) →** refused as stale (§6.3), unless it is the exact
  replay above.
- **Metadata-only change (slug/title):** requires a higher `revision` and
  bumps the stored revision; a metadata-only push carrying an equal/lower
  revision is stale.
- **Higher `revision` with the same content hash:** applies a supplied
  slug/title and bumps the revision (metadata-only update); with no metadata it
  advances the stored revision as a no-op (preserves the GAP-1 revision-advance
  behavior).
- **Content hash carried or derived:** the pusher may carry the content hash;
  ingestion derives it from the canonical key-sorted compact JSON graph when
  omitted (GAP-7).
Wall-clock timestamps are not trusted for ordering. Revision-gate resolution
(2026-12-23) refines GRAPH-PUSH-FORMAT/D-AST-09 and supersedes the old
same-hash-first IDEMPOTENCY-DISCRIMINATOR behavior for equal/lower revisions;
metadata updates bump revision and slug changes keep assets servable.

**Push authorization (D-AST-09).** A push must be authenticated as coming from
a known suite tool via **scoped suite service credentials** (agent/service
token or the bridge mTLS channel) over a declared authenticated ingestion route
or the `astral_push_graph` MCP tool. The exact credential provisioning is part
of the scoped service-auth contract; an unauthenticated or wrong-scope push is
rejected (§6.2).

### 4.3 Page/app management surface

The management surface lists, inspects, and mutates hosted units. It is
reachable through both the GUI and MCP (D4) — see §4.5 for the MCP mapping.

**Operations (each with a GUI and MCP form):**
- **List units** — return all hosted units with their metadata and state.
- **Get unit** — return a single unit's metadata and graph by unit id.
- **Publish unit** — transition a DRAFT or UNPUBLISHED unit to PUBLISHED
  (served at its slug). Publishing a PUBLISHED unit is a no-op success.
- **Unpublish unit** — transition a PUBLISHED unit to UNPUBLISHED (withdrawn
  from serving). Unpublishing a non-PUBLISHED unit is a no-op success.
- **Delete unit** — transition any unit to DELETED (removed from store).
  Deleting a DELETED unit is a no-op success.
- **Update metadata** — change a unit's slug/title (subject to slug-uniqueness,
  §6.4).

**State-transition validity.** The valid transitions are exactly:
DRAFT→PUBLISHED, DRAFT→DELETED, PUBLISHED→UNPUBLISHED, PUBLISHED→DELETED,
UNPUBLISHED→PUBLISHED, UNPUBLISHED→DELETED. Any other transition (e.g.
PUBLISHED→DRAFT) is invalid and rejected (§6.5).

**Slug uniqueness.** No two non-DELETED units may share a slug. A publish or
metadata update that would create a duplicate slug is rejected (§6.4).

### 4.4 The Firmament bridge (D-AST-01, D-AST-06, D-AST-07, D-AST-08)

Astral connects to a Firmament remote to gain a **static web address** linking
to the running local host (`docs/integration-matrix.md` §3.2 #3, #17).
Firmament is an **external service outside Provident-Node** (D-AST-01); the
local bridge client is a **Provident-Node host bridge subsystem/provider port**
(D-AST-06) with outbound dial, mTLS client identity, persistent connection,
state machine, keepalive/reconnect, and operator-origin GUI configuration.
Bridge targets are generic: `BridgeTarget = { targetId: string, kind:
("provident-app"|"local-web-app"), label?: string }`, replacing the previous
`astral|astrographer` enum (D-AST-06). Governed by two ACTIVE decisions:
- **FIRMAMENT-DATAFLOW (2026-08-31; cache phase policy refined by D-AST-08):**
  the bridge is a **tunnel/address-proxy** that preserves the D2 local-first
  guarantee — the remote endpoint forwards connections to the local host
  without storing or relaying the data. Phase 1 is live-or-fail; the optional
  offline fallback cache is deferred to a later phase (disabled by default,
  encrypted at rest, GUI-only enablement/keys, MCP read-only status).
- **FIRMAMENT-AUTH (2026-08-31; split/renamed by D-AST-07):** the bridge
  authenticates with **mutual TLS (mTLS)**; an optional **end-to-end encrypted
  session mode** (previously "mirroring mode") lets the Firmament host never
  view unencrypted web-app data (client generates a key-pair on initial access,
  passes the public key through an authenticated handoff to the portaled host,
  which sends data encrypted so only the client can read it).
- **TLS/proxy mode (D-AST-03):** Astral supports hybrid TLS — native TLS-at-host
  for direct hosting (ACME/Let's Encrypt, self-signed intranet, SNI/custom
  domain store) and trusted-proxy mode behind Firmament/an external proxy
  (peer-address allowlist, required `X-Forwarded-Proto: https`).

**Bridge states.** The bridge is in exactly one of:
- **DISCONNECTED** — no Firmament connection; Astral serves locally only.
- **CONNECTING** — a connection attempt is in progress.
- **CONNECTED** — the bridge is up; Astral has a static web address.
- **OFFLINE-CACHED** — later-phase only: the local instance is offline and the
  Firmament remote serves cached content (deferred in phase 1, D-AST-08).
- **FAILED** — the bridge could not be established or was torn down by an error
  (matches the Firmament bridge state model, `firmament.md` §4.1.3).

**BridgeStatus shape.** The bridge status is pinned to match the Firmament
contract (`firmament.md` §4.1.3, §4.5.1, revised per D-AST-06/07):
`BridgeStatus = { bridgeId, state: ("disconnected"|"connecting"|"connected"|
"offline-caching"|"failed"), target: BridgeTarget, staticAddress?: string,
encryptedSession: boolean }`. The wire shape has no `schemaVersion`;
`offline-caching` is unreachable in phase 1 (any cache request/transition
refuses `bridge-cache-unsupported`); `encryptedSession` is a boolean status seam
only with no key-lifecycle fields. The local bridge client/tunnel/mTLS/
keepalive/reconnect/static address is the Provident-Node host bridge subsystem
(`BridgePort` injected into Astral/MCP consumers); Astral implements only the
read-only status/config/operator-pane seam (`docs/specs/astral-revision-unit-contracts.md`
§H.2).

**Bridge operations.**
- **Connect** — establish the mTLS-authenticated bridge to a configured
  Firmament remote using a `BridgeTarget`; on success, Astral gains a static
  web address.
- **Disconnect** — tear down the bridge; Astral returns to local-only serving.
- **Status** — report the current bridge state, target, and, when CONNECTED,
  the static web address.
- **Static address** — report the current static web address (when CONNECTED).
  Provisioning is Firmament-side (`firmament.md` §4.4); Astral surfaces it
  read-only.
- **Offline cache (later phase only)** — read-only status/staleness. Cache
  enablement/keys are GUI-only security configuration (`firmament.md` §4.1.4,
  D-AST-08). Phase 1 reports unsupported/deferred.

**Bridge configuration is a security-configuration feature** and is **GUI-only
in privileged operator-gated panes** (D4 carve-out, `docs/integration-matrix.md`
§5, D-AST-10): bridge credentials, mTLS certificate lifecycle, end-to-end
encrypted-session configuration, and later-phase cache enablement/keys are
**not** exposed through MCP (§4.5, §6.7).

**Offline fallback cache (later phase only).** When enabled in the later phase,
the Firmament remote may serve cached content while the local instance is
offline; the cache is populated from PUBLISHED units and remains encrypted.
Cache invalidation and staleness semantics are owned by the Firmament contract.
Phase 1 has no cache and serves live-or-fail (D-AST-08).

### 4.5 MCP surface (D4)

D4 requires MCP-GUI parity for every non-security feature. The exact MCP surface
is OPEN (`docs/pending.md` #2). **PROVISIONAL MCP surface** (to be reconciled
when #2 resolves). Module tools use first-class `mcpExposed`/`guiOnly`/
`adminOnly` metadata enforced by MCP filtering (D-AST-10).

| MCP tool | Signature (provisional) | Maps to (§4.3) | Carve-out |
| --- | --- | --- | --- |
| `astral_list_units` | `() → Unit[]` | List units | — |
| `astral_get_unit` | `(unit_id: string) → Unit` | Get unit | — |
| `astral_publish_unit` | `(unit_id: string) → Unit` | Publish unit | — |
| `astral_unpublish_unit` | `(unit_id: string) → Unit` | Unpublish unit | — |
| `astral_delete_unit` | `(unit_id: string) → Unit` | Delete unit | — |
| `astral_update_metadata` | `(unit_id: string, slug?: string, title?: string) → Unit` | Update metadata | — |
| `astral_set_public_presentation` | `(unit_id: string, presentation) → Unit` | Public presentation (§4.1.2, D-AST-04) | — |
| `astral_get_public_presentation` | `(unit_id: string) → Presentation` | Public presentation (§4.1.2, D-AST-04) | — |
| `astral_push_graph` | `(schema_version, unit_id, graph, revision, state?, content_hash?, slug?, title?, source_tool) → Unit` | Push ingestion (§4.2, D-AST-09) | — |
| `astral_upload_asset` | `(unit_id, asset_path, content, content_type?) → Asset` | Static-asset store (§5.6) | — |
| `astral_list_assets` | `(unit_id: string) → Asset[]` | Static-asset store (§5.6) | — |
| `astral_set_site_config` | `(config) → SiteConfig` | Site-level home/nav (§5.7) | — |
| `astral_get_site_config` | `() → SiteConfig` | Site-level home/nav (§5.7) | — |
| `astral_get_public_status` | `() → PublicStatus` | Active domain + TLS status, read-only (§4.4) | — |
| `astral_bridge_status` | `() → BridgeStatus` | Bridge status (§4.4, D-AST-06/07) | — |

This 15-tool table is the unified provisional MCP surface, matching
`astral-mvp-design.md` §5.9; `astral_edit_graph` is removed (the editor feeds
`astral_push_graph`).

**Security-configuration carve-out (RESOLVED — decisions D4-CARVEOUT-SCOPE,
D-AST-10).** The following are **GUI-only in privileged operator-gated panes**
and have **no MCP tool**: bridge connect/disconnect configuration, bridge
credentials, mTLS certificate lifecycle, end-to-end encrypted-session key
handling, later-phase offline-cache enablement/keys, custom-domain config, and
TLS certificate management/ACME config. MCP exposes read-only status for
domain/TLS and bridge; tool-level `mcpExposed`/`guiOnly`/`adminOnly` metadata
enforces the D4 carve-out in registry/filtering.

**Parity rule.** Every non-security feature in §4.1–§4.4 has a GUI form and an
MCP form. A feature reachable through only one surface is a D4 violation and a
review finding (`docs/integration-matrix.md` §5).

---

## 5. Integration contract

Each of Astral's directed edges from `docs/integration-matrix.md` §3.2, with
mechanism and value. Direction is as recorded in the matrix.

### 5.1 #2 — Astrographer → Astral (data, `GRAPH`, PLANNED)

**Mechanism.** Astrographer pushes documentation as Provident graphs to Astral
for automatic wiki hosting and publishing. Astral's receive-side contract is
§4.2 (push ingestion). The push format is the canonical `provident-graph/1`
contract (decision GRAPH-PUSH-FORMAT, §4.2).

**Value.** Astrographer's documents become Astral-hosted pages
(`docs/architecture-overview.md` §7). Astral gains content; Astrographer gains
automatic wiki hosting/publishing.

**Parity.** Publish/push UI on the GUI; publish MCP tool on the MCP surface
(`docs/integration-matrix.md` §5). No carve-out on this edge.

### 5.2 #3 — Astral → Firmament (data, `BRIDGE`, PLANNED)

**Mechanism.** Astral's Provident-Node host bridge subsystem connects to a
Firmament remote to gain a static web address linking to the running local host
using a generic `BridgeTarget` (D-AST-06). Astral's side is §4.4 (the Firmament
bridge). Governed by FIRMAMENT-DATAFLOW (tunnel/address-proxy; offline cache
deferred phase 1, later phase opt-in/encrypted/GUI-only) and FIRMAMENT-AUTH
(mTLS, optional end-to-end encrypted session; split per D-AST-07)
(`docs/decisions.md`).

**Value.** A local, intranet-internal host (D2) gains a reachable remote
presence — a static web address — without storing/relaying data through the
remote (`docs/integration-matrix.md` §4.2 Firmament). Astral's own webhost also
works directly with hybrid native TLS / trusted-proxy mode (D-AST-03).

**Parity.** Bridge status + static-address management on the GUI; bridge status
MCP tool on the MCP surface. **Carve-out:** bridge credentials, certificate
lifecycle, encrypted-session config, and later-phase cache enablement/keys are
GUI-only in privileged operator-gated panes (`docs/integration-matrix.md` §5,
§4.5, D-AST-10).

### 5.3 #4 — Emerald → Astral (data, `GRAPH` / `MCP`, PLANNED)

**Mechanism.** Emerald connects to an existing Astral instance to export new
pages or manage existing ones. Emerald is Astral's design studio
(`docs/architecture-overview.md` §4.3, §7). Astral's receive-side is §4.2 (push
ingestion) and §4.3 (management surface). The push may travel as a graph push
(`GRAPH`) or through the MCP surface (`MCP`).

**Value.** Emerald provides a design studio for Astral-hosted pages/apps; Astral
gains a rich authoring path. Emerald gains a hosting/publishing target.

**Parity.** Page export/manage UI on the GUI; export/manage MCP tools on the
MCP surface. No carve-out on this edge (`docs/integration-matrix.md` §5).

### 5.4a SEO (local additive serving feature — resolved)
Public serving exposes `GET /robots.txt` and `GET /sitemap.xml` plus sanitized
unit-page SEO metadata (`<meta name="description">`, optional canonical link)
for PUBLISHED public units only; see `astral-mvp-design.md` §8.2 and
`docs/specs/unit-l-seo-greens.md`. This is an Astral-local additive feature
with no foundation dependency; remaining deferred product features are listed in
`astral-mvp-design.md` §4/§8.

### 5.4 #8 — Solomon ↔ Astral (search, `SOLOMON`, PLANNED; DEFERRED in the minimal pass)

**Mechanism.** Solomon links and searches across Astral instances
(`docs/integration-matrix.md` §3.2 #8). Astral's PUBLISHED units are indexed
for cross-instance search. Peer auth starts with a suite-internal identity +
intranet-only/single-instance mode (SOLOMON-TRUST-PHASING,
`docs/decisions.md`). **Deferred in the minimal pass** (`astral-mvp-design.md`
§6.4).

**Value.** Astral's hosted content becomes part of a searchable whole across
instances — cross-instance discovery no single local tool can provide alone
(`docs/integration-matrix.md` §4.2 Solomon).

**Parity.** Peer-network/search UI on the GUI; search MCP tool on the MCP
surface. **Carve-out:** peer auth is GUI-only (`docs/integration-matrix.md`
§5).

### 5.5 #17 — Firmament → Astral (data, `BRIDGE`, PLANNED)

**Mechanism.** The secure bridge to the local Astral instance
(`docs/integration-matrix.md` §3.2 #17). This is the reverse direction of #3:
Firmament forwards connections to the local Astral host. Governed by the same
decisions as §5.2 (FIRMAMENT-DATAFLOW, FIRMAMENT-AUTH, D-AST-06/07/08).

**Value.** Remote users reach the local wiki/public projection through the
Firmament-provided address (`docs/integration-matrix.md` §6.2). The
tunnel/address-proxy model preserves the D2 local-first guarantee. The generic
`local-web-app` target allows tunnelling another locally-hosted web app
(D-AST-06).

**Parity.** Same as §5.2: bridge status on both surfaces; bridge credentials/
certificate lifecycle/encrypted-session config GUI-only.

### 5.6 Edge summary

| Edge | Direction | Mechanism | Astral's side | Carve-out |
| --- | --- | --- | --- | --- |
| #2 | Astrographer→Astral | `GRAPH` | §4.2 push ingestion | — |
| #3 | Astral→Firmament | `BRIDGE` | §4.4 host bridge subsystem, generic targets | bridge creds/certs/encrypted-session GUI-only |
| #4 | Emerald→Astral | `GRAPH`/`MCP` | §4.2, §4.3 | — |
| #8 | Solomon↔Astral | `SOLOMON` | PUBLISHED units indexed | peer auth GUI-only |
| #17 | Firmament→Astral | `BRIDGE` | §4.4 host bridge subsystem | bridge creds/certs/encrypted-session GUI-only |

### 5.7 Augur fan-out (edges #5/#6) — DEFERRED in the minimal pass

**Deferred in the minimal pass**: Astral does not publish/consume events
through Augur in the minimal scope (`astral-mvp-design.md` §6.5). The baseline
contract below is retained for the full contract. Astral publishes
`astral.unit.published`, `astral.unit.updated`, `astral.unit.unpublished`, and
`astral.unit.deleted` events; it subscribes to `emerald.document.edited`
(Emerald edits Astral-hosted pages, edge #4) and `astrographer.document.published`
(Astrographer pushes documentation, edge #2). The exact event schema is owned by
the Augur contract (FLAG F2, §7.2).

---

## 6. Fail-states

Every documented fail-state, with the condition and the resulting behavior. A
TestWriter can derive a test per row.

### 6.1 Unsupported schema version
**Condition:** a push carries a schema version other than the supported
`provident-graph/1` (§4.2).
**Result:** push rejected; no unit created or modified; error returned to the
pusher.

### 6.2 Unauthenticated / unauthorized push
**Condition:** a push is not authenticated as coming from a known suite tool
with the required scope (§4.2, D-AST-09).
**Result:** push rejected; no unit created or modified; error returned.

### 6.3 Stale push (monotonic `revision`)
**Condition:** a push carries a `revision` lower than or equal to the stored
unit's, unless it is an exact replay of the current `(unitId, revision,
contentHash)` (§4.2, D-AST-09).
**Result:** push rejected; stored unit unchanged; error returned. Wall-clock
timestamps are not trusted for ordering.

### 6.4 Duplicate slug
**Condition:** a publish or metadata update would give a non-DELETED unit a slug
already held by another non-DELETED unit (§4.3).
**Result:** operation rejected; no state change; error returned.

### 6.5 Invalid state transition
**Condition:** an operation requests a transition outside the valid set
DRAFT→PUBLISHED, DRAFT→DELETED, PUBLISHED→UNPUBLISHED, PUBLISHED→DELETED,
UNPUBLISHED→PUBLISHED, UNPUBLISHED→DELETED (§4.3).
**Result:** operation rejected; no state change; error returned.

### 6.6 Page not found
**Condition:** a `GET /<slug>` request targets a slug with no PUBLISHED unit
(unit is DRAFT, UNPUBLISHED, DELETED, or absent) (§4.1).
**Result:** HTTP 404 (page-not-found) response.

### 6.7 MCP access to security configuration
**Condition:** an MCP call attempts to reach a security-configuration feature
(bridge connect/disconnect config, bridge credentials, mTLS certificate
lifecycle, encrypted-session key handling, later-phase cache enablement/keys,
custom-domain config, TLS/ACME config) (§4.5).
**Result:** the tool is marked non-exposed (`mcpExposed:false`/`guiOnly`),
omitted from `tools/list`, and a direct call returns the same non-enumerating
`tool-unknown` as an unknown/disabled/withdrawn tool (D-AST-10, Provident-Node
D-40 follow-up; supersedes "not available via MCP" enumeration wording). This is
the D4 carve-out, not a defect.

### 6.8 Bridge offline / static address unavailable
**Condition:** the Firmament bridge is DISCONNECTED or CONNECTING (§4.4), or the
Firmament remote is unreachable.
**Result:** no static web address is available; Astral continues to serve
locally (D2 preserved). Bridge status reports the non-CONNECTED state. Phase 1
has no offline cache (D-AST-08); later phase may serve cached content marked
potentially stale when enabled (§4.4).

### 6.9 Bridge authentication failure
**Condition:** the mTLS handshake with the Firmament remote fails (§4.4,
FIRMAMENT-AUTH).
**Result:** bridge does not reach CONNECTED; status reports the failure; no
static web address is granted; local serving unaffected.

### 6.10 Push to a DELETED unit id
**Condition:** a push targets a unit id that is in DELETED state (§4.1).
**Result:** the push is rejected with an error; the DELETED unit is not
resurrected. (Finalized in Unit A — `DeletedUnitPushError`.)

### 6.11 Malformed graph payload
**Condition:** a push carries a Provident graph that fails schema validation
(§4.2).
**Result:** push rejected; no unit created or modified; error returned.

### 6.12 Unknown unit id on management operation
**Condition:** a get/publish/unpublish/delete/update-metadata operation targets
a unit id that does not exist (§4.3).
**Result:** operation rejected; error returned; no state change.

### 6.13 Viewer authentication / role refusal (D-AST-02)
**Condition:** a guest/anonymous viewer requests non-guest content or any
mutation/operator surface; an authenticated viewer lacks scope for a privileged
operator pane; OAuth/OIDC validation fails.
**Result:** guest is limited to the read-only public projection; non-guest
content requires a valid OAuth/OIDC-authenticated session (public host returns
non-enumerating 404 for authenticated-only units; other surfaces refuse with
auth semantics); privileged panes are refused without sufficient privilege; no
state mutation; no session/CSRF/operator authority leaks.

### 6.14 Reserved route/slug refusal (D-AST-02)
**Condition:** a slug or asset path collides with a reserved route namespace
(`/mcp`, `/auth/*`, `/channel/*`, `/bootstrap/*`,
`/.well-known/acme-challenge/*`, `/_astral/*`, `/_operator/*`, static asset
roots; single-segment reserved slugs `mcp`, `auth`, `channel`, `bootstrap`,
`.well-known`, `_astral`, `_operator`) or attempts path traversal/oversize.
**Result:** slug/publish/asset operation or request rejected
(`public-slug-refused`/`public-route-reserved` semantics); nothing served or
written outside the namespace; 404/refusal as appropriate.

### 6.15 Invalid public presentation (D-AST-04)
**Condition:** an owner sets an unsupported public presentation/template or a
presentation that references disallowed surfaces (operator/admin/credential
DOM, raw unsanitized markup).
**Result:** operation rejected; prior presentation retained; no state change.

### 6.16 Invalid/unsigned module sideload bundle (D-AST-05)
**Condition:** a runtime sideload install/update supplies a missing, malformed,
untrusted, or signature/digest-mismatched bundle, or violates the per-app
ownership namespace.
**Result:** install/update rejected; no module activated; error logged; existing
modules unaffected.

### 6.17 TLS / domain status unavailable (D-AST-03)
**Condition:** the active domain or TLS status cannot be determined (no cert
issued, cert expired, domain not configured, ACME renewal failed).
**Result:** read-only status reports unavailable/error; public-serving path may
be unavailable until configured in the GUI-only operator pane; no silent
plaintext fallback (`tls:true` without real TLS refused).

---

## 7. Gaps + costs-benefits

The OPEN top-level questions that block finalization of this contract, and the
cost/benefit of resolving each. Rulings D-AST-01…10 (2026-12-23) resolve several
previously open architectural items; remaining implementation-contract details
are noted inline.

### 7.1 Graph-push format — RESOLVED (decisions GRAPH-PUSH-FORMAT, D-AST-09)
**Status.** The Provident graph push format between Astrographer/Astral/Emerald
is pinned: `provident-graph/1` is the canonical contract with revision-authoritative
ordering, idempotency precedence `(unitId, revision, contentHash)`, an honored
`state` field, and scoped authenticated ingestion (§4.2). This resolves
`docs/pending.md` #9.
**Remaining work.** Finalize the DELETED-unit push semantics (§6.10) in the
Astral contract; coordinate the canonical serialization across the
Astrographer, Astral, and Emerald contracts; provision scoped service
credentials in the security-auth contract.
**Benefit.** Finalizes §4.2 and §6.3; unblocks the push-side contracts of
Astrographer (#2) and Emerald (#4); enables Cordis compliance verification.

### 7.2 MCP surface (`docs/pending.md` #2)
**Gap.** The exact MCP tool set per tool is not enumerated. This contract pins a
PROVISIONAL MCP surface (§4.5) for D4 parity.
**Cost of resolving.** Enumerating the final MCP tool set and signatures across
all tools; reconciling the provisional names in §4.5.
**Benefit.** Makes D4 parity verifiable; lets a TestWriter derive the MCP
fail-states (§6.7) and the parity rule (§4.5) against a stable surface.
**Mechanism ruling (D-AST-10):** module tools carry first-class
`mcpExposed`/`guiOnly`/`adminOnly` metadata; security config lives in
privileged operator-gated panes via a generic operator-origin admin route/panel
contract; default MCP wires `modulePort`.

### 7.3 D4 security-configuration carve-out scope — RESOLVED (decisions
D4-CARVEOUT-SCOPE, D-AST-10)
**Status.** The precise set of "security configuration features" blocked from MCP
is the minimum set (Firmament auth, Augur broker creds, TLS/secret management) +
per-tool additions. This contract pins the minimum set for Astral
(bridge connect/disconnect config, bridge credentials, mTLS certificate
lifecycle, encrypted-session key handling, later-phase cache enablement/keys,
custom-domain config, TLS/ACME config) (§4.5). This resolves `docs/pending.md`
#10.
**Remaining work.** Confirm the Astral-specific set is consistent with the
matrix §5 minimum; implement tool-metadata enforcement and privileged operator
panes in Provident-Node.
**Benefit.** Removes ambiguity about which features are legitimately GUI-only
(§6.7); prevents false D4-violation findings; finalizes the bridge
configuration boundary (§4.4).

### 7.4 Viewer roles, public projection, TLS, and deployment modes — RESOLVED (D-AST-01…04)

- **Viewer roles/auth (D-AST-02):** guests (anonymous) view only the PUBLISHED
  public projection read-only; authenticated non-guest viewers validate through
  required OAuth/OIDC connectors; privileged users see operator panes.
- **Public presentation (D-AST-04):** additive stage-only/minimal projection
  now; viewer-scoped realm layout is speculative/spec deferred.
- **TLS/domains (D-AST-03):** hybrid native TLS-at-host (ACME/self-signed/SNI)
  plus trusted-proxy mode behind Firmament, with peer allowlist and required
  `X-Forwarded-Proto: https`.
- **Deployment modes (D-AST-01, D-AST-05, D-AST-06):** own webhost; sideloaded
  combined app via runtime signed-bundle install; host bridge subsystem with
  generic targets tunnelling another locally-hosted web app.
- **Remaining work:** draft the Provident-Node foundation extension contracts
  (module/public serving, binary asset store, native TLS/ACME, OIDC/role
  viewer support, signed-bundle sideload, host bridge subsystem).

### 7.5 Other deferred items (not blocking this contract)
- **Enterprise-broker mapping** — **RESOLVED** (decision BROKER-MAPPING:
  topic-per-channel mapping, Augur is the translation boundary). It is owned by
  the Augur contract and does not affect Astral's core contract.
- **Offline fallback cache** — deferred in phase 1 (D-AST-08); later-phase
  policy option 1 (disabled by default, encrypted at rest, GUI-only
  enablement/keys, MCP read-only status). Staleness semantics owned by the
  Firmament contract.
- **End-to-end encrypted session key lifecycle** — separate contract (D-AST-07);
  key rotation/revocation/handoff/recovery remains an open design item in
  `firmament.md` §7.4.

---

## 8. Cross-reference index

- Component registry: `docs/architecture-overview.md` §4.3 (Astral), §4.1 (Provident-Node/Provident-Electron).
- Layering: `docs/architecture-overview.md` §5.1–5.2 (Astral in Layer 2, on Layer 1).
- Cross-cutting principles: `docs/architecture-overview.md` §6 (D1–D4).
- Integration summary: `docs/architecture-overview.md` §7 (Astrographer→Astral, Emerald→Astral, Astral→Firmament).
- Open questions: `docs/architecture-overview.md` §8; `docs/integration-matrix.md` §7; `docs/pending.md` #2.
- Directed edges: `docs/integration-matrix.md` §3.2 #2/#3/#4/#8/#17.
- Interconnection design: `docs/integration-matrix.md` §4.2 (Firmament, Solomon).
- MCP-GUI parity + carve-out: `docs/integration-matrix.md` §5.
- Flow examples: `docs/integration-matrix.md` §6.1 (dependency-package wiki), §6.2 (local wiki gains a public address), §6.3 (cross-instance search).
- Decisions: `docs/decisions.md` FIRMAMENT-AUTH, FIRMAMENT-DATAFLOW, D2-CLARIFICATION, D4, SOLOMON-TRUST-PHASING, GRAPH-PUSH-FORMAT, D4-CARVEOUT-SCOPE, D-AST-01…10.
- Specification review: Astral–Firmament stack review + rulings (2026-12-23), summary in `docs/decisions.md` D-AST-01…10 and `docs/specs/astral-mvp-design.md`.
