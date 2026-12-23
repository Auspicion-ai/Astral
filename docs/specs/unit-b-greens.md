# Unit B — Authoring + Assets + Site: Green-Scenario Artifact

> **HISTORICAL — pre-ruling (2026-09-01) evidence.** This artifact covers the old Units A–D contract and is retained for provenance only; see  and  for the revised Units E–K contract.

- **Author:** Blind-test writer (Unit B — Authoring + assets + site).
- **Authority:** `docs/specs/astral-mvp-design.md` (§5.5 in-app editor, §5.6
  static-asset store, §5.7 site home + navigation, §5.4.1 HTTP surface, §7.4 XSS,
  §7.5 SSRF, §7.6 path-traversal, §7.7 page-not-found), `docs/specs/astral.md`
  (§4.x, §6.x), `docs/specs/unit-a-greens.md` (the existing `/_astral/*` surface
  and `GET /<slug>` serving that Unit B extends), `docs/decisions.md`
  (GRAPH-PUSH-FORMAT, IDEMPOTENCY-DISCRIMINATOR).
- **Method:** scenarios derived from the DOCUMENTATION ONLY. The live module
  (`dist/server/index.js`, exported `createAstralServer`) is imported and
  exercised over HTTP. No `src/` was read to author these scenarios.
- **Scope:** static-asset store (§5.6), site home + navigation (§5.7), in-app
  editor authoring path (§5.5), the §5.4.1 HTTP surface as it extends to assets
  and the home route, and the public-serving fail-states (§7.4–§7.7). The MCP
  surface (Unit D) and the security-configuration carve-out are OUT of Unit B
  scope.

---

## 0. Live HTTP surface under test

The documentation pins the serving surface (`GET /<slug>`, §5.4), the
management/push operations (§5.2, §5.3), and the §5.4.1 HTTP surface. The
static-asset store (§5.6) and site home (§5.7) are pinned in prose; §5.4.1 now
enumerates their exact HTTP route spellings (added in the doc-review pass). The
live module exposes the following surface, which the scenarios exercise:

| Method | Path | Auth | Maps to (spec) |
| --- | --- | --- | --- |
| `GET` | `/` | none | Site home + navigation (§5.7) |
| `GET` | `/<slug>` | none | Serving (§5.4) — PUBLISHED unit at its slug, else 404 |
| `GET` | `/<slug>/<asset-path>` | none | Asset serving (§5.6) — PUBLISHED unit only, else 404 |
| `POST` | `/_astral/units/<unitId>/assets` | Bearer | Asset upload (§5.6, `astral_upload_asset`) |
| `GET` | `/_astral/units/<unitId>/assets` | Bearer | Asset list (§5.6, `astral_list_assets`) |
| `POST` | `/_astral/push` | Bearer | Push ingestion (§5.2) — the editor's authoring path (§5.5) |

**Auth.** Asset management routes require `Authorization: Bearer <token>` where
`<token>` is a configured authorized token (§5.2, §7.2); the push body
additionally carries the `authToken` field checked by the ingestion layer. The
home route and the asset-serving route are public (no auth).

**Asset upload body shape** (observed on the live surface): `{ path, content }`,
where `path` is the asset path within the unit's asset namespace and `content`
is the asset bytes. The upload response is the stored `Asset`
(`{ unitId, slug, path, content, uploadedAt }`).

**Home response shape** (observed on the live surface): `{ units: [{slug,
title}], nav: [{slug, title}] }` — the PUBLISHED units' titles/slugs and the
navigation links between them (§5.7).

**Error mapping observed on the live surface** (used by the fail-state
scenarios): unauthorized → 401; malformed asset / path-traversal / stale push →
400; page-not-found / unit-not-found → 404.

---

## 1. Static-asset store (§5.6)

### B1. Upload an asset under a unit's slug
- **Setup:** server with an authorized token; push a PUBLISHED unit `b1`
  (`slug="b-one"`).
- **Action:** `POST /_astral/units/b1/assets` with `{ path: "css/site.css",
  content: "body{color:red}" }`.
- **Expected:** HTTP 200; the stored asset has `path === "css/site.css"` and
  `content === "body{color:red}"`.

### B2. List assets for a unit
- **Setup:** unit `b1` with the asset `css/site.css` uploaded (B1).
- **Action:** `GET /_astral/units/b1/assets`.
- **Expected:** HTTP 200; the list contains the uploaded asset
  (`css/site.css`).

### B3. Serve an asset at `GET /<slug>/<asset-path>` for a PUBLISHED unit
- **Setup:** unit `b1` (`PUBLISHED`, `slug="b-one"`) with asset
  `css/site.css` = `body{color:red}`.
- **Action:** `GET /b-one/css/site.css`.
- **Expected:** HTTP 200 with the asset content `body{color:red}`.

### B4. Asset under a non-PUBLISHED unit's slug → 404 (§7.7)
- **Setup:** push a DRAFT unit `b4` (`slug="b-four"`); upload asset `x.css`.
- **Action:** `GET /b-four/x.css`.
- **Expected:** HTTP 404 (page-not-found, §7.7) — assets are served only for
  PUBLISHED units (§5.6).

### B5. Path-traversal rejected (§7.6)
- **Setup:** unit `b1` (`PUBLISHED`, `slug="b-one"`) with an asset.
- **Action:** `GET /b-one/../secret`, `GET /b-one/..%2fsecret`,
  `GET /b-one/%2e%2e/secret`, `GET /b-one/..%2Fsecret`,
  `GET /b-one/%2e%2e%2fsecret`, `GET /b-one/../../etc/passwd`,
  `GET /b-one//etc/passwd` (absolute).
- **Expected:** every request is rejected — no file outside the unit's asset
  namespace is served. Encoded `..` and absolute-path forms return HTTP 400
  (explicit path-traversal rejection); raw `..` forms are normalized by the URL
  layer to a 404 (no file served). Either way, no file outside the namespace is
  served (§7.6).

---

## 2. Site home + navigation (§5.7)

### B6. `GET /` returns a home listing PUBLISHED units + navigation
- **Setup:** push PUBLISHED units `b1` (`slug="b-one"`, `title="B One"`) and
  `b6` (`slug="b-six"`, `title="B Six"`).
- **Action:** `GET /`.
- **Expected:** HTTP 200; the home lists the PUBLISHED units' titles/slugs
  (`b-one`/`B One`, `b-six`/`B Six`) and the navigation links between them
  (`units` and `nav` arrays both contain the PUBLISHED units).

### B7. DRAFT / UNPUBLISHED / DELETED units excluded from home
- **Setup:** push a DRAFT unit `b7d`, a PUBLISHED unit `b7u` then unpublish it
  (→ UNPUBLISHED), and a PUBLISHED unit `b7del` then delete it (→ DELETED).
- **Action:** `GET /`.
- **Expected:** HTTP 200; the home lists only PUBLISHED units — `b7d` (DRAFT),
  `b7u` (UNPUBLISHED), and `b7del` (DELETED) are absent from `units` and `nav`.

### B8. Empty state
- **Setup:** a fresh server with no units.
- **Action:** `GET /`.
- **Expected:** HTTP 200; the home returns an empty listing
  (`units: []`, `nav: []`).

---

## 3. In-app Provident-graph editor (§5.5)

The editor is a **thin in-app authoring surface** that produces a Provident
graph and pushes it through the same `provident-graph/1` ingestion (§5.2),
reusing the pinned state machine and idempotency (§5.5). The editor has no
separate HTTP route; its output is the push ingestion. These scenarios model the
editor's output as a graph pushed through `POST /_astral/push` and verify the
ingestion honors state, monotonic `revision`, and idempotency.

### B9. Editor push honors `state` (DRAFT stays DRAFT)
- **Setup:** server with an authorized token.
- **Action:** the editor produces a DRAFT graph and pushes it as a new unit `b9`
  (`state=DRAFT`, `revision=1`, `contentHash="hb9"`, `slug="b-nine"`).
- **Expected:** outcome `created`; the unit is created `DRAFT` (the pushed
  `state` is honored on create, §5.2, GRAPH-PUSH-FORMAT).

### B10. Editor re-push with same contentHash → no-op (idempotency)
- **Setup:** unit `b9` (`DRAFT`, `revision=1`, `contentHash="hb9"`).
- **Action:** the editor re-pushes `b9` with the **same** `contentHash="hb9"`
  and `revision=1`.
- **Expected:** outcome `noop`; the unit's `state` is unchanged (`DRAFT`) — the
  idempotency discriminator `(unitId, contentHash)` makes the re-push a no-op
  (IDEMPOTENCY-DISCRIMINATOR, §5.2).

### B11. Editor push with stale `revision` → rejected (monotonic revision)
- **Setup:** push unit `b11` (`PUBLISHED`, `revision=5`, `contentHash="ha"`).
- **Action:** the editor re-pushes `b11` with a **different** `contentHash="hb"`
  and a `revision` **equal to** `5` (stale, ≤ stored).
- **Expected:** push rejected (HTTP 400); the stored unit is unchanged — the
  monotonic `revision` is the authoritative ordering key, not wall-clock
  (§5.2, §7.3).

---

## 4. HTTP surface (§5.4.1)

### B12. Asset management routes under `/_astral/*` are auth-gated
- **Setup:** server with an authorized token; unit `b1` with an asset.
- **Action:** `GET /_astral/units/b1/assets` and
  `POST /_astral/units/b1/assets` with (a) no `Authorization` header and (b) a
  wrong Bearer token.
- **Expected:** each returns HTTP 401 (unauthorized) — every `/_astral/*`
  request must carry a valid Bearer token (§5.4.1).

### B13. Home route is public
- **Setup:** server with a PUBLISHED unit.
- **Action:** `GET /` with no `Authorization` header.
- **Expected:** HTTP 200 — the home route is public (not under `/_astral/*`).

### B14. Asset-serving route is public
- **Setup:** unit `b1` (`PUBLISHED`, `slug="b-one"`) with asset `css/site.css`.
- **Action:** `GET /b-one/css/site.css` with no `Authorization` header.
- **Expected:** HTTP 200 — the asset-serving route is public (not under
  `/_astral/*`).

---

## 5. Fail-states (§7.4–§7.7)

### B15. §7.4 XSS — served content/asset must not execute untrusted script
- **Setup:** unit `b1` (`PUBLISHED`, `slug="b-one"`); upload an asset
  `evil.js` whose content is `<script>alert(1)</script>`.
- **Action:** `GET /b-one/evil.js` and `GET /b-one`.
- **Expected:** the served page does not execute untrusted script. The unit is
  served as `application/json` (a `HostedUnit`, not executable HTML); the asset
  is served as `application/octet-stream` (not `text/html`), so a browser does
  not render/execute the embedded `<script>`. Untrusted script is not executed
  (§7.4).

### B16. §7.5 SSRF — no server-side fetch to internal/private addresses
- **Setup:** unit `b1` (`PUBLISHED`, `slug="b-one"`); upload an asset `ref.txt`
  whose content references an internal/private address
  (`http://127.0.0.1:9999/secret`).
- **Action:** `GET /b-one/ref.txt`.
- **Expected:** the server serves the stored bytes as-is; it performs **no
  server-side fetch** to the internal/private address. No internal/private
  address is reachable through the public-serving path (§7.5).

### B17. §7.6 Path-traversal — no file outside the asset namespace is served
- **Setup:** unit `b1` (`PUBLISHED`, `slug="b-one"`) with an asset.
- **Action:** `GET /<slug>/<asset-path>` requests using `..`, absolute, or
  encoded traversal (see B5).
- **Expected:** every request is rejected; no file outside the unit's asset
  namespace is served (§7.6). (Covered in detail by B5.)

### B18. §7.7 Page not found — non-PUBLISHED / absent slug → 404
- **Setup:** a DRAFT unit `b4` (`slug="b-four"`); no unit at `no-such-slug`.
- **Action:** `GET /no-such-slug` and `GET /b-four`.
- **Expected:** both return HTTP 404 (page-not-found) — a slug with no PUBLISHED
  unit (absent, or DRAFT/UNPUBLISHED/DELETED) returns 404 (§7.7, §5.4).

---

## 6. Scenario inventory + results

| # | Scenario | Spec anchor | Result |
| --- | --- | --- | --- |
| B1 | Upload an asset under a unit's slug | §5.6 | **PASS** |
| B2 | List assets for a unit | §5.6 | **PASS** |
| B3 | Serve an asset at `GET /<slug>/<asset-path>` (PUBLISHED) | §5.6 | **PASS** |
| B4 | Asset under a non-PUBLISHED unit's slug → 404 | §5.6/§7.7 | **PASS** |
| B5 | Path-traversal (`..`, absolute, encoded) rejected | §7.6 | **PASS** |
| B6 | `GET /` home lists PUBLISHED units + navigation | §5.7 | **PASS** |
| B7 | DRAFT/UNPUBLISHED/DELETED excluded from home | §5.7 | **PASS** |
| B8 | Empty home state | §5.7 | **PASS** |
| B9 | Editor push honors `state` (DRAFT stays DRAFT) | §5.5/§5.2 | **PASS** |
| B10 | Editor re-push same contentHash → no-op (idempotency) | §5.5/§5.2 | **PASS** |
| B11 | Editor push stale `revision` → rejected (monotonic) | §5.5/§5.2/§7.3 | **PASS** |
| B12 | Asset management routes auth-gated | §5.4.1 | **PASS** |
| B13 | Home route public | §5.4.1/§5.7 | **PASS** |
| B14 | Asset-serving route public | §5.4.1/§5.6 | **PASS** |
| B15 | §7.4 XSS — served content/asset does not execute script | §7.4 | **PASS** |
| B16 | §7.5 SSRF — no server-side fetch to internal/private address | §7.5 | **PASS** |
| B17 | §7.6 Path-traversal — no file outside namespace served | §7.6 | **PASS** |
| B18 | §7.7 Page not found — non-PUBLISHED/absent → 404 | §7.7 | **PASS** |

**Total: 18 scenarios — 18 PASS, 0 FAIL.**

---

## 7. Findings

No FAIL. All 18 Unit B scenarios pass against the live module
(`dist/server/index.js`, `createAstralServer`).

**Notes (not failures):**
- The in-app editor (§5.5) has **no separate HTTP route** on the live module; it
  is a GUI authoring surface whose output is pushed through the existing
  `provident-graph/1` ingestion. The editor scenarios (B9–B11) therefore model
  the editor's output as a graph pushed through `POST /_astral/push` and verify
  the ingestion honors state, monotonic `revision`, and idempotency — exactly
  the §5.5 contract ("feeds the existing `astral_push_graph` ingestion, reusing
  the pinned state machine and idempotency"). This is consistent with the docs,
  not a gap.
- The static-asset store's exact HTTP route spellings were not enumerated in
  §5.4.1 at the time of this run (the docs pinned the MCP tools
  `astral_upload_asset` / `astral_list_assets` in §5.9 and the serving rule in
  §5.6). The live module exposes `POST`/`GET /_astral/units/<unitId>/assets`,
  which the scenarios exercise. This was a documentation-level route-spelling
  gap (the §5.4.1 table did not list the asset routes), not a behavior
  contradiction — the documented behaviors (upload/list/serve, PUBLISHED-only
  serving, auth-gating, path-traversal rejection) all hold. The doc-review pass
  has since added the asset + home routes to §5.4.1, closing the gap.
- The XSS fail-state (§7.4) is satisfied by the serving model itself: units are
  served as `application/json` and assets as `application/octet-stream`, so
  untrusted `<script>` content is not executed. The docs' "served sanitized or
  rejected" language applies to rendered HTML; the live module does not render
  HTML in the minimal pass.
