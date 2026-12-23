# Astral — Revised-Scope Unit Contracts (2026-12-23)

- **Status:** SPEC GATE — authoritative Astral-repo unit contracts refining
  `docs/specs/astral.md`, `docs/specs/astral-mvp-design.md`, and the gate record
  `docs/specs/astral-firmament-revision-review.md` (AR-01…AR-11).
- **Authority:** D-AST-01…10 and the approved Provident-Node foundation
  extensions are not reopened. This repo keeps its standalone in-memory HTTP
  harness and provides **labeled reference adapters/seams** mirroring foundation
  `shared-contracts` shapes/refusal names; production ownership remains
  Provident-Node (`host-runtime`/`security-auth`/`content-store`/
  `module-system`/`mcp-surface`/`packaging`). Foundation gaps are catalogued in
  `docs/defects.md` (GAP-11…20) and `docs/HANDOFF.md`; no sibling source is
  edited. Decision: `AST-IMPL-REFERENCE-ADAPTERS`.
- **Canonical vocabulary:** new extension refusals use the canonical names from
  the handoff canonical census; existing Astral error classes retain their
  historical Astral-local `reason` names (e.g. `stale-push`, `malformed-push`,
  `duplicate-slug`, `invalid-state-transition`, `unauthorized-push`,
  `deleted-unit-push`, `content-hash-mismatch`) and are **not** claimed as
  foundation-census names. Messages/details are bounded and redact tokens/
  cookies/keys/raw paths/request bodies. `content_hash` mismatch is the
  Astral-local `content-hash-mismatch` on `MalformedPushError`.
- **Open/deferred (MUST NOT implement in phase 1):** offline fallback cache
  (`bridge-cache-unsupported` seam only), E2E encrypted-session key
  lifecycle/handoff/recovery (`encryptedSession` boolean seam only),
  viewer-scoped realm layout, NAT/mTLS enrollment details, finalized MCP surface
  (the 15-tool surface remains provisional), deferred product features
  (Solomon, Augur, SEO, contact form, theming, multi-site, analytics, blog/CMS).

---

## Unit S — Docs-only spec reconciliation (complete before code)

**Owns:** `docs/specs/astral.md`, `docs/specs/astral-mvp-design.md`,
`docs/specs/firmament.md` (verbatim reference copy with ownership header),
`docs/specs/astral-firmament-revision-review.md`, this file, `docs/decisions.md`,
`docs/pending.md`, `docs/next-steps.md`, `docs/defects.md`, `docs/HANDOFF.md`,
`docs/HANDOVER.md`. No source/tests changed.
**Acceptance:** AR-01…AR-11 applied; GAP pins restored; tool tables unified to
15 provisional tools; carve-out error `tool-unknown`; push precedence and hash
verification pinned; visibility pinned; public host isolation/reserved
namespaces pinned; TLS/bridge shapes pinned; `firmament.md` present; foundation
gaps GAP-11…20 recorded; test-count drift (298 vs actual 315) reconciled by
docs/tracker updates.

---

## Unit E — Foundation reference layer + revision-authoritative scoped push

**Architecture unit E; maps to workstream H.** **Depends on:** Unit S.
**Contract refs:** astral.md §4.2, §6.1–§6.3, §6.10–§6.11; astral-mvp §5.2,
§7.1–§7.3, §7.11–§7.12; AR-01/AR-07.

### E.1 Foundation reference layer (`src/reference/foundation-contracts.ts`, `src/reference/credentials.ts`)

- Canonical refusal/limit/cookie constants mirrored from the handoff snapshot
  (at minimum: `GUEST_COOKIE_NAME`, canonical `guest.*`/`public.*`/`tls.*`/
  `bundle.*`/`bridge.*`/`admin.*`/`contentStore.*` limit values keyed by full
  canonical key strings, e.g. `guest.sessionTtlMs`, `guest.sessionRecordMaxBytes`,
  `public.maxSlugBytes`, `public.assetCacheMaxAgeSec`; refusal reason string
  constants used by units).
  Contract test asserts values match the handoff canonical JSON snapshot.
- `ScopedCredentialVerifier` seam: credential record `{ token, toolId,
  scopes: string[], expiresAt?: number }`; `verify(token, now?)` returns
  `{ toolId, scopes }` or throws typed `UnauthorizedPushError`
  (`reason:'auth-required'`) / `InsufficientPushScopeError`
  (`reason:'scope-insufficient'`). Required scope `'astral:push'`. Credentials
  are validated from transport only (`Authorization: Bearer <token>` on
  `POST /_astral/push`; MCP principal/credential; injected bridge mTLS identity)
  — **body `authToken` is ignored/rejected as authority** and supplied
  `source_tool` must match credential `toolId` (mismatch refused
  `reason:'scope-insufficient'`). Legacy `StoreOptions.authorizedTokens` maps
  each token to full `{ toolId:'legacy', scopes:['astral:push'] }` for
  harness compatibility, but no body token is accepted as authority.

### E.2 Canonical hash + push precedence (`src/domain/hash.ts`, `types.ts`, `store.ts`, `editor.ts`)

- `hashGraph(graph)` = SHA-256 of canonical key-sorted (lexicographic,
  recursive) compact JSON, exported from `src/domain/hash.ts` and re-exported
  by `editor.ts` (GAP-7 preserved).
- `PushRequest.contentHash` may be omitted → store derives `hashGraph(graph)`.
  If supplied, store **recomputes and verifies equality**; mismatch →
  `MalformedPushError` (`reason:'value-not-admitted'` or `'content-hash-mismatch'`
  mapped to `MalformedPushError`), no mutation. MCP `astral_push_graph` accepts
  optional `content_hash`; when present validates against derived hash, when
  absent derives.
- Precedence (per AR-01):
  - exact replay of current `(unitId, revision, contentHash)` with absent or
    identical slug/title → no-op, no state/timestamp/revision change;
  - equal/lower revision except exact replay — including same hash with a
    different revision, exact triple with differing metadata, or metadata-only
    at equal/lower revision → `StalePushError` (`reason:'stale-push'`);
  - higher revision + different hash → replaces graph/contentHash/revision,
    applies supplied slug/title (slug validation/uniqueness), state unchanged;
  - higher revision + same hash + changed/ supplied slug/title → metadata-only
    update, bumps revision, state unchanged;
  - higher revision + same hash + identical/absent metadata → advances stored
    revision only, outcome `noop` (reconciles GAP-1 revision-advance);
  - new unit id → created with pushed `state` (PUBLISHED auto-publish, DRAFT
    stays DRAFT); push to DELETED → `DeletedUnitPushError`, not resurrected.
- Wall-clock timestamps never used for ordering; `list()` remains revision asc,
  tie-break unitId asc.
- `GraphEditor.editGraph` uses canonical hash + next revision through the same
  push ingestion; no parallel path.
- `metadata update` (`updateMetadata`) bumps revision and validates reserved
  slug/visibility; slug change keeps assets servable (asset lookup by unit id/
  current slug so no orphan).
- Server `POST /_astral/push`: Bearer credential verified scoped/toolId;
  body authToken never authority; canonical hash derived/verified; error map
  401 auth, 403 scope, 409 stale/deleted, 400 malformed/schema/graph.
- MCP `astral_push_graph` signature `(schema_version, unit_id, graph, revision,
  state?, content_hash?, slug?, title?, source_tool) → Unit`; `state` validated
  when present else default `'DRAFT'`; content_hash verified/derived; requires
  scoped push credential; `astral_edit_graph` removal owned by Unit J (domain
  editor remains).
- Existing Unit A–D tests: migrate content hashes/graphs to match canonical
  verification or provide explicit legacy store option only where a test is
  explicitly testing legacy compatibility; new tests cover all precedence
  branches, hash mismatch refusal, scoped auth, body-token rejection, MCP
  signature, no-mutation/timestamp stability.

**Unit E acceptance:** all AR-01/AR-07 branches covered including no-mutation on
refusal; canonical hash verification; transport-only scoped credential;
MCP push state/hash; editor; metadata revision; assets servable after slug
change; foundation canonical snapshot test.

---

## Unit F — Surface split, reserved namespaces, hybrid TLS/status, operator panes

**Architecture unit F; maps to workstream G + part F.** **Depends on:** Unit E.
**Contract refs:** astral.md §4.1, §4.4, §6.14, §6.17; astral-mvp §5.4, §5.8,
§5.9, §7.14, §7.16; AR-04/AR-05/AR-06/AR-08 operator part.

### F.1 Surface split (`src/server/public.ts`, `src/server/app.ts`, `src/server/operator.ts`, `index.ts`)

- `createAstralPublicServer(options)`: public listener serving only public
  routes (`GET /` public home HTML or JSON via Accept/`?format=json`,
  `GET /<slug>` projection HTML, `GET /<slug>.json` sanitized data,
  `GET /<slug>/<asset-path>`, reserved `/.well-known/acme-challenge/*` 404);
  exposes no `/_astral/*`, `/mcp`, `/auth/*`, `/channel/*`, `/bootstrap/*`,
  `/_operator/*`, admin/operator routes or operator cookies; public host
  distinct check when hosts configured; strict CSP/cache/nosniff/no-referrer
  headers on HTML; JS/assets only under public policy; reserved paths never
  fall through to unit serving.
- `createAstralAppServer(options)`: app/operator harness serving `/_astral/*`
  management/push/assets/public-status/site-config/editor/MCP,
  `POST /_astral/mcp`, `/mcp` (auth-gated), `/_operator/*`; must not serve
  public unit routes with operator credentials; management stays Bearer-gated;
  old app-origin `/_astral/domain` and `/_astral/tls` return 404 (moved to
  operator routes).
- `createAstralServer(options)`: legacy combined standalone harness kept for
  existing tests/quick start, documented non-production single-origin; new
  surface-isolation tests use the split public/app/operator servers.
- `validateHostSeparation({ publicHost, appHost, operatorHost })`: all three
  distinct (host and listener/bind/port); equal/missing-shared → typed
  `HostOriginError` (`reason:'host-origin-refused'`/`config-invalid`).

### F.2 Reserved namespaces + slug/path grammar (`src/reference/reserved.ts`, store/assets/server integration)

- Case-insensitive reserved roots: `mcp`, `auth`, `channel`, `bootstrap`,
  `.well-known`, `_astral`, `admin`, `operator`, `assets`, `static`,
  `favicon.ico`, `robots.txt`; any slug starting `_` or `.`; reserved temp
  prefix `.provident-tmp-*`; route prefixes `/mcp`, `/auth/`, `/channel/`,
  `/bootstrap/`, `/.well-known/acme-challenge/`, `/_astral/`, `/_operator/`.
- Slug grammar: non-empty, ≤128 bytes, no whitespace/control/`/`, not `.`/`..`,
  not starting `_`/`.`, not reserved; refused at push create, metadata update,
  publish re-check, asset upload, and routing with typed error carrying
  `public-slug-refused`/`public-route-reserved`/`path-refused`.
- Asset path grammar: relative, no leading `/`, no `.`/`..`, no backslash/NUL/
  control, percent-decode-until-stable (GAP-10), depth ≤16, bytes ≤1024,
  segment ≤255; canonical refusal `content-store-path-refused`/`path-refused`.
- Reserved route requests never fall through to slug/asset resolution.

### F.3 Hybrid TLS / trusted proxy / read-only status (`src/domain/public.ts`, `src/reference/tls.ts`)

- `TlsMode = 'disabled' | 'native' | 'trusted-proxy'`.
- `TlsDomainBinding = { domain: string; certificateSecretRef?: string;
  acme?: boolean; selfSigned?: boolean; certExpiresAt?: string }`.
- `TrustedProxyPolicy = { peerAllowlist: string[]; requiredForwardedProto:
  'https'; maxHops?: number; forwardedProtoHeaderMaxBytes?: number }`.
- `TlsConfig = { mode: TlsMode; listenerBound?: boolean; tls?: boolean;
  domainBindings?: TlsDomainBinding[]; hstsMaxAgeSec?: number;
  trustedProxy?: TrustedProxyPolicy; acme?: { enabled?: boolean;
  accountSecretRef?: string } }`.
- `TlsStatus = { mode: TlsMode; active: boolean; listenerBound: boolean;
  domains: Array<{ domain: string; certificateRef?: string; state: 'active'|
  'pending'|'expired'|'failed'; expiresAt?: number; refusal?: string }>;
  lastErrorRefusal?: string }`.
- `PublicStatus = { publicHost?: string; domain?: string; available: boolean;
  tlsStatus: TlsStatus; reason?: string; lastErrorRefusal?: string }`.
- `PublicStore.configureTls(config)` validation:
  - malformed/invalid mode → `InvalidTlsModeError`/`InvalidTlsConfigError`
    (`config-invalid`);
  - bare `tls:true` without native mode + `listenerBound:true` →
    `TlsRequiredError` (`tls-required`), no availability, prior state retained;
  - native: requires `listenerBound:true`, 1..64 valid distinct domains
    (domain grammar GAP-8; duplicate `tls-domain-conflict`), each binding needs
    vault secret ref (no inline key/cert; inline/secret-like fields refused
    `secret-ref-refused`/`secret-value-refused`/`value-not-admitted`) or
    `acme:true`/`selfSigned:true`; missing/invalid cert →
    `tls-certificate-unavailable`; ACME failure status → `tls-acme-failed`;
    unparseable `certExpiresAt` → unavailable `"invalid cert expiry"` (GAP-9);
    non-string expiry rejected `InvalidTlsConfigError`;
  - trusted-proxy: non-empty peer allowlist (≤64 CIDR/IP entries),
    `requiredForwardedProto:'https'`, `maxHops` 1..8, header max ≤64; violation
    → `TrustedProxyRefusedError` (`trusted-proxy-refused`); direct plaintext
    listener exposure refused;
  - `validateTrustedProxyRequest(policy, { peerAddress, forwardedProto, host?,
    origin? })`: allowlist peer + exact forwarded `https` + hop/header bounds +
    Host/Origin preserved; violation `trusted-proxy-refused`/`host-origin-refused`.
- `getPublicStatus()` read-only: `available:true` only when native bound
  listener has active non-expired domain, or trusted-proxy policy valid; never
  for disabled/unbound/tls:true; no secret material in status.
- Read-only status via `GET /_astral/public-status` on app server and MCP
  `astral_get_public_status`; never on public origin; config GUI-only operator
  pane (F.4), no MCP tool.

### F.4 Operator-origin admin route/panel registry (`src/reference/operator-panes.ts` + operator server routes)

- `AdminRouteRegistration`/`AdminPanelRegistration` canonical fields
  (`schemaVersion:1`, routeId/panelId, moduleName, path/title, surface:
  'operator', methods, reauthRequired, version, optional roles/scopes/audit/
  description/entryRef/refreshMs/order); operator surface only; path/method
  grammar; max routes/panels; collision/unknown/invalid refusals
  (`admin-route-invalid`, `admin-route-collision`, `admin-route-unknown`,
  `admin-panel-invalid`, `admin-panel-unknown`, `panel-unreachable`).
- Privileged Astral panels registered: Custom domain, TLS/ACME/SNI, Firmament
  bridge config/credentials/certs, E2E encrypted-session config seam (GUI-only,
  no keys), deferred offline-cache settings (unsupported/disabled phase 1).
- `OperatorAuthGate`: operator origin/host required
  (`admin-origin-required`/`admin-forbidden`), operator admin cookie
  `provident_operator_admin` (`SameSite=Strict; HttpOnly; Secure under TLS;
  Path=/; no Domain`), CSRF token match (`csrf-refused`), fresh re-auth
  (`re-auth-required`), role/scope (`admin-required`/`admin-auth-required`);
  guest/authenticated non-operator refused; audit records; never app-origin,
  public, or MCP reachable.
- Operator routes `/_operator/astral/domain`, `/_operator/astral/tls`,
  `/_operator/astral/bridge-config` (and panel listing/rendering) use the gate
  and configure domain/TLS/bridge domain stores; old app-origin
  `/_astral/domain`/`/_astral/tls` removed (404). Reference model may accept an
  injected `OperatorSession` for tests; no production auth implementation.

**Unit F acceptance:** split listeners isolate public/app/operator routes and
cookies; hostile Host/Origin refused; reserved names/paths case-insensitive
enforced at push/metadata/publish/asset/route; TLS shapes/`tls-required`/
trusted-proxy/expiry/domain grammar/status; operator registry/gate/app-origin
refusals; old config routes gone; existing Unit C tests migrated with old
behavior removals documented; no secret leakage.

---

## Unit G — Viewer roles/guest sessions, visibility, public presentation/projection

**Architecture unit G; maps to workstreams E + F.** **Depends on:** E, F.
**Contract refs:** astral.md §4.1.1–§4.1.2, §6.13–§6.15; astral-mvp §5.10,
§5.11, §7.15–§7.17; AR-03/AR-10.

### G.1 Viewer/guest reference adapter (`src/reference/guest.ts`, `viewer-auth.ts`)

- `GUEST_COOKIE_NAME = 'provident_guest_session'`; limits from canonical snapshot
  (`sessionTtlMs=3600000`, `sessionIdleTtlMs=900000`,
  `rotationIntervalMs=900000`, `maxActive=1024`, `maxPerIp=64`,
  `maxRecordBytes=16384`).
- `GuestSession` canonical fields (schemaVersion:1, guestSessionId,
  authorityClass:'guest-read-only', tokenHash SHA-256 hex only, publicHost,
  createdAt, expiresAt, lastSeenAt, state:'active'|'rotated'|'revoked'|'expired',
  version, optional rotatedFromTokenHash/rotatedAt/revokedAt/ipHash/requestId).
- `GuestSessionStore` in-memory only: `issue(publicHost,{ip?,requestId?})` →
  `{session, token, cookie}`; `validate(token, publicHost?)`; `rotate(token)`
  (new token/session, old invalid); `revoke(token)`; `revokeAll()`; `sweep()`;
  restart (new store) logs guests out; TTL/idle/rotation/limits/rate/sweep;
  refusals `guest-session-invalid`/`guest-session-expired`/
  `guest-session-revoked`/`guest-session-refused`.
- Cookie serialization: `Path=/; HttpOnly; SameSite=Lax; Max-Age=3600` (+
  `; Secure` under TLS, no `Domain`).
- `GuestReadOnlyAuthority`/`PublicViewerContext`/`AuthenticatedViewerRef`
  separate from closed DoorAuthority/CallerClass; read-only
  `public-projection-read`; `assertGuestReadOnly` refuses mutation/operator/MCP
  with `guest-authority-forbidden`.
- `OAuthOidcConnector` seam `{ name; validate(token) → { principalRef, scopes,
  roles } | null }`; missing/failed → `AuthRequiredError`
  (`auth-required`); valid viewer never gets operator powers unless
  role/scope + operator gate; guests always non-operator.

### G.2 Visibility + public presentation (`store.ts`/`types.ts`, `presentation.ts`, `render.ts`, public server)

- `HostedUnit.visibility?: 'public'|'authenticated'` default `'public'`
  accepted in push/metadata update; `visibility:'authenticated'` guest public
  request returns non-enumerating **404 page-not-found** on public surface
  (authenticated viewer via validated OIDC claims may view); `DRAFT`/
  `UNPUBLISHED`/`DELETED` never served; management/operator/MCP surfaces not
  reachable from guest.
- `PublicPresentationConfig` canonical record (`schemaVersion:1`, unitId,
  mode:'stage-only'|'minimal', version, updatedAt; optional themeTokens,
  layoutRef, allowedNodeKinds, sanitizerGrammarVersion, updatedBy); phase 1
  refuses `layoutRef`; theme tokens allowlisted (CSS color/font-size/
  font-family/spacing; reject `url(`, `expression(`, `javascript:`, `<`, `>`);
  invalid/oversize >65536 → `PublicPresentationError`
  (`public-presentation-refused`), prior retained.
- `PresentationStore.set/getPresentation` + `renderPublicProjection(unit,
  presentation?)` → sanitized server-rendered HTML + headers: no `<script>`,
  event handlers, unsafe URLs, iframe/form, operator/admin/credential DOM, no
  top/left/stage/right/bottom zone markup or pane chrome/tab strip/menus/
  workspace; strict CSP `default-src 'none'; frame-ancestors 'none'; base-uri
  'none'; form-action 'none'; script-src 'none'` (no unsafe-inline/unsafe-eval),
  `Referrer-Policy: no-referrer`, `X-Content-Type-Options: nosniff`,
  `Cache-Control: no-store`; assets cache policy bounded by
  `public.assetCacheMaxAgeSec`.
- Public server: guest session issuance/validation on public GET; invalid
  cookie 401; guest cookie never yields operator/authenticated cookie/CSRF;
  visibility gating; public home HTML (JSON via Accept/`?format=json`);
  uploaded JS under public policy only (script-src none, distinct public host).
- MCP/domain parity for presentation handled in Unit J (domain store here).

**Unit G acceptance:** guest session record/cookie/lifecycle/limits/restart;
closed authority separation; OIDC seam fail-closed; guest read-only public
projection only; visibility filtering/404; presentation config validation +
prior retention; projection no four-zone/operator DOM/strict CSP/cache; guest
cannot reach mutation/operator/MCP; XSS/SSRF still green; adversarial leaks/
rotation/revocation/no-mutation.

---

## Unit H — Binary content store reference adapter + public content provider port

**Architecture unit H; maps to D-AST-01/D-37 Astral side.** **Depends on:**
E, F, G.
**Contract refs:** astral.md §4.1, §5.3, §6.14; astral-mvp §5.6, §7.6, §7.16;
canonical `HostedUnitMetadata`/`ContentAssetMetadata`/`PublicPresentationConfig`
and `public.*`/`contentStore.*` limits.

- `ContentAssetReferenceStore`/update `AssetStore` behind
  `ContentAssetStorePort`/`PublicContentProviderPort`-shaped seam:
  - binary-capable content (`Uint8Array` or base64/string accepted, stored
    bytes + contentDigest SHA-256 + sizeBytes + contentType metadata);
  - content-type allowlist + max type bytes (128); bounds from canonical
    `contentStore.maxAssetBytes` (4 MiB), `maxUnitBytes` (64 MiB),
    `maxAssetsPerUnit` (512), `maxPathBytes` (1024), `maxPathDepth` (16),
    `maxSegmentBytes` (255), `maxListingEntries` (10000), `maxListingBytes`
    (2 MiB); over-limit → `content-store-body-refused`/`content-store-limit-
    refused`/`content-store-type-refused`;
  - path jail: relative only, percent-decode-until-stable (GAP-10), no `.`/
    `..`/backslash/NUL/control/traversal/reserved roots; refusals
    `content-store-path-refused`/`path-refused`;
  - version/CAS (`expectedVersion`) → `content-store-version-conflict`; unknown/
    withdrawn → `content-store-unknown`/`content-store-withdrawn`; malformed →
    `content-store-malformed`; unavailable/failed seams;
  - `HostedUnitMetadata`-shaped metadata (schemaVersion, unitId, slug, title,
    state, revision, contentHash, sourceTool, updatedAt, version, optional
    visibility/presentationRef/publishedAt/deletedAt) + presentation config;
  - PUBLISHED + visibility gating in `PublicContentProviderPort`: guest viewer
    sees only PUBLISHED public units/assets; authenticated viewer may see
    authenticated units; non-public states/visibility never returned; returns
    metadata/graph/presentation/asset list to host renderer; no direct host
    route implementation;
  - asset identity resolved by unit id/current slug; slug changes keep assets
    servable; `listAssets` returns metadata (no raw content unless requested);
    `serveAsset` returns bytes/contentType/digest; SSRF/XSS scanning remains on
    served content; existing `GET /<slug>/<asset-path>` behavior preserved
    with new gating/headers;
  - reference adapter only: no real `content/` ProfileLayout filesystem,
    atomic fsync/rename, FileAccessEvent or reconstruction (GAP-17).
- MCP asset tools (`astral_upload_asset`, `astral_list_assets`) continue to
  wrap the store (`content` may be string or base64; content_type optional);
  `astral_set/get_public_presentation` handled in Unit J via G domain.
- Existing asset tests migrated to binary-capable shapes/refusal reasons;
  new tests cover binary roundtrip/digest/bounds/path jail/version/visibility/
  provider port/no leakage.

**Unit H acceptance:** binary asset roundtrip/digest/content-type/bounds;
canonical refusal reasons; path jail incl. double-encoding/backslash/NUL/depth/
segment; CAS version conflict; unknown/withdrawn; PUBLISHED+visibility gating
through provider port; slug change keeps assets; SSRF/XSS preserved; no
real filesystem/FileAccessEvent; GAP-17 recorded.

---

## Unit I — Bridge status reference adapter + signed-bundle Ed25519 verification + projection interfaces

**Architecture unit I; maps to workstreams I + J.** **Depends on:** E.
**Contract refs:** astral.md §4.4, §5.2, §5.5–§5.6, §6.8–§6.9, §6.16;
astral-mvp §5.12, §7.18; AR-08.

### I.1 Bridge (`src/reference/bridge.ts`)

- `BridgeTarget = { targetId: string; kind:'provident-app'|'local-web-app';
  label?: string }` (wire no `schemaVersion`); invalid/unknown →
  `bridge-target-invalid`/`bridge-target-unknown`.
- `BridgeStatus = { bridgeId, state:'disconnected'|'connecting'|'connected'|
  'offline-caching'|'failed', target, staticAddress?, encryptedSession:boolean }`
  (wire no `schemaVersion`; `staticAddress` only when connected; non-connected
  states valid query results, no throw); phase 1 `offline-caching` unreachable;
  any cache request/transition → `BridgeCacheUnsupportedError`
  (`bridge-cache-unsupported`); no offline cache storage/records/limits; no
  encrypted-session key-lifecycle fields; `encryptedSession` boolean seam only.
- `BridgeConfigRecord`: `schemaVersion:1`, bridgeId, target, remoteEndpoint,
  clientCertSecretRef, caCertificateSecretRef?, enabled, version, optional
  label/updatedAt/updatedBy/encryptedSessionDisabled; vault secret refs only;
  inline cert/key/key-lifecycle fields refused `secret-ref-refused`/
  `secret-value-refused`.
- `BridgePort` seam: `getStatus(bridgeId?, target?)`, `connect(target)`,
  `disconnect(bridgeId)`, `getStaticAddress(bridgeId)`,
  `getPhase1CacheStatus(bridgeId)` → `bridge-cache-unsupported`.
- `BridgeReferencePort` in-memory state machine: disconnected→connecting→
  connected/failed transitions; connect while connected/connecting refused
  `bridge-state-refused`; auth failure `bridge-auth-failed`; connect failure
  `bridge-connect-failed`; unknown bridge `bridge-id-unknown`; static address
  unavailable `bridge-static-address-unavailable`; failed→connecting retry;
  no network/mTLS/keepalive/tunnel implementation (GAP-19).
- `AstralBridgeService`: read-only status adapter for `astral_bridge_status`;
  generic targets; default no-port disconnected status for configured target or
  `bridge-target-unknown`; config GUI-only operator pane metadata; no MCP
  connect/disconnect/config/cache/key tool.

### I.2 Signed bundles + projection (`src/domain/bundle.ts` / `src/reference/bundle.ts`)

- Closed phase-1 `signatureAlgorithm:'ed25519'`; operator-held private signing
  keys outside Astral (never accepted/stored); public trust keys only.
- Canonical records per `contracts.json`: `SignedBundleManifest` (schemaVersion,
  bundleId, appNamespace, version, publisherKeyId, signatureAlgorithm,
  signature base64, manifestDigest sha256 hex, artifactDigests string[],
  ownedModules string[]; optional issuedAt/description/assemblyDigest/
  minHostVersion/bundleFileCount), `BundleTrustRecord` (public key only,
  publicKeyFormat, state active/revoked, addedAt/By, version, optional label/
  appNamespaces/notBefore/notAfter/revokedAt/By/reason),
  `BundleInstallRecord` (bundleId/appNamespace/manifestDigest/artifactDigests/
  publisherKeyId/assemblyDigest/verifiedAt/state/version + optional timestamps/
  refusal/commitRef).
- `computeBundleAssemblyDigest({bundleId, appNamespace, manifestDigest,
  artifactDigests, ownedModules})` deterministic SHA-256 over canonical sorted
  fields (`algorithm:'sha256'`).
- `BundleReferenceVerifier`: verify Ed25519 signature over canonical manifest
  payload (without signature) using node:crypto; verify manifestDigest and each
  artifact digest; namespace/ownedModules containment; refusals:
  `bundle-malformed`, `bundle-limit-refused`, `bundle-signature-invalid`,
  `bundle-publisher-untrusted`, `bundle-digest-mismatch`,
  `bundle-namespace-refused`, `bundle-assembly-mismatch`,
  `bundle-version-conflict`, `bundle-install-refused`, `secret-value-refused`/
  `value-not-admitted`; oversized manifest/signature/artifact count → limit.
- `BundleTrustStore` + `BundleInstaller`: public-key-only add/revoke/list;
  install only via `{ origin:'operator-origin'|'stdio' }` (app-origin/browser/MCP
  refused `admin-origin-required`/`admin-forbidden`); verifies trusted active
  publisher key + app namespace allowance + version conflict/assembly; records
  in-memory `module-artifacts/bundles/<appNamespace>/<bundleId>/` path +
  `BundleInstallRecord` + assembly identity; controlled enable/disable; no
  partial install on refusal; modules remain trusted/no-sandbox.
- Astral module bundle descriptor/builder (manifest fields/digests, no private
  keys) and `FirmamentProjectionDescriptor` (`{ target: BridgeTarget;
  assemblyDigest?; publicHost; mode:'own-webhost'|'sideloaded-combined'|
  'local-web-app-tunnel' }`); combined-assembly/projection interfaces only, no
  network.

**Unit I acceptance:** bridge shapes/state/refusals/cache refusal/no key fields/
no schemaVersion; generic targets; bundle valid Ed25519 install/assembly/
namespace/enable-disable; malformed/non-Ed25519/bad signature/untrusted/revoked/
namespace/digest/assembly/version/private-key/limit refused with canonical
reasons and no partial state; installer boundary refuses app-origin/MCP; no
network/tunnel/filesystem; projection descriptor valid; GAP-18/GAP-19 recorded.

---

## Unit J — Unified provisional MCP surface, tool exposure metadata, operator panes wiring & docs

**Architecture unit J; maps to workstream K + tracker reconciliation.**
**Depends on:** E, F, G, H, I.
**Contract refs:** astral.md §4.5, §6.7; astral-mvp §5.9, §7.8; AR-02/AR-11.

- `ToolExposureMetadata` (`src/reference/exposure.ts`): schemaVersion:1,
  toolName, mcpExposed, guiOnly, adminOnly, optional moduleName/group/scope/
  description/inputSchemaRef/invocationSource; legacy defaults
  true/false/false when absent; malformed/extra/missing →
  `ToolMetadataMalformedError` (`tool-metadata-malformed`); contradictory
  `mcpExposed:true` with `guiOnly:true` or `adminOnly:true` →
  `ToolExposureConflictError` (`tool-exposure-conflict`), no partial
  registration; `filterMcpExposedTools` omits non-exposed; direct call to
  unknown/disabled/withdrawn/non-exposed returns identical non-enumerating
  `UnknownMcpToolError` (`reason:'tool-unknown'`, message/JSON-RPC identical to
  unknown tool; no "not available via MCP" distinct leak).
- Unified provisional 15-tool MCP surface:
  `astral_list_units`, `astral_get_unit`, `astral_publish_unit`,
  `astral_unpublish_unit`, `astral_delete_unit`, `astral_update_metadata`,
  `astral_set_public_presentation`, `astral_get_public_presentation`,
  `astral_push_graph`, `astral_upload_asset`, `astral_list_assets`,
  `astral_set_site_config`, `astral_get_site_config`,
  `astral_get_public_status`, `astral_bridge_status`.
  `astral_edit_graph` removed from list/direct call (unknown-tool); GUI editor
  domain/HTTP route remains feeding push ingestion. Security-config tools
  (`astral_set_custom_domain`, `astral_configure_tls`,
  `astral_configure_bridge`, later-phase `astral_configure_offline_cache`) are
  metadata `mcpExposed:false/guiOnly:true`, omitted from `tools/list`, direct
  calls `tool-unknown`; offline-cache tool not registered in phase 1.
- `AstralMcpServer` accepts `toolMetadata`, `presentationStore`,
  `bridgeService`, `credentialVerifier`; new tools map to Unit G presentation
  store, Unit I bridge service, Unit F public status, Unit E scoped push.
  Protocol `tools/list` filters exposure metadata; `tools/call` error mapping
  non-enumerating; `POST /_astral/mcp` and `/mcp` auth-gated on app origin.
- Operator panes wiring: Unit F registry/gate + Astral panel descriptors
  exposed via operator routes; app-origin/public/MCP attempts refused; no
  frozen RPC census additions.
- Docs/trackers updated in same pass: `docs/decisions.md` (MCP final provisional
  15 status, AR/implemented records), `docs/pending.md` (close reconciliation
  row; keep deferred/open), `docs/defects.md`/`docs/HANDOFF.md` final gaps,
  `docs/next-steps.md`/`docs/HANDOVER.md`/`README.md` actual counts/state,
  archival/history notes for pre-ruling Unit A–D greens, doc-review archive
  record.

**Unit J acceptance:** exact 15-tool list; edit_graph absent/unknown; metadata
defaults/conflict/malformed/filtering; non-enumerating tool-unknown identical
for hidden/unknown; security-config tools omitted + tool-unknown; new
presentation/status/bridge tools; operator panes operator-origin only; HTTP
surface/error mapping; full suite/typecheck/build green; docs/trackers
reconciled; deferred list verified unimplemented.

---

## Unit K — Phase-1 integration, blind-greens/live batteries, doc review & trackers

**Architecture unit K.** **Depends on:** E–J.
**Owns:** full-suite integration/acceptance tests; per-unit blind-greens docs
`docs/specs/unit-e…j-greens.md`; live/pending batteries where MCP/UI parity is
exercised; adversarial/doc-review records; tracker reconciliation; validation
trio (`npm test`, `npm run typecheck`, `npm run build`); actual test-count
record.
**Acceptance:** all gates recorded; no residual stale claims (298 tests, old
TLS modes, 13 tools, "not available via MCP", "project COMPLETE"); every
foundation gap in `docs/defects.md` + assembled in `docs/HANDOFF.md` Round 2;
deferred/open items verified unimplemented; trio green before reporting done.
