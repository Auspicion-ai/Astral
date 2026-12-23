# L1 — Astral–Firmament foundation extensions

<!-- canonical-contract:begin -->
> **Canonical contract source:** Refusal, LIMITS, cookie, core-record, fault-point, provider-port, and ProfileLayout censuses are single-sourced in `strata/canonical/` (generated view: `strata/canonical/generated/contracts.md`). Inline copies must match those files; run `node strata/tools/docs-lint.mjs` after edits.
<!-- canonical-contract:end -->

- **Layer:** L1 · **Status:** PLAN ONLY (design-phase scoping; no code; D-33…D-40 and follow-up rulings 2026-12-23) · **Date:** 2026-12-23
- **Purpose:** Scope the approved Provident-Node foundation extensions required to host the Astral–Firmament stack as ruled in `/home/rarasey/Projects/Suite-Design/docs/decisions.md` (D-AST-01…10, 2026-12-23) and specified in `/home/rarasey/Projects/Suite-Design/docs/specs/{astral.md,astral-mvp-design.md,firmament.md}`.
- **Relationship to existing corpus:** `implementation-plan.md`, `module-map.md`, canonical JSON, and each L2/L3 contract remain the authority for current Provident-Node behavior. This document records the inherited rulings, the affected component roster, dependency waves, and the new Provident-Node decisions that require user ruling before L2/L3 authoring. It does not change any L2/L3 contract by itself.
- **Authority note:** The user rulings in Suite-Design `docs/decisions.md` are binding inputs. This document does not reopen them. New local choices D-33…D-40 in §5 and their follow-up rulings (§7) were ruled by the user on 2026-12-23 (see §5, §7, and `reviews/astral-firmament-rulings.md`).

## 1. Inherited rulings (inputs; not reopened)

| Suite-Design ruling | Constraint on Provident-Node |
|---|---|
| D-AST-01 | Firmament is an external service outside Provident-Node; Astral is a Provident modular app on Provident-Node. Foundation extensions are approved: module/public HTTP serving, binary asset store, native TLS/ACME/SNI + trusted-proxy mode, OIDC/role viewer support, signed-bundle module sideload. |
| D-AST-02 | Anonymous visitors are guests; guests get read-only access to the PUBLISHED public projection only. Authenticated non-guest viewers validate through required OAuth/OIDC connectors. Privileged users may see operator panes. Security config lives in privileged operator-gated panes. |
| D-AST-03 | Astral supports hybrid TLS: native TLS-at-host (ACME/Let's Encrypt, self-signed intranet, SNI/custom-domain cert store) and a trusted-proxy mode behind Firmament/external proxy with a peer-address allowlist and required forwarded HTTPS proto. The current `tls:true` plaintext false-assurance path must be fixed. |
| D-AST-04 | Public presentation is an additive stage-only/minimal owner-selected projection rendered without the foundation four pane-placement zones (`top`/`left`/`stage`/`right`/`bottom`), pane chrome, tab strip, menus, or workspace panes/zones. App/Electron 0.5.0 parity is untouched. Viewer-scoped realm layout is speculative and out of current scope. |
| D-AST-05 | Runtime signed-bundle module sideload: operator-origin or local-stdio installer accepting a packaged bundle from local path/tarball, verified by digest/signature trust, persisted under `module-artifacts/` with per-app ownership namespace, controlled enable/disable, combined descriptor/assembly identity. Modules remain trusted/no-sandbox code. |
| D-AST-06 | Host bridge subsystem/provider port in Provident-Node (outbound dial, mTLS, persistent connection, state machine, keepalive/reconnect, static address, operator-origin GUI config); Firmament server remains external. Generic `BridgeTarget` descriptors (`provident-app` or `local-web-app`) replace the fixed `astral|astrographer` enum. |
| D-AST-07 | Split the end-to-end encrypted session contract from the offline fallback cache. Encrypted session key lifecycle/handoff/recovery remains an open design item in `firmament.md` §7.4; it is not part of the approved phase-1 foundation scope beyond leaving a clean extension seam. |
| D-AST-08 | Phase 1 has no offline cache (live-or-fail tunnel). Later-phase cache policy is option 1: disabled by default, encrypted at rest, GUI-only enablement/keys, MCP read-only status/staleness. Cache contract is deferred; do not add cache storage in phase-1 foundation contracts. |
| D-AST-09 | Revision-authoritative scoped push ingestion: declared authenticated route + MCP push tool using scoped suite service credentials or bridge mTLS; exact replay no-op, higher-revision different-hash update, equal/lower revision stale refusal, metadata-only change requires higher revision. MCP signature carries or derives `state` and content hash. |
| D-AST-10 | D4 carve-out enforced by first-class module-tool metadata (`mcpExposed`, `guiOnly`, `adminOnly`) in MCP filtering plus privileged operator-gated panes via a generic operator-origin admin route/panel contract; default MCP composition wires `modulePort`. |

## 2. Capability deltas by subdivision

| Subdivision | Required delta (design only) | Depends on decisions |
|---|---|---|
| `shared-contracts` | Pure host config/path/port/origin/bridge/lock/log contracts for public surface, native TLS + trusted-proxy, OIDC/role viewer policy, signed-bundle manifest schema, generic `BridgeTarget`, bridge state, D4 tool metadata schema, new refusal/limit/provider-port/ProfileLayout census rows. | D-33, D-34, D-35, D-37, D-38, D-39, D-40 |
| `host-runtime` | Public serving/composition wiring; real TLS listener + trusted-proxy peer allowlist; per-listener bind separation; host bridge subsystem composition; public projection hosting; route/slug namespace; D4 operator admin route/panel registration; default MCP `modulePort` wiring. | D-33, D-34, D-36, D-39, D-40 |
| `security-auth` | Required OAuth/OIDC connector validation; extend existing built-in guest role with in-memory guest sessions + canonical public guest cookie + read-only public-projection scope (D-35 follow-up); authenticated non-guest and privileged operator-pane authorization; certificate/secret custody references in vault; trusted-proxy validation; admin route/panel registry authority. | D-34, D-35, D-36, D-40 |
| `content-store` (new subdivision) | New host-managed binary content/asset/presentation store root in ProfileLayout + `ContentAssetStorePort` implementation; content-type metadata, bounds, path jail, atomic writes, event-tracked file access, reconstruction; public serving integration; no phase-1 cache storage. | D-37 follow-up |
| `module-system` | Signed-bundle admission/verification (Ed25519 trust); per-app ownership namespace; combined descriptor/assembly; new declared `content`/`publication` module door/capability (amends D-24 MainHalfCtx exact 10 keys to 11) mediated via `PublicContentProviderPort`/`ContentAssetStorePort`; tool metadata (`mcpExposed`/`guiOnly`/`adminOnly`, legacy defaults); `modulesDir` vs module-storage separation. | D-33, D-38, D-40, follow-ups |
| `module-storage` | Unchanged text-only v1 contract (D-12); binary content/asset store is the new `content-store` subdivision (D-37 follow-up); no phase-1 cache storage. | D-37 follow-up |
| `packaging` | Combined-app assembly with per-app module ownership/digest; trust-store/build artifact updates; no runtime install bypass of operator/stdio boundary. | D-38 |
| `realm-channel` / `realm-runtime` / `browser-shell-ui` / `realm-store-records` / `foundation-modules` | Public projection renderer/entry (no foundation four-zone chrome; no operator/credential DOM); viewer-role boot behavior (guest public read path, authenticated non-guest, privileged panes); OAuth/OIDC redirect/validation wiring; viewer-scoped layout remains out of scope. | D-33, D-35, D-36, D-40 |
| `mcp-surface` | Per-tool exposure metadata filtering; default `modulePort` wiring; Astral/Firmament provisional tool shapes consistent with Suite-Design specs; carve-out enforcement. | D-40 |
| `event-journal` / `profile-store` | Profile layout/content roots for hosted units/assets; event-tracked access/reconstruction for new content store; no phase-1 cache. | D-37 |
| `oracle-harness` | Additive public-surface and viewer-role cases; preserve 0.5.0 baseline parity for app/Electron chrome; public presentation is an additive projection, not a re-baseline of the four-zone app UI. | D-36 |

## 3. Component roster, dependency waves, and delegation map

Per the design-phase operating rules, one independent subagent authors each component's L2/L3 deltas; the coordinator owns L1/canonical/tools integration. No subagent authors more than one component. Reviewers are independent read-only agents.

| Wave | Components (one subagent each) | Inputs | Output |
|---|---|---|---|
| 0 (coordinator) | canonical census owner + L1 | `strata/canonical/*.json`, rulings, this document, §7 follow-ups | Canonical additions (refusal/limit/cookie/record/provider-port/ProfileLayout/fault-point) and generated views; docs-generate + docs-lint clean; module-map/content-store subdivision row. |
| 1 | `shared-contracts` | Wave-0 canonical + rulings + D-33…D-40 + §7 follow-ups | Updated `interface.md`, `detailed-plan.md`, `integration-cases.md`, L3 docs. |
| 2 (parallel after Wave 1) | `profile-store`, `content-store` (new), `security-auth`, `module-system`, `module-storage`, `packaging` | Wave-1 shared contracts + Suite-Design specs | Component L2/L3 deltas; dependency/consumer tables. |
| 3 (parallel after Wave 2) | `host-runtime`, `realm-channel`, `realm-runtime`, `realm-store-records`, `browser-shell-ui`, `foundation-modules`, `mcp-surface`, `event-journal` | Wave-1/2 contracts + Suite-Design specs | Component L2/L3 deltas; integration cases; attack-surface mappings. |
| 4 | `oracle-harness` + cross-doc/adversarial review | All component deltas | Oracle/exception deltas; review findings; dispositions; freeze gate. |

Delegation-map rows (component → subagent → output → wave → reviewer) are recorded in the coordinator review record when each wave is launched. `content-store` is a new subdivision (#19) added to `module-map.md`; one subagent authors its L2/L3 docs only after Wave-0 canonical and Wave-1 `shared-contracts` are ready.

## 4. Open verification gates

- `node strata/tools/docs-generate.mjs` then `node strata/tools/docs-lint.mjs` exit 0 with 0 errors.
- No implementation code; design corpus only until freeze.
- Every new malformed/invalid input has asserted refusal, structured log assertion, and no-mutation/no-throw checks.
- New refusals/limits/cookies/provider ports/ProfileLayout entries exist only in canonical source, not hand-copied prose.
- Independent read-only adversarial review per component and cross-document review; no author reviews own component.
- 0.5.0 app/Electron parity untouched; new public projection is additive and exception-registered where needed.
- Viewer roles: guest public projection read-only; authenticated non-guest via OIDC/OAuth; privileged operator panes; no guest capabilities/MCP/operator access.

## 5. New Provident-Node decisions (RULED 2026-12-23)

All eight decisions were ruled by the user on 2026-12-23. Each entry keeps the option record, marks the accepted option, and records consequences/affected surfaces. No L2/L3 authoring may reopen these choices; subagents that find a cross-component contradiction must report it to the coordinator rather than invent a new architecture.

### D-33 — Public serving surface ownership inside Provident-Node

**Ruling:** RULED — **Option A (Host-owned public web surface + declared module content-provider port)**.

**Problem.** Astral is a Provident modular app (D-AST-01) but Provident-Node currently serves only manifest-declared app/operator assets and fixed routes; modules have no HTTP route capability. Public serving must coexist with loopback-first authenticated app/operator origins (D-05) and the D-AST-02 viewer model.

- **Option A (ACCEPTED): Host-owned public web surface + declared module content-provider port.** `host-runtime` owns the public listener/route class, Host/Origin/CSP policy, reserved route/slug namespace, guest/authenticated gate, and binary asset serving; Astral modules register/public unit graphs, metadata, and presentation config through a narrow declared provider port. Keeps route/auth/CSP enforcement in one host authority.
- **Option B (not accepted): Module-declared HTTP route capability.** Extend module manifest/capability and `MainHalfCtx` with declared HTTP routes; modules run handlers in-process while host applies route/security policy.
- **Option C (not accepted): Astral-owned HTTP(S) listener inside the app process.** Astral module runs its own listener; Provident-Node provides lifecycle/config/storage/credential hooks and route discovery.

**Consequences:** `host-runtime` gains a distinct public surface/route class and declared module content-provider port; Host/Origin/CSP/route-namespace/guest-auth enforcement stays in host authority; Astral provides unit graphs/metadata/presentation via provider port. Requires new provider-port/canonical entries and public CORS/Host policy extension for allowlisted public hostnames while keeping app/operator origins authenticated.

**Affected surfaces:** `shared-contracts`, `host-runtime`, `security-auth`, `module-system`, `module-storage`, `packaging`, `browser-shell-ui`.

### D-34 — Native TLS/ACME/SNI and certificate lifecycle ownership

**Ruling:** RULED — **Option A (`host-runtime` owns TLS, ACME, SNI map, and trusted-proxy policy)**.

**Problem.** D-AST-03 requires native TLS-at-host plus trusted-proxy mode, while Provident-Node has only a boolean `tls` flag over `node:http` and no cert/ACME/SNI/mTLS lifecycle.

- **Option A (ACCEPTED): `host-runtime` owns TLS, ACME, SNI map, and trusted-proxy policy.** Real `node:https` listener with cert/key/ACME config in privileged operator panes, certificate refs in vault/security root, per-domain SNI, HSTS/HTTP→HTTPS behavior, peer-address allowlist + required forwarded HTTPS proto for proxy mode, separate bind per listener. Fixes the plaintext false-assurance path.
- **Option B (not accepted): host exposes TLS provider ports; Astral module manages ACME/certs/listener.**
- **Option C (not accepted): external proxy only for Provident-Node; Astral native TLS lives outside the host.**

**Consequences:** `host-runtime` listener/config/network-policy/surface-policy gain real TLS termination, ACME/self-signed/SNI, trusted-proxy allowlist with required forwarded HTTPS proto, per-listener bind separation, HTTP→HTTPS/HSTS policy, and refusal of `tls:true` without a real TLS listener; certificate/key refs resolve via `security-auth` vault; operator panes expose cert/domain config (GUI-only).

**Affected surfaces:** `shared-contracts`, `host-runtime`, `security-auth` (vault/cert refs), canonical census, operator panes, packaging, tests.

### D-35 — Guest/authenticated/privileged viewer role model and OAuth/OIDC requirement

**Ruling:** RULED — **Option B (Guest sessions with a limited read-only authority class)**.

**Problem.** D-AST-02 defines guest, authenticated non-guest, and privileged viewers; Provident-Node currently refuses guest at realm channel hello, has `allowGuest` default false, and first-boot/remote auth supports local/OIDC/SSO paths without a required viewer-role contract.

- **Option A (not accepted): Stateless guest public read + OIDC-authenticated non-guest + privileged operator roles.**
- **Option B (ACCEPTED): Guest sessions with a limited read-only authority class.** Issue a guest session token/cookie and a read-only authority arm for public reads. More uniform with existing channel/session machinery; requires guest session lifecycle/storage/rotation and a closed read-only authority class, with no mutations, module/runtime capabilities, MCP, operator/admin, or non-public records for guests.
- **Option C (not accepted): OIDC-only viewers (no anonymous guest content).**

**Consequences:** `security-auth` adds a guest session/token/cookie (canonical cookie/limit/record census additions), guest-session validation/lifecycle (TTL, rotation/revocation, rate limits), and a read-only guest authority arm; `realm-channel`/`realm-runtime`/`browser-shell-ui` accept the guest read-only arm for the public projection without granting module/runtime/operator authority; authenticated non-guest viewers validate via required OAuth/OIDC connectors; privileged panes stay role/scope + admin-origin + CSRF + fresh re-auth. Guest public path must never accept MCP or mutation calls. Any guest session cookie must be a canonical cookie entry, not an ad-hoc name.

**Affected surfaces:** `security-auth`, `realm-channel`, `browser-shell-ui`, `realm-runtime`, `host-runtime`, `mcp-surface`, canonical cookie/refusal/limit/authority census.

### D-36 — Public projection renderer and presentation configuration ownership

**Ruling:** RULED — **Option A (Host-side sanitized server-rendered public HTML projection + Astral-owned per-unit presentation config)**.

**Problem.** D-AST-04 requires an additive stage-only/minimal public projection without foundation zones/chrome/tabs/menus/workspace. Provident-Node serves a browser shell bundle requiring realm-channel auth; public content needs a render path that works without authenticated channel attach and without operator/admin/credential DOM.

- **Option A (ACCEPTED): Host-side sanitized server-rendered public HTML projection + Astral-owned per-unit presentation config.** Public requests render sanitized HTML from hosted Provident graph data with public CSP/cache policy; presentation config (stage-only/minimal formatting) is stored with hosted-unit metadata via Astral module; reusable sanitizer/CSS grammar lives in shared/browser-safe code. No realm-channel auth or browser runtime needed for guests; guest session from D-35 may still authorize public projection read access.
- **Option B (not accepted): Public client runtime bundle + read-only public endpoint.**
- **Option C (not accepted): Static export snapshots on publish.**

**Consequences:** `host-runtime` hosts a public projection rendering pipeline using shared sanitizer rules and public CSP/cache headers; `realm-runtime`/`browser-shell-ui` do not serve the operator/app shell for public requests; `shared-contracts` owns shared sanitizer/CSS grammar or a reusable package contract; Astral module stores per-unit presentation config. App/Electron 0.5.0 four-zone parity is untouched; viewer-scoped realm layout remains out of scope.

**Affected surfaces:** `host-runtime`, `realm-runtime`, `browser-shell-ui`, `realm-store-records`, `foundation-modules`, content/asset store, `oracle-harness`.

### D-37 — Hosted-unit, binary asset, and presentation storage location

**Ruling:** RULED — **Option A (New host-managed content/asset store root in ProfileLayout with a declared provider port)**.

**Problem.** D-AST-01 approves a binary asset store; module storage is text-only UTF-8 with a 1 MiB body cap and no content-type/public serving. Astral needs hosted-unit metadata/graphs, binary assets, and presentation config with path jail and reconstruction.

- **Option A (ACCEPTED): New host-managed content/asset store root in ProfileLayout with a declared provider port.** Binary-capable, content-type metadata, bounds, atomic writes, path jail, event-tracked file access, reconstruction, public serving integration; module access via port. Keeps existing text-only module-storage contract intact.
- **Option B (not accepted): Extend module-storage with binary mode and content-type.**
- **Option C (not accepted): Astral-owned store outside the profile store.**

**Consequences:** canonical ProfileLayout gains a host-managed content/asset root with protected/resettable classification, owner single writer, file-access tracking, reconstruction and reset/preflight integration; `shared-contracts` defines the content/asset provider port and limits; `profile-store` implements durability; `host-runtime` serves assets from it; `module-system`/Astral uses the port; existing `module-storage` text-only contract unchanged.

**Affected surfaces:** `shared-contracts` (ProfileLayout/provider ports), `module-storage`, `profile-store`, `event-journal`, `host-runtime`, `packaging` (reset allowlist), `security-auth`/storage permissions, canonical census.

### D-38 — Signed-bundle module sideload trust and artifact format

**Ruling:** RULED — **Option A (Signed manifest + trusted publisher key store + per-app namespace)**.

**Problem.** D-AST-05 requires runtime signed-bundle install from local path/tarball, verification, persistence under `module-artifacts/`, and per-app ownership namespace; current install accepts only in-memory `ModuleDelivery` from admin/stdio authority, with no signature verification and one global namespace.

- **Option A (ACCEPTED): Signed manifest + trusted publisher key store + per-app namespace.** Bundle includes manifest/artifact digests and publisher signature (e.g. Ed25519 or equivalent); trusted publisher keys configured in privileged operator pane; installer at operator-origin/stdio boundary verifies signature/digest, persists artifact under `module-artifacts/`, records owner app namespace and combined assembly identity; admission verifies on load. Modules remain trusted/no-sandbox code.
- **Option B (not accepted): Digest-pinned unsigned bundle with explicit operator confirmation.**
- **Option C (not accepted): Boot-time directory scan only (no runtime installer).**

**Consequences:** signed-bundle manifest/trust-store/namespace schemas and signing algorithm are single-sourced in `shared-contracts`; `module-system` admission/resolver/executor add signature verification, per-app ownership namespace, and combined assembly identity; `packaging` validates/composes combined apps; `security-auth` stores trusted publisher keys; `profile-store` persists verified artifacts under `module-artifacts/`; operator-origin/stdio install boundary retained; no module sandbox implied.

**Affected surfaces:** `shared-contracts` (manifest/namespace/trust types), `module-system` (admission/resolver/executor), `packaging`, `profile-store` (`module-artifacts/`), `security-auth` (publisher keys/vault), `mcp-surface` (admin tool metadata), canonical census.

### D-39 — Host bridge subsystem port, protocol, and target model

**Ruling:** RULED — **Option A (`shared-contracts` bridge port + `host-runtime` bridge subsystem)**.

**Problem.** D-AST-06 requires a local bridge subsystem in Provident-Node (outbound dial, mTLS, persistent connection, state machine, keepalive/reconnect, static address, operator-origin GUI config) and generic `BridgeTarget` descriptors; no such port/provider exists.

- **Option A (ACCEPTED): `shared-contracts` bridge port + `host-runtime` bridge subsystem.** Define `BridgeTarget`/`BridgeStatus`/state enum/provider port in shared contracts; host-runtime implements the outbound multiplexed tunnel (protocol contract agreed with Firmament, e.g. mTLS + HTTP/2 or WebSocket multiplexing), cert refs in vault, keepalive/backoff/reconnect state machine, static-address surfacing, operator-origin GUI route; generic targets `provident-app`/`local-web-app`. Firmament remains external.
- **Option B (not accepted): Approved module-services child process.**
- **Option C (not accepted): External local connector owned by Firmament.**

**Consequences:** canonical provider-port catalog gains a bridge port (single implementer `host-runtime`, consumers `mcp-surface`/operator status/possibly app modules); `host-runtime` owns bridge lifecycle/state/status and operator-origin config; `security-auth` vault holds mTLS certificate refs; bridge target/status/state types single-sourced in shared contracts; tunnel protocol details remain jointly specified with the external Firmament contract (`firmament.md` §7.3 follow-up); phase 1 live-or-fail, offline cache deferred.

**Affected surfaces:** `shared-contracts`, `host-runtime`, `security-auth` (vault/cert refs), `module-services` (only if child-process option, not accepted), `mcp-surface`, canonical provider-port/refusal/limit census, `packaging`.

### D-40 — D4 tool metadata and generic operator-origin admin route/panel contract

**Ruling:** RULED — **Option A (Manifest/registry tool exposure metadata + operator-origin admin route/panel extension contract)**.

**Problem.** D-AST-10 requires first-class module-tool metadata and privileged operator panes; currently module tools are forced `adminOnly:false`, runtime tool registration accepts only `name/description/inputSchema`, `AdminRoutes` is hard-coded and not a generic extension surface, and default MCP does not wire `modulePort`.

- **Option A (ACCEPTED): Manifest/registry tool exposure metadata + operator-origin admin route/panel extension contract.** Add `mcpExposed`/`guiOnly`/`adminOnly` to module capability/tool declarations and enforce in MCP ToolRegistry filtering; add generic operator-origin admin route/panel registration (admin cookie + CSRF + fresh re-auth + audit; never app-origin reachable) for app security config; wire `modulePort` in default MCP composition.
- **Option B (not accepted): Omit sensitive tools without metadata; app-owned operator panel via new module admin capability.**
- **Option C (not accepted): Separate local config process for security configuration.**

**Consequences:** `module-system` manifest/declarations and `mcp-surface` registry/filtering carry `mcpExposed`/`guiOnly`/`adminOnly` metadata with closed schema/defaults; `security-auth` admin-origin authority hosts generic registered admin routes/panels for privileged operator panes; `browser-shell-ui` operator panel rendering consumes registered panels; `host-runtime` default composition wires `modulePort` into MCP so module tools register; app-origin exposure remains refused; audit/CSRF/fresh re-auth preserved.

**Affected surfaces:** `mcp-surface`, `module-system` (manifest/declarations), `security-auth` (admin routes/panel authority), `browser-shell-ui` (operator panels), `host-runtime` (default composition), canonical refusal census, tests.

## 6. Risks and follow-ups after rulings

**Follow-up rulings recorded 2026-12-23 (see §7):**
- **D-35 follow-up:** reuse the foundation's existing built-in `guest` role/`Authority.kind='guest'` concept; add **in-memory** guest sessions in `security-auth` with canonical public cookie `provident_guest_session` and a read-only public-projection scope; `DoorAuthority`/`CallerClass` remain closed and unchanged; guest never enters app/operator/MCP mutation paths; existing MCP `allowGuest` behavior stays separate/local.
- **D-33/D-37 follow-up:** Astral modules reach the content store/public-content provider through **one new declared module door/capability** (`content`/`publication`) added to `MainHalfCtx` + manifest, mediated by `module-system`; this explicitly **amends D-24's exact-10-key MainHalfCtx rule to 11 keys**. The host-managed content/asset store root is implemented by a **new `content-store` subdivision** (not `module-storage`; `StoragePort` stays text-only).
- **D-38 follow-up:** phase 1 pins **Ed25519** signatures with **operator-held private signing keys**; trusted public keys persist in `provident-bundle-trust.json` via `ControlPolicyPersistencePort` kind `bundle-trust` (public keys only); verified bundles persist under `module-artifacts/bundles/<appNamespace>/<bundleId>/` via extended `ModuleArtifactPersistencePort`.
- **D-39 follow-up:** `shared-contracts` declares `BridgePort`; **`host-runtime` implements it via injected consumers** (no consumer imports host-runtime source/back-edge); D-10 gets an explicit note that the composition root may implement shared provider ports for host-owned infrastructure while consumers bind only to shared port types through injection; cycles remain forbidden.
- **D-40 follow-up:** generic privileged operator admin routes/panels use a **separate operator-origin HTTP route/panel registry** (`AdminRouteRegistration`/`AdminPanelRegistration` + `AdminRoutePanelPort`), **not** the frozen RPC method census; `security-auth` owns registry/authority; fixed `AdminRoutes` remain; admin cookie + CSRF + fresh re-auth + audit; never app-origin. Tool exposure metadata uses **legacy defaults** (`mcpExposed:true`, `guiOnly:false`, `adminOnly:false`) with contradictions refused and non-exposed direct calls returning existing non-enumerating `tool-unknown`.
- **D-33/34 coordinator rule:** the public host must be distinct from the app and operator hostnames (D-17 cookie isolation); public listener/bind/port are separate from app/operator listeners.

- NAT keepalive/reconnect/static-address and mTLS enrollment/rotation/revocation protocol details remain open (`firmament.md` §7.3).
- End-to-end encrypted session key lifecycle/handoff/recovery remains open (`firmament.md` §7.4); phase-1 foundation only reserves the extension seam.
- Later-phase offline fallback cache design is deferred (D-AST-08); no cache storage is added to phase-1 contracts.
- Viewer-scoped realm layout is speculative (D-AST-04); do not change foundation tiles/workspace/tabs records for it.
- Canonical vocabulary additions must be made by the canonical owner in `strata/canonical/` before or with L2/L3 prose; subagents must not invent refusal/limit/cookie/provider-port/ProfileLayout names.
- All L2/L3 updates follow the existing authoring guide (`L3-authoring-guide.md`), case ID prefixes, and evidence requirements; generated canonical-reference blocks are produced by `docs-generate`, never hand-edited.

## 7. Follow-up rulings (2026-12-23)

| Follow-up | Ruling |
|---|---|
| D-35 guest role / authority placement | **Reuses the existing built-in `guest` role/`Authority.kind='guest'`**; add in-memory guest sessions in `security-auth`, canonical public cookie `provident_guest_session` (`public` origin; `SameSite=Lax; HttpOnly; Secure under TLS; Path=/; no Domain`; Max-Age from `guest.sessionTtlMs`), and read-only public-projection scope. `DoorAuthority` remains closed `client|host|runtime`; `CallerClass` stays closed; guest never reaches app/operator/MCP/realm-channel mutation paths; existing MCP `allowGuest` stays separate/local. |
| D-35 guest session durability | **In-memory** bounded guest session store in `security-auth` (TTL/rotation/revoke/rate/capacity limits; restart logs guests out; no durable anonymous profile state, no ProfileLayout root, no reconstruction). |
| D-33/D-37 module content access | **One new declared module door/capability** (`content`/`publication`) added to `MainHalfCtx` + manifest, mediated by `module-system`; **amends D-24 exact-10-key rule to 11 keys** (documented as an explicit decision amendment, not a silent drift). |
| D-37 content-store implementer | **New `content-store` subdivision (#19)** owns the host-managed content/asset store root in ProfileLayout and implements `ContentAssetStorePort`; `profile-store` remains durability/WAL/FileAccessEvent provider seam; `module-storage` and `StoragePort` stay text-only v1 (unchanged). |
| D-38 bundle crypto/trust | **Ed25519** closed phase-1 algorithm; **private signing keys are operator-held outside Provident-Node**; trusted public keys persist in `provident-bundle-trust.json` via `ControlPolicyPersistencePort` kind `bundle-trust` (public keys only); verified bundles persist under `module-artifacts/bundles/<appNamespace>/<bundleId>/` via extended `ModuleArtifactPersistencePort`; combined assembly identity recorded. |
| D-39 BridgePort/D-10 | `shared-contracts` declares `BridgePort`; **`host-runtime` implements it and injects the port into consumers** (`mcp-surface`/status/operator) with no consumer source import/back-edge. D-10 gets an explicit note: the forward-only composition root may implement shared provider ports for host-owned infrastructure; consumers bind only to shared port types via injection; dependency cycles remain forbidden. |
| D-40 admin route/panel mechanism | **Separate operator-origin HTTP route/panel registry** (`AdminRouteRegistration`/`AdminPanelRegistration` + `AdminRoutePanelPort`), **not** the frozen RPC method census; `security-auth` owns registry/authority; fixed `AdminRoutes` remain; admin cookie + CSRF + fresh re-auth + audit; never app-origin. |
| D-40 tool metadata policy | **Legacy defaults** `mcpExposed:true`, `guiOnly:false`, `adminOnly:false`; contradictory flags refuse `tool-exposure-conflict`; non-exposed tools omitted from `tools/list` and direct calls return existing non-enumerating `tool-unknown`. |
| D-33/34 public host rule | Public host must be **distinct** from app/operator hostnames (D-17 cookie isolation); public listener/bind/port separate from app/operator listeners; no plaintext fallback. |
