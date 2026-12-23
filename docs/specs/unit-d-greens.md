# Unit D — MCP Surface: Green-Scenario Artifact

> **HISTORICAL — pre-ruling (2026-09-01) evidence.** This artifact covers the old Units A–D contract and is retained for provenance only; see  and  for the revised Units E–K contract.

- **Author:** Blind-test writer (Unit D — MCP surface).
- **Authority:** `docs/specs/astral-mvp-design.md` (§5.9 MCP surface / the 13
  provisional tools + the 3 GUI-only carve-outs, §5.4.1 HTTP surface, §7.1–§7.3,
  §7.6, §7.8–§7.13), `docs/specs/astral.md` (§4.5 MCP surface, §6.7), the prior
  greens artifacts (`docs/specs/unit-a-greens.md`, `unit-b-greens.md`,
  `unit-c-greens.md` — the domain operations the MCP tools wrap), and
  `docs/decisions.md` (MCP-SURFACE-DEFERRED, D4-CARVEOUT-SCOPE, D1–D4).
- **Method:** scenarios derived from the DOCUMENTATION ONLY. The live module
  (`dist/server/index.js`, exported `createAstralServer`) is imported and
  exercised over HTTP. No `src/` was read to author these scenarios.
- **Scope:** the MCP surface (§5.9) — the 13 tools, the 3 GUI-only carve-outs
  (§7.8), the fail-states reachable through the MCP surface, and the §5.4.1
  HTTP surface (the auth-gated MCP endpoint + the site-config GUI routes).

---

## 0. Live MCP surface under test

The documentation pins the MCP surface as **PROVISIONAL** (decision
MCP-SURFACE-DEFERRED) and enumerates the 13 tools + 3 carve-outs in §5.9. The
live module exposes the MCP surface at **`POST /_astral/mcp`** (auth-gated,
under `/_astral/*`), with the request body `{ tool, args }` where `tool` is the
MCP tool name and `args` is the tool's argument object. The response is
`{ result: <tool result> }` on success and `{ error: "<message>" }` on failure.

**Auth.** Every `/_astral/*` request must carry `Authorization: Bearer <token>`
where `<token>` is a configured authorized token (§5.4.1); otherwise **401**
(unauthorized). The MCP endpoint is auth-gated like every other `/_astral/*`
route.

**Tool registry (provisional, §5.9).** The 13 tools are:
`astral_list_units`, `astral_get_unit`, `astral_publish_unit`,
`astral_unpublish_unit`, `astral_delete_unit`, `astral_update_metadata`,
`astral_push_graph`, `astral_upload_asset`, `astral_list_assets`,
`astral_set_site_config`, `astral_get_site_config`, `astral_edit_graph`,
`astral_get_public_status`.

**Carve-out (GUI-only, no MCP tool, §5.9 / §7.8 / D4-CARVEOUT-SCOPE):**
`astral_set_custom_domain`, `astral_configure_tls`, `astral_configure_bridge`.
An MCP call to any of these fails with a "not available via MCP" error (§7.8).

**Tool argument shapes (observed on the live surface, matching the §5.9
signatures):**
- `astral_list_units` — no args → `Unit[]`.
- `astral_get_unit` — `{ unit_id }` → `Unit`.
- `astral_publish_unit` — `{ unit_id }` → `Unit`.
- `astral_unpublish_unit` — `{ unit_id }` → `Unit`.
- `astral_delete_unit` — `{ unit_id }` → `Unit`.
- `astral_update_metadata` — `{ unit_id, slug?, title? }` → `Unit`.
- `astral_push_graph` — `{ schema_version, unit_id, graph, revision, slug?,
  title?, source_tool, state? }` → `Unit` (the `state` field is honored on
  create, §5.2; `schema_version` must equal `provident-graph/1`).
- `astral_upload_asset` — `{ unit_id, asset_path, content }` → `Asset`.
- `astral_list_assets` — `{ unit_id }` → `Asset[]`.
- `astral_set_site_config` — `{ config }` → `SiteConfig`.
- `astral_get_site_config` — no args → `SiteConfig`.
- `astral_edit_graph` — `{ unit_id, graph }` → `Unit` (feeds the push
  ingestion, §5.5).
- `astral_get_public_status` — no args → `PublicStatus` (read-only, §5.8).

**Error mapping observed on the live MCP surface** (used by the fail-state
scenarios): unauthorized → 401; unsupported schema / malformed graph /
path-traversal → 400; unit-not-found → 404; duplicate slug / stale push /
invalid transition / push-to-DELETED → 409; unknown tool → 404; carve-out tool →
400 "Tool not available via MCP".

---

## 1. §5.9 Tool registry

### D1. MCP surface exposes the 13 tools
- **Setup:** server with an authorized token.
- **Action:** call each of the 13 tools from §0 with valid args (or no args
  where the signature has none).
- **Expected:** each tool is recognized — it returns a `result` (or a
  `Missing required argument` validation error for a tool called without its
  required args), **not** an `unknown tool` error. A call to a non-existent
  tool (e.g. `astral_foo`) returns 404 `unknown tool`.

### D2. The 3 security-config carve-outs are NOT exposed as MCP tools
- **Setup:** server with an authorized token.
- **Action:** call `astral_set_custom_domain`, `astral_configure_tls`, and
  `astral_configure_bridge` through the MCP endpoint.
- **Expected:** each fails with a "not available via MCP" error (§7.8,
  D4-CARVEOUT-SCOPE) — the tool is not exposed as a callable MCP tool. The
  baseline-only `astral_bridge_status` (present in `docs/specs/astral.md` §4.5
  but NOT in the MVP §5.9 13-tool set) is also absent (404 `unknown tool`).

---

## 2. Each of the 13 tools — happy path

### D3. `astral_list_units` returns the unit list
- **Setup:** server with an authorized token; push units `l1` (`revision=1`,
  `state=DRAFT`) and `l2` (`revision=2`, `state=PUBLISHED`).
- **Action:** `astral_list_units()`.
- **Expected:** returns the non-DELETED units (`l1`, `l2`) with their metadata
  and state (§5.3).

### D4. `astral_get_unit` returns a unit by id
- **Setup:** server with an authorized token; push unit `g1` (`state=DRAFT`,
  `revision=1`, `slug="g-one"`).
- **Action:** `astral_get_unit({ unit_id: "g1" })`.
- **Expected:** returns the unit's metadata and graph (`unitId`, `slug`,
  `state`, `revision`, `graph`) (§5.3).

### D5. `astral_publish_unit` transitions DRAFT → PUBLISHED
- **Setup:** server with an authorized token; push unit `p1` (`state=DRAFT`,
  `revision=1`, `slug="p-one"`).
- **Action:** `astral_publish_unit({ unit_id: "p1" })`.
- **Expected:** the returned unit `state === "PUBLISHED"` (§5.3).

### D6. `astral_unpublish_unit` transitions PUBLISHED → UNPUBLISHED
- **Setup:** server with an authorized token; push unit `q1` (`state=PUBLISHED`,
  `revision=1`, `slug="q-one"`).
- **Action:** `astral_unpublish_unit({ unit_id: "q1" })`.
- **Expected:** the returned unit `state === "UNPUBLISHED"` (§5.3).

### D7. `astral_delete_unit` transitions to DELETED
- **Setup:** server with an authorized token; push unit `d1` (`state=PUBLISHED`,
  `revision=1`, `slug="d-one"`).
- **Action:** `astral_delete_unit({ unit_id: "d1" })`.
- **Expected:** the returned unit `state === "DELETED"`; the unit is absent from
  `astral_list_units()` (§5.3).

### D8. `astral_update_metadata` updates slug/title
- **Setup:** server with an authorized token; push unit `m1` (`state=DRAFT`,
  `revision=1`, `slug="m-one"`, `title="Old"`).
- **Action:** `astral_update_metadata({ unit_id: "m1", slug: "m-renamed",
  title: "New" })`.
- **Expected:** the returned unit `slug === "m-renamed"` and `title === "New"`
  (§5.3).

### D9. `astral_push_graph` creates a unit and honors `state`
- **Setup:** server with an authorized token.
- **Action:** `astral_push_graph({ schema_version: "provident-graph/1",
  unit_id: "n1", graph, revision: 1, slug: "n-one", source_tool: "emerald",
  state: "PUBLISHED" })`.
- **Expected:** the unit is created with `state === "PUBLISHED"` (the pushed
  `state` is honored on create, §5.2, GRAPH-PUSH-FORMAT).

### D10. `astral_upload_asset` uploads an asset under a unit's slug
- **Setup:** server with an authorized token; push a PUBLISHED unit `a1`
  (`slug="a-one"`).
- **Action:** `astral_upload_asset({ unit_id: "a1", asset_path: "css/site.css",
  content: "body{}" })`.
- **Expected:** returns the stored `Asset` with `path === "css/site.css"` and
  `content === "body{}"` (§5.6).

### D11. `astral_list_assets` lists a unit's assets
- **Setup:** unit `a1` with the asset `css/site.css` uploaded (D10).
- **Action:** `astral_list_assets({ unit_id: "a1" })`.
- **Expected:** returns the list containing the uploaded asset (§5.6).

### D12. `astral_set_site_config` sets the site config
- **Setup:** server with an authorized token.
- **Action:** `astral_set_site_config({ config: { title: "My Site" } })`.
- **Expected:** returns the stored `SiteConfig` with `title === "My Site"`
  (§5.7).

### D13. `astral_get_site_config` gets the site config
- **Setup:** server with an authorized token; site config set to
  `{ title: "My Site" }` (D12).
- **Action:** `astral_get_site_config()`.
- **Expected:** returns the stored `SiteConfig` with `title === "My Site"`
  (§5.7).

### D14. `astral_edit_graph` edits a unit's graph (feeds push ingestion)
- **Setup:** server with an authorized token; push unit `e1` (`state=PUBLISHED`,
  `revision=1`, `slug="e-one"`).
- **Action:** `astral_edit_graph({ unit_id: "e1", graph: <new graph> })`.
- **Expected:** the returned unit's `graph` is the new graph and `revision`
  advanced (the editor feeds the `provident-graph/1` ingestion, §5.5).

### D15. `astral_get_public_status` returns the read-only public status
- **Setup:** server with an authorized token; no domain configured.
- **Action:** `astral_get_public_status()`.
- **Expected:** returns the read-only `PublicStatus` (`{ domain?, tlsStatus,
  available, reason? }`) — `available === false`,
  `tlsStatus.state === "unavailable"`, `reason === "domain not configured"`
  (§5.8, §7.14).

---

## 3. §7.8 Carve-out — MCP access to security configuration

### D16. MCP call to a security-config tool fails with "not available via MCP"
- **Setup:** server with an authorized token.
- **Action:** call `astral_set_custom_domain`, `astral_configure_tls`, and
  `astral_configure_bridge` through the MCP endpoint.
- **Expected:** each fails with a "not available via MCP" error (§7.8,
  D4-CARVEOUT-SCOPE) — the security-configuration features are GUI-only and have
  no MCP tool. This is the D4 carve-out, not a defect.

---

## 4. Fail-states through the MCP surface

### D17. Unknown unit id on management operation (§7.13)
- **Setup:** server with an authorized token; no unit `ghost`.
- **Action:** `astral_get_unit`, `astral_publish_unit`, `astral_unpublish_unit`,
  `astral_delete_unit`, `astral_update_metadata`, `astral_upload_asset`, and
  `astral_list_assets` on `unit_id: "ghost"`.
- **Expected:** each is rejected (404 `unit not found`); no state change (§7.13).

### D18. Stale push (§7.3)
- **Setup:** server with an authorized token; push unit `st1` (`state=PUBLISHED`,
  `revision=5`, `slug="st-one"`).
- **Action:** re-push `st1` with a **different** graph and a `revision` **equal
  to** `5` (stale, ≤ stored).
- **Expected:** push rejected; the stored unit is unchanged — the monotonic
  `revision` is the authoritative ordering key, not wall-clock (§5.2, §7.3).

### D19. Path-traversal on asset upload (§7.6)
- **Setup:** server with an authorized token; push a PUBLISHED unit `pt1`
  (`slug="pt-one"`).
- **Action:** `astral_upload_asset({ unit_id: "pt1", asset_path: "../secret",
  content: "x" })`.
- **Expected:** rejected (400 `asset path traversal rejected`); no file outside
  the unit's asset namespace is stored (§7.6).

### D20. Duplicate slug (§7.9)
- **Setup:** server with an authorized token; push unit `dup1` (`state=PUBLISHED`,
  `revision=1`, `slug="shared"`).
- **Action:** push a new unit `dup2` (`state=PUBLISHED`, `revision=1`,
  `slug="shared"`).
- **Expected:** push rejected (409 `Duplicate slug`); `dup2` not created; `dup1`
  unchanged (§7.9).

### D21. Invalid state transition (§7.10)
- **Setup:** server with an authorized token; push unit `inv1` (`state=PUBLISHED`,
  `revision=1`, `slug="inv-one"`); delete it (→ DELETED).
- **Action:** `astral_publish_unit({ unit_id: "inv1" })` (DELETED→PUBLISHED, not
  in the valid set).
- **Expected:** rejected (409 `Invalid state transition`); the unit stays DELETED
  (§7.10).

### D22. Push to a DELETED unit id (§7.11)
- **Setup:** server with an authorized token; push unit `del1` (`state=PUBLISHED`,
  `revision=1`, `slug="del-one"`); delete it (→ DELETED).
- **Action:** re-push `del1` with a higher `revision`.
- **Expected:** push rejected (409 `push to a deleted unit is rejected`); the
  DELETED unit is not resurrected (§7.11).

### D23. Malformed graph payload (§7.12)
- **Setup:** server with an authorized token.
- **Action:** `astral_push_graph` with a `graph` that fails validation (e.g.
  `nodes` not an array of objects).
- **Expected:** push rejected (400 `malformed graph payload`); no unit created
  (§7.12).

### D24. Unsupported schema version (§7.1)
- **Setup:** server with an authorized token.
- **Action:** `astral_push_graph` with `schema_version: "provident-graph/2"`.
- **Expected:** push rejected (400 `unsupported schema version`); no unit created
  (§7.1).

### D25. Unauthorized push (§7.2)
- **Setup:** server with an authorized token.
- **Action:** call `astral_push_graph` (a) with no `Authorization` header and
  (b) with a wrong Bearer token.
- **Expected:** both rejected (401 unauthorized); no unit created (§7.2).

---

## 5. §5.4.1 HTTP surface

### D26. MCP endpoint is auth-gated
- **Setup:** server with an authorized token.
- **Action:** `POST /_astral/mcp` with (a) no `Authorization` header and (b) a
  wrong Bearer token.
- **Expected:** both return HTTP 401 (unauthorized) — every `/_astral/*` request
  must carry a valid Bearer token (§5.4.1).

### D27. Site-config GUI routes present + home route
- **Setup:** server with an authorized token.
- **Action:** `GET /_astral/site-config` (Bearer) and `POST /_astral/site-config`
  (Bearer, `{ title: "My Site" }`); `GET /` (public).
- **Expected:** the site-config GUI routes are present and auth-gated (200 with a
  valid token, 401 without); `GET /` returns the site-level home + navigation
  (§5.7, §5.4.1).

---

## 6. Scenario inventory + results

| # | Scenario | Spec anchor | Result |
| --- | --- | --- | --- |
| D1 | MCP surface exposes the 13 tools | §5.9 | **PASS** |
| D2 | The 3 security-config carve-outs are NOT exposed as MCP tools | §5.9/§7.8 | **PASS** |
| D3 | `astral_list_units` returns the unit list | §5.9/§5.3 | **PASS** |
| D4 | `astral_get_unit` returns a unit by id | §5.9/§5.3 | **PASS** |
| D5 | `astral_publish_unit` DRAFT→PUBLISHED | §5.9/§5.3 | **PASS** |
| D6 | `astral_unpublish_unit` PUBLISHED→UNPUBLISHED | §5.9/§5.3 | **PASS** |
| D7 | `astral_delete_unit` → DELETED | §5.9/§5.3 | **PASS** |
| D8 | `astral_update_metadata` updates slug/title | §5.9/§5.3 | **PASS** |
| D9 | `astral_push_graph` creates a unit, honors `state` | §5.9/§5.2 | **PASS** |
| D10 | `astral_upload_asset` uploads an asset | §5.9/§5.6 | **PASS** |
| D11 | `astral_list_assets` lists a unit's assets | §5.9/§5.6 | **PASS** |
| D12 | `astral_set_site_config` sets the site config | §5.9/§5.7 | **PASS** |
| D13 | `astral_get_site_config` gets the site config | §5.9/§5.7 | **PASS** |
| D14 | `astral_edit_graph` edits a unit's graph | §5.9/§5.5 | **PASS** |
| D15 | `astral_get_public_status` returns read-only status | §5.9/§5.8 | **PASS** |
| D16 | MCP call to a security-config tool → "not available via MCP" | §7.8 | **PASS** |
| D17 | Unknown unit id on management op | §7.13 | **PASS** |
| D18 | Stale push (monotonic revision) | §7.3 | **PASS** |
| D19 | Path-traversal on asset upload | §7.6 | **PASS** |
| D20 | Duplicate slug | §7.9 | **PASS** |
| D21 | Invalid state transition | §7.10 | **PASS** |
| D22 | Push to a DELETED unit id | §7.11 | **PASS** |
| D23 | Malformed graph payload | §7.12 | **PASS** |
| D24 | Unsupported schema version | §7.1 | **PASS** |
| D25 | Unauthorized push | §7.2 | **PASS** |
| D26 | MCP endpoint auth-gated | §5.4.1 | **PASS** |
| D27 | Site-config GUI routes present + home route | §5.4.1/§5.7 | **PASS** |

**Total: 27 scenarios — 27 PASS, 0 FAIL.**

---

## 7. Findings

**No FAIL.** All 27 Unit D scenarios pass against the live module
(`dist/server/index.js`, `createAstralServer`). The MCP surface is implemented
and exposed at `POST /_astral/mcp` (auth-gated), finalizing the PROVISIONAL
surface per decision MCP-SURFACE-DEFERRED.

**Notes (not failures):**
- **MCP error-status mapping is consistent with the HTTP surface for the
  push/edit fail-states.** The §5.4.1 error-mapping table pins the **HTTP**
  surface's status codes; the MCP endpoint (`POST /_astral/mcp`) is not listed in
  that table, so its status codes are not pinned by the docs. The Unit D
  adversarial pass (H6) resolved the earlier surface divergence: the shared outer
  HTTP handler now maps `StalePushError` and `DeletedUnitPushError` to **409** on
  **both** the HTTP push route and the MCP endpoint, and `InvalidStateTransitionError`
  (publish-on-DELETED) to **409** on both surfaces. The §5.4.1 table was updated
  to pin stale push (§7.3) and push to DELETED (§7.11) as **409**. Both outcomes
  satisfy the documented fail-state results (§7.3 "push rejected; error
  returned"; §7.10 "operation rejected; no state change; error returned"), so
  neither is a doc-vs-behavior contradiction.
- **`astral_edit_graph` on an unknown unit creates a new unit** (like a push)
  rather than returning unit-not-found. §7.13's unknown-unit list is
  get/publish/unpublish/delete/update-metadata/upload-asset/list-assets and does
  **not** include `astral_edit_graph`. The in-app editor (§5.5) "feeds the
  existing `astral_push_graph` ingestion", so edit_graph-on-unknown behaving as a
  push (new unit id → created) is consistent with the docs, not a gap.
- **"Exactly 13 tools" is verified by presence + absence, not enumeration.** The
  live MCP surface has **no `tools/list` discovery endpoint** (probed
  `list`/`tools/list`/`list_tools` all return 404 `unknown tool`). The 13-tool
  registry is therefore verified by confirming all 13 are recognized and that
  probed non-13 tools (`astral_bridge_status`, `astral_foo`) are absent. This is
  a documentation-level observation (no discovery method is pinned in §5.9), not
  a behavior contradiction.
- **`astral_push_graph` accepts an optional `state` argument** (honored on
  create, §5.2) even though the §5.9 signature lists only
  `(schema_version, unit_id, graph, revision, slug?, title?, source_tool)`. The
  `state` field is part of the push request contract (§5.2) and is honored on
  create, so its presence on the MCP tool is consistent with the docs.
