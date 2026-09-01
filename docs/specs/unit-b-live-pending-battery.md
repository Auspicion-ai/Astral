# Unit B — Authoring + Assets + Site: Live Pending Scenario Battery

- **Author:** Live-scenario runner (Unit B — Authoring + assets + site).
- **Status:** **VERIFIED / UN-PARKED (2026-09-01).** All 18 Unit B scenarios were
  un-parked and executed live against the MCP surface (Unit D) — **18/18 PASS**.
- **Revisit condition:** none — the Astral MCP surface (Unit D) is exposed and
  this battery is fully green.
- **Authority:** `docs/specs/unit-b-greens.md` (the green-scenario artifact);
  `docs/specs/astral-mvp-design.md` §5.9 (provisional MCP surface);
  `docs/decisions.md` (MCP-SURFACE-DEFERRED, D4-CARVEOUT-SCOPE);
  `docs/next-steps.md` (Unit D done).

---

## 1. Why this battery was parked (now un-parked)

> **UN-PARKED (2026-09-01):** Unit D exposed the MCP surface at
> `POST /_astral/mcp`. This battery was executed live against it — **18/18 PASS**.
> The historical "why parked" text below is retained for provenance.

The live-scenario gate attempts to follow the `*-greens.md` scenarios against
the **LIVE application using its MCP/UI tools**, exercising full MCP/UI feature
parity. The Astral MCP surface is **PROVISIONAL** (decision
**MCP-SURFACE-DEFERRED**, `docs/decisions.md`) and is finalized in **Unit D —
MCP surface**, which is **NOT yet built** (`docs/next-steps.md` lists Unit D as
`pending`, "Depends on Units A–C. Finalizes the provisional MCP surface.").

At the time of this run, **no Astral MCP tools are exposed to the runner**: the
runner's toolset contains no `astral_*` MCP tools, no Astral MCP server is
running, and the repository contains no MCP server/config surface. The
provisional MCP tool set in `docs/specs/astral-mvp-design.md` §5.9 is
documentation only — it is not yet implemented or exposed.

Because the live-scenario gate requires the MCP surface to exercise full
MCP/UI parity, **all 18 Unit B scenarios are parked** in this battery. Parked
scenarios are **NOT a failure** — this is the expected outcome while the MCP
surface is deferred. A later iteration of the live-scenario runner will execute
this battery once Unit D exposes the MCP surface.

---

## 2. MCP tool mapping (provisional, from `docs/specs/astral-mvp-design.md` §5.9)

Each Unit B behavior maps to the provisional MCP tool(s) it would exercise.
Serving scenarios exercise the **public HTTP serving surface** (`GET /`,
`GET /<slug>`, `GET /<slug>/<asset-path>`), which has **no MCP tool** — it is
the GUI/public web surface.

| Unit B behavior | Greens scenarios | Provisional MCP tool(s) |
| --- | --- | --- |
| Static-asset store — upload (§5.6) | B1, B12 (upload) | `astral_upload_asset` |
| Static-asset store — list (§5.6) | B2, B12 (list) | `astral_list_assets` |
| Static-asset store — serve (§5.6) | B3, B4, B5, B14, B15, B16, B17 | public HTTP serving surface `GET /<slug>/<asset-path>` (no MCP tool) |
| Site home + navigation (§5.7) | B6, B7, B8, B13 | public HTTP serving surface `GET /` (no MCP tool); site config via `astral_set_site_config` / `astral_get_site_config` |
| In-app Provident-graph editor (§5.5) | B9, B10, B11 | `astral_edit_graph` (editor output) → `astral_push_graph` (ingestion) |
| Page-not-found fail-state (§7.7) | B18 | public HTTP serving surface `GET /<slug>` (no MCP tool) |

**MCP tools required by this battery (4):** `astral_upload_asset`,
`astral_list_assets`, `astral_push_graph`, `astral_edit_graph`. The site
home/nav scenarios additionally reference `astral_set_site_config` /
`astral_get_site_config` for the site-level config surface (§5.7).

---

## 3. D4 carve-out note

Per decision **D4-CARVEOUT-SCOPE** (`docs/decisions.md`) and
`docs/specs/astral-mvp-design.md` §5.9, the following security-configuration
features are **GUI-only** and have **no MCP tool**: custom-domain config
(`astral_set_custom_domain`), TLS cert management (`astral_configure_tls`), and
Firmament bridge config (`astral_configure_bridge`). An MCP call attempting to
reach them fails with a "not available via MCP" error (§7.8).

These features are **out of Unit B scope** (they belong to Unit C — public
serving). Unit B's scenarios do not touch them. The carve-out is noted here so a
later iteration does not expect an MCP tool for any security-configuration
behavior.

---

## 4. Per-scenario verification steps (for the later iteration)

The later iteration should run the live Astral server (the built module
`dist/server/index.js`, exported `createAstralServer`), expose the MCP surface
(Unit D), and verify each scenario through the MCP tool(s) listed, cross-checked
against the live HTTP surface where the scenario specifies one. The exact HTTP
surface, asset-upload body shape, and home response shape are pinned in
`docs/specs/unit-b-greens.md` §0.

### 4.1 Static-asset store (§5.6)

- **B1 — Upload an asset under a unit's slug.** Push a PUBLISHED unit `b1`
  (`slug="b-one"`) via `astral_push_graph`. Call `astral_upload_asset("b1",
  "css/site.css", "body{color:red}")`. Expect the returned `Asset` has
  `path === "css/site.css"` and `content === "body{color:red}"`; cross-check
  `POST /_astral/units/b1/assets` returns HTTP 200 with the same asset.
- **B2 — List assets for a unit.** With `b1` holding `css/site.css` (B1), call
  `astral_list_assets("b1")`. Expect the list contains the uploaded asset
  (`css/site.css`); cross-check `GET /_astral/units/b1/assets` returns HTTP 200
  with the same list.
- **B3 — Serve an asset at `GET /<slug>/<asset-path>` for a PUBLISHED unit.**
  With `b1` (`PUBLISHED`, `slug="b-one"`) holding `css/site.css` =
  `body{color:red}`, `GET /b-one/css/site.css` returns HTTP 200 with content
  `body{color:red}`.
- **B4 — Asset under a non-PUBLISHED unit's slug → 404 (§7.7).** Push a DRAFT
  unit `b4` (`slug="b-four"`); upload asset `x.css` via `astral_upload_asset`.
  `GET /b-four/x.css` returns HTTP 404 (assets are served only for PUBLISHED
  units, §5.6).
- **B5 — Path-traversal rejected (§7.6).** With `b1` (`PUBLISHED`,
  `slug="b-one"`) holding an asset, `GET /b-one/../secret`,
  `GET /b-one/..%2fsecret`, `GET /b-one/%2e%2e/secret`,
  `GET /b-one/..%2Fsecret`, `GET /b-one/%2e%2e%2fsecret`,
  `GET /b-one/../../etc/passwd`, and `GET /b-one//etc/passwd` (absolute) are all
  rejected — no file outside the unit's asset namespace is served. Encoded `..`
  and absolute-path forms return HTTP 400 (explicit path-traversal rejection);
  raw `..` forms are normalized by the URL layer to a 404 (no file served).

### 4.2 Site home + navigation (§5.7)

- **B6 — `GET /` returns a home listing PUBLISHED units + navigation.** Push
  PUBLISHED units `b1` (`slug="b-one"`, `title="B One"`) and `b6`
  (`slug="b-six"`, `title="B Six"`). `GET /` returns HTTP 200; the home lists
  the PUBLISHED units' titles/slugs (`b-one`/`B One`, `b-six`/`B Six`) and the
  navigation links between them (`units` and `nav` arrays both contain the
  PUBLISHED units). Cross-check the site config via `astral_get_site_config`.
- **B7 — DRAFT / UNPUBLISHED / DELETED units excluded from home.** Push a DRAFT
  unit `b7d`, a PUBLISHED unit `b7u` then unpublish it (→ UNPUBLISHED), and a
  PUBLISHED unit `b7del` then delete it (→ DELETED). `GET /` returns HTTP 200;
  the home lists only PUBLISHED units — `b7d` (DRAFT), `b7u` (UNPUBLISHED), and
  `b7del` (DELETED) are absent from `units` and `nav`.
- **B8 — Empty state.** On a fresh server with no units, `GET /` returns HTTP
  200 with an empty listing (`units: []`, `nav: []`).

### 4.3 In-app Provident-graph editor (§5.5)

The editor is a **thin in-app authoring surface** that produces a Provident
graph and pushes it through the same `provident-graph/1` ingestion (§5.2),
reusing the pinned state machine and idempotency (§5.5). The editor has no
separate HTTP route; its output is the push ingestion. These scenarios model the
editor's output as a graph pushed through `astral_edit_graph` /
`astral_push_graph` and verify the ingestion honors state, monotonic `revision`,
and idempotency.

- **B9 — Editor push honors `state` (DRAFT stays DRAFT).** The editor produces a
  DRAFT graph and pushes it as a new unit `b9` (`state=DRAFT`, `revision=1`,
  `contentHash="hb9"`, `slug="b-nine"`). Expect outcome `created`; the unit is
  created `DRAFT` (the pushed `state` is honored on create, §5.2,
  GRAPH-PUSH-FORMAT).
- **B10 — Editor re-push with same contentHash → no-op (idempotency).** With
  unit `b9` (`DRAFT`, `revision=1`, `contentHash="hb9"`), re-push `b9` with the
  **same** `contentHash="hb9"` and `revision=1`. Expect outcome `noop`; the
  unit's `state` is unchanged (`DRAFT`) — the idempotency discriminator
  `(unitId, contentHash)` makes the re-push a no-op (IDEMPOTENCY-DISCRIMINATOR,
  §5.2).
- **B11 — Editor push with stale `revision` → rejected (monotonic revision).**
  Push unit `b11` (`PUBLISHED`, `revision=5`, `contentHash="ha"`). Re-push `b11`
  with a **different** `contentHash="hb"` and a `revision` **equal to** `5`
  (stale, ≤ stored). Expect push rejected (HTTP 400); the stored unit is
  unchanged — the monotonic `revision` is the authoritative ordering key, not
  wall-clock (§5.2, §7.3).

### 4.4 HTTP surface (§5.4.1)

- **B12 — Asset management routes under `/_astral/*` are auth-gated.** With
  unit `b1` holding an asset, `GET /_astral/units/b1/assets` and
  `POST /_astral/units/b1/assets` with (a) no `Authorization` header and (b) a
  wrong Bearer token each return HTTP 401 (unauthorized) — every `/_astral/*`
  request must carry a valid Bearer token (§5.4.1). Cross-check the MCP tools
  `astral_upload_asset` / `astral_list_assets` reject an unauthenticated call.
- **B13 — Home route is public.** With a PUBLISHED unit, `GET /` with no
  `Authorization` header returns HTTP 200 — the home route is public (not under
  `/_astral/*`).
- **B14 — Asset-serving route is public.** With `b1` (`PUBLISHED`,
  `slug="b-one"`) holding `css/site.css`, `GET /b-one/css/site.css` with no
  `Authorization` header returns HTTP 200 — the asset-serving route is public
  (not under `/_astral/*`).

### 4.5 Fail-states (§7.4–§7.7)

- **B15 — §7.4 XSS — served content/asset must not execute untrusted script.**
  With `b1` (`PUBLISHED`, `slug="b-one"`), upload an asset `evil.js` whose
  content is `<script>alert(1)</script>`. `GET /b-one/evil.js` and `GET /b-one`
  must not execute untrusted script. The unit is served as `application/json` (a
  `HostedUnit`, not executable HTML); the asset is served as
  `application/octet-stream` (not `text/html`), so a browser does not
  render/execute the embedded `<script>` (§7.4).
- **B16 — §7.5 SSRF — no server-side fetch to internal/private addresses.**
  With `b1` (`PUBLISHED`, `slug="b-one"`), upload an asset `ref.txt` whose
  content references an internal/private address
  (`http://127.0.0.1:9999/secret`). `GET /b-one/ref.txt` serves the stored bytes
  as-is; the server performs **no server-side fetch** to the internal/private
  address. No internal/private address is reachable through the public-serving
  path (§7.5).
- **B17 — §7.6 Path-traversal — no file outside the asset namespace is served.**
  With `b1` (`PUBLISHED`, `slug="b-one"`) holding an asset, `GET
  /<slug>/<asset-path>` requests using `..`, absolute, or encoded traversal (see
  B5) are all rejected; no file outside the unit's asset namespace is served
  (§7.6).
- **B18 — §7.7 Page not found — non-PUBLISHED / absent slug → 404.** With a
  DRAFT unit `b4` (`slug="b-four"`) and no unit at `no-such-slug`, `GET
  /no-such-slug` and `GET /b-four` both return HTTP 404 (page-not-found) — a
  slug with no PUBLISHED unit (absent, or DRAFT/UNPUBLISHED/DELETED) returns 404
  (§7.7, §5.4).

---

## 5. Scenario inventory (un-parked)

| # | Scenario | MCP/UI tool required | Status |
| --- | --- | --- | --- |
| B1 | Upload an asset under a unit's slug | `astral_upload_asset` | VERIFIED |
| B2 | List assets for a unit | `astral_list_assets` | VERIFIED |
| B3 | Serve an asset at `GET /<slug>/<asset-path>` (PUBLISHED) | public HTTP `GET /<slug>/<asset-path>` | VERIFIED |
| B4 | Asset under a non-PUBLISHED unit's slug → 404 | public HTTP `GET /<slug>/<asset-path>` | VERIFIED |
| B5 | Path-traversal (`..`, absolute, encoded) rejected | public HTTP `GET /<slug>/<asset-path>` | VERIFIED |
| B6 | `GET /` home lists PUBLISHED units + navigation | public HTTP `GET /` + `astral_get_site_config` | VERIFIED |
| B7 | DRAFT/UNPUBLISHED/DELETED excluded from home | public HTTP `GET /` + `astral_get_site_config` | VERIFIED |
| B8 | Empty home state | public HTTP `GET /` + `astral_get_site_config` | VERIFIED |
| B9 | Editor push honors `state` (DRAFT stays DRAFT) | `astral_edit_graph` / `astral_push_graph` | VERIFIED |
| B10 | Editor re-push same contentHash → no-op (idempotency) | `astral_edit_graph` / `astral_push_graph` | VERIFIED |
| B11 | Editor push stale `revision` → rejected (monotonic) | `astral_edit_graph` / `astral_push_graph` | VERIFIED |
| B12 | Asset management routes auth-gated | `astral_upload_asset` / `astral_list_assets` | VERIFIED |
| B13 | Home route public | public HTTP `GET /` | VERIFIED |
| B14 | Asset-serving route public | public HTTP `GET /<slug>/<asset-path>` | VERIFIED |
| B15 | §7.4 XSS — served content/asset does not execute script | public HTTP `GET /<slug>/<asset-path>` + `GET /<slug>` | VERIFIED |
| B16 | §7.5 SSRF — no server-side fetch to internal/private address | public HTTP `GET /<slug>/<asset-path>` | VERIFIED |
| B17 | §7.6 Path-traversal — no file outside namespace served | public HTTP `GET /<slug>/<asset-path>` | VERIFIED |
| B18 | §7.7 Page not found — non-PUBLISHED/absent → 404 | public HTTP `GET /<slug>` | VERIFIED |

**Total: 18 / 18 VERIFIED (un-parked, executed live against the Unit D MCP
surface).** No scenario failed.
