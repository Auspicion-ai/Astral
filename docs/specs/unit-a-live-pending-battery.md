# Unit A — Core Webhost: Live Pending Scenario Battery

- **Author:** Live-scenario runner (Unit A — Core webhost).
- **Status:** **VERIFIED / UN-PARKED (2026-09-01).** All 29 Unit A scenarios were
  un-parked and executed live against the MCP surface (Unit D) — **29/29 PASS**.
- **Revisit condition:** none — the Astral MCP surface (Unit D) is exposed and
  this battery is fully green.
- **Authority:** `docs/specs/unit-a-greens.md` (the green-scenario artifact);
  `docs/specs/astral-mvp-design.md` §5.9 (provisional MCP surface);
  `docs/decisions.md` (MCP-SURFACE-DEFERRED, D4-CARVEOUT-SCOPE);
  `docs/next-steps.md` (Unit D done).

---

## 1. Why this battery was parked (now un-parked)

> **UN-PARKED (2026-09-01):** Unit D exposed the MCP surface at
> `POST /_astral/mcp`. This battery was executed live against it — **29/29 PASS**.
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
MCP/UI parity, **all 29 Unit A scenarios are parked** in this battery. Parked
scenarios are **NOT a failure** — this is the expected outcome while the MCP
surface is deferred. A later iteration of the live-scenario runner will execute
this battery once Unit D exposes the MCP surface.

---

## 2. MCP tool mapping (provisional, from `docs/specs/astral-mvp-design.md` §5.9)

Each Unit A behavior maps to the provisional MCP tool(s) it would exercise.
Serving scenarios exercise the **public HTTP serving surface** (`GET /<slug>`),
which has **no MCP tool** — it is the GUI/public web surface.

| Unit A behavior | Greens scenarios | Provisional MCP tool(s) |
| --- | --- | --- |
| Push ingestion (§5.2) | S1–S6, S19–S21, S23, S25, S26 | `astral_push_graph` |
| List units (§5.3) | S7 | `astral_list_units` |
| Get unit (§5.3) | S8, S27 (get) | `astral_get_unit` |
| Publish unit (§5.3) | S9–S11, S24, S27 (publish) | `astral_publish_unit` |
| Unpublish unit (§5.3) | S12–S13, S27 (unpublish) | `astral_unpublish_unit` |
| Delete unit (§5.3) | S14–S15, S27 (delete) | `astral_delete_unit` |
| Update metadata (§5.3) | S16, S27 (metadata) | `astral_update_metadata` |
| Serving (§5.4) | S17, S18, S22, S28 | public HTTP serving surface `GET /<slug>` (no MCP tool) |
| Management/push HTTP surface (§5.2/§5.3) | S29 | all management/push MCP tools above |

**MCP tools required by this battery (7):** `astral_push_graph`,
`astral_list_units`, `astral_get_unit`, `astral_publish_unit`,
`astral_unpublish_unit`, `astral_delete_unit`, `astral_update_metadata`.

---

## 3. D4 carve-out note

Per decision **D4-CARVEOUT-SCOPE** (`docs/decisions.md`) and
`docs/specs/astral-mvp-design.md` §5.9, the following security-configuration
features are **GUI-only** and have **no MCP tool**: custom-domain config
(`astral_set_custom_domain`), TLS cert management (`astral_configure_tls`), and
Firmament bridge config (`astral_configure_bridge`). An MCP call attempting to
reach them fails with a "not available via MCP" error (§7.8).

These features are **out of Unit A scope** (they belong to Unit C — public
serving). Unit A's scenarios do not touch them. The carve-out is noted here so a
later iteration does not expect an MCP tool for any security-configuration
behavior.

---

## 4. Per-scenario verification steps (for the later iteration)

The later iteration should run the live Astral server (the built module
`dist/server/index.js`, exported `createAstralServer`), expose the MCP surface
(Unit D), and verify each scenario through the MCP tool(s) listed, cross-checked
against the live HTTP surface where the scenario specifies one. The exact HTTP
surface and push request shape are pinned in `docs/specs/unit-a-greens.md` §0.

### 4.1 Push ingestion — happy paths (§5.2) — via `astral_push_graph`

- **S1 — New PUBLISHED auto-publishes.** Call `astral_push_graph` with
  `schema_version="provident-graph/1"`, `unit_id="u1"`, `state=PUBLISHED`,
  `revision=1`, `content_hash="h1"`, a valid graph, `slug="one"`,
  `title="One"`, `source_tool="emerald"`. Expect outcome `created`, returned
  unit `state === "PUBLISHED"`; then `GET /one` returns HTTP 200 with the unit.
- **S2 — New DRAFT stays DRAFT.** Call `astral_push_graph` for `u2` with
  `state=DRAFT`, `revision=1`, `content_hash="h2"`, valid graph, `slug="two"`.
  Expect outcome `created`, unit `state === "DRAFT"`; `GET /two` returns HTTP 404.
- **S3 — Slug derived from unit id when omitted.** Call `astral_push_graph` for
  `u3` with `state=DRAFT`, `revision=1`, `content_hash="h3"`, valid graph, and
  **no `slug`**. Expect outcome `created`, returned unit `slug === "u3"`.
- **S4 — Same contentHash → no-op.** Push `u4` (`state=PUBLISHED`,
  `revision=1`, `content_hash="h4"`, `slug="four"`); re-push with the **same**
  `content_hash="h4"` and `revision=1`. Expect outcome `noop`, unit `state`
  unchanged (`PUBLISHED`), `revision` unchanged (`1`), `GET /four` still serves.
- **S5 — Different contentHash + higher revision → update, state unchanged.**
  Push `u5` (`state=PUBLISHED`, `revision=1`, `content_hash="h5a"`,
  `slug="five"`); re-push with `content_hash="h5b"`, `revision=2`, different
  graph. Expect outcome `updated`, `revision === 2`, `content_hash === "h5b"`,
  `state` unchanged (`PUBLISHED`), `GET /five` serves the new graph.
- **S6 — Honored `state` on create.** Push `u6a` with `state=PUBLISHED` and
  `u6b` with `state=DRAFT` (both `revision=1`). Expect `u6a` created `PUBLISHED`
  and `u6b` created `DRAFT`.

### 4.2 Management surface (§5.3)

- **S7 — List returns non-DELETED units, revision-ascending.** Push `m1`
  (`revision=1`, `DRAFT`), `m2` (`revision=3`, `PUBLISHED`), `m3` (`revision=2`,
  `DRAFT`); delete `m2`. Call `astral_list_units`. Expect only `m1`, `m3`,
  ordered by `revision` ascending (`m1` rev 1, then `m3` rev 2); `m2` absent.
- **S8 — Get unit.** Push `g1` (`DRAFT`, `revision=1`, `slug="g-one"`). Call
  `astral_get_unit("g1")`. Expect the unit's metadata and graph (`unitId`,
  `slug`, `state`, `revision`, `graph`).
- **S9 — Publish DRAFT → PUBLISHED.** Push `p1` (`DRAFT`, `revision=1`,
  `slug="p-one"`). Call `astral_publish_unit("p1")`. Expect `state ===
  "PUBLISHED"`; `GET /p-one` returns HTTP 200.
- **S10 — Publish UNPUBLISHED → PUBLISHED.** Push `p2` (`PUBLISHED`,
  `revision=1`, `slug="p-two"`); unpublish it (→ UNPUBLISHED). Call
  `astral_publish_unit("p2")`. Expect `state === "PUBLISHED"`; `GET /p-two`
  returns HTTP 200.
- **S11 — Publish PUBLISHED → no-op.** Push `p3` (`PUBLISHED`, `revision=1`,
  `slug="p-three"`). Call `astral_publish_unit("p3")`. Expect success (no
  error); `state` stays `PUBLISHED`.
- **S12 — Unpublish PUBLISHED → UNPUBLISHED.** Push `q1` (`PUBLISHED`,
  `revision=1`, `slug="q-one"`). Call `astral_unpublish_unit("q1")`. Expect
  `state === "UNPUBLISHED"`; `GET /q-one` returns HTTP 404.
- **S13 — Unpublish non-PUBLISHED → no-op.** Push `q2` (`DRAFT`, `revision=1`,
  `slug="q-two"`). Call `astral_unpublish_unit("q2")`. Expect success (no
  error); `state` stays `DRAFT`.
- **S14 — Delete → DELETED.** Push `d1` (`PUBLISHED`, `revision=1`,
  `slug="d-one"`). Call `astral_delete_unit("d1")`. Expect `state ===
  "DELETED"`; absent from `astral_list_units`; `GET /d-one` returns HTTP 404.
- **S15 — Delete DELETED → no-op.** Push `d2`, delete it (→ DELETED). Call
  `astral_delete_unit("d2")` again. Expect success (no error); `state` stays
  `DELETED`.
- **S16 — Update metadata.** Push `m4` (`DRAFT`, `revision=1`,
  `slug="m-four"`, `title="Old"`). Call `astral_update_metadata("m4",
  slug="m-renamed", title="New")`. Expect `slug === "m-renamed"` and `title ===
  "New"`.

### 4.3 Serving (§5.4) — via public HTTP serving surface `GET /<slug>`

- **S17 — PUBLISHED served at slug.** Push `s1` (`PUBLISHED`, `revision=1`,
  `slug="serve-me"`). `GET /serve-me` returns HTTP 200 with the unit.
- **S18 — DRAFT / UNPUBLISHED / DELETED / absent → 404.** Push `s2` (`DRAFT`,
  `slug="s-draft"`), `s3` (`PUBLISHED`, `slug="s-pub"` then unpublish →
  UNPUBLISHED), `s4` (`PUBLISHED`, `slug="s-del"` then delete → DELETED). `GET
  /s-draft`, `GET /s-pub`, `GET /s-del`, and `GET /no-such-slug` all return HTTP
  404.
- **S22 — Page not found.** With no PUBLISHED unit at a slug, `GET
  /missing-page` returns HTTP 404.
- **S28 — `GET /<slug>` serving surface.** Push a PUBLISHED unit `srv1`
  (`slug="srv-one"`). `GET /srv-one` returns HTTP 200 with the unit; a
  non-PUBLISHED or absent slug returns HTTP 404 (covered by S18/S22).

### 4.4 Fail-states (§7.1–§7.3, §7.7, §7.9–§7.13)

- **S19 — §7.1 Unsupported schema version.** Call `astral_push_graph` with
  `schema_version="provident-graph/2"`. Expect push rejected (HTTP 400); no unit
  created.
- **S20 — §7.2 Unauthorized push.** (a) Push with no `Authorization` header;
  (b) push with a Bearer header but a body `authToken` that is not an authorized
  token. Expect both rejected; no unit created. (a) HTTP 401; (b) HTTP 400.
- **S21 — §7.3 Stale revision.** Push `st1` (`PUBLISHED`, `revision=5`,
  `content_hash="a"`, `slug="st-one"`). Re-push with `content_hash="b"` and
  `revision=5` (equal), then `revision=4` (lower). Expect both rejected (HTTP
  400); stored unit unchanged (`revision=5`, `content_hash="a"`); `GET /st-one`
  still serves the original.
- **S23 — §7.9 Duplicate slug.** Push `dup1` (`PUBLISHED`, `revision=1`,
  `slug="shared"`). Push new `dup2` (`PUBLISHED`, `revision=1`,
  `slug="shared"`). Expect push rejected (HTTP 409 duplicate slug); `dup2` not
  created; `dup1` unchanged.
- **S24 — §7.10 Invalid state transition.** Push `inv1` (`PUBLISHED`,
  `revision=1`, `slug="inv-one"`); delete it (→ DELETED). Call
  `astral_publish_unit("inv1")` (DELETED→PUBLISHED, not in the valid set).
  Expect rejected (HTTP 409 invalid state transition); unit stays `DELETED`.
- **S25 — §7.11 Push to a DELETED unit id.** Push `del1` (`PUBLISHED`,
  `revision=1`, `slug="del-one"`); delete it (→ DELETED). Re-push `del1` with a
  new `content_hash` and higher `revision`. Expect push rejected (HTTP 400); the
  DELETED unit is not resurrected (still DELETED, not served).
- **S26 — §7.12 Malformed graph payload.** Call `astral_push_graph` with a
  `graph` that fails validation (e.g. missing `nodes`/`edges`, or `nodes` not an
  array of objects). Expect push rejected (HTTP 400); no unit created.
- **S27 — §7.13 Unknown unit id on management operation.** With no unit
  `ghost`, call `astral_get_unit("ghost")`, `astral_publish_unit("ghost")`,
  `astral_unpublish_unit("ghost")`, `astral_delete_unit("ghost")`,
  `astral_update_metadata("ghost", ...)`. Expect each rejected (HTTP 404
  unit-not-found); no state change.

### 4.5 Server surface (§5.4 + management/push HTTP)

- **S29 — Management/push HTTP surface reachable.** Exercise the management/push
  routes from `docs/specs/unit-a-greens.md` §0 (push, list, get, publish,
  unpublish, delete, metadata) with a valid Bearer token. Expect each route
  responds as documented in §1–§3; the surface is reachable over HTTP.

---

## 5. Scenario inventory (un-parked)

| # | Scenario | MCP/UI tool required | Status |
| --- | --- | --- | --- |
| S1 | New PUBLISHED auto-publishes | `astral_push_graph` | VERIFIED |
| S2 | New DRAFT stays DRAFT | `astral_push_graph` | VERIFIED |
| S3 | Slug derived from unit id | `astral_push_graph` | VERIFIED |
| S4 | Same contentHash → no-op | `astral_push_graph` | VERIFIED |
| S5 | Different contentHash + higher revision → update | `astral_push_graph` | VERIFIED |
| S6 | Honored `state` on create | `astral_push_graph` | VERIFIED |
| S7 | List non-DELETED, revision-ascending | `astral_list_units` | VERIFIED |
| S8 | Get unit | `astral_get_unit` | VERIFIED |
| S9 | Publish DRAFT→PUBLISHED | `astral_publish_unit` | VERIFIED |
| S10 | Publish UNPUBLISHED→PUBLISHED | `astral_publish_unit` | VERIFIED |
| S11 | Publish PUBLISHED→no-op | `astral_publish_unit` | VERIFIED |
| S12 | Unpublish PUBLISHED→UNPUBLISHED | `astral_unpublish_unit` | VERIFIED |
| S13 | Unpublish non-PUBLISHED→no-op | `astral_unpublish_unit` | VERIFIED |
| S14 | Delete→DELETED | `astral_delete_unit` | VERIFIED |
| S15 | Delete DELETED→no-op | `astral_delete_unit` | VERIFIED |
| S16 | Update metadata | `astral_update_metadata` | VERIFIED |
| S17 | PUBLISHED served at slug | public HTTP `GET /<slug>` | VERIFIED |
| S18 | DRAFT/UNPUBLISHED/DELETED/absent → 404 | public HTTP `GET /<slug>` | VERIFIED |
| S19 | Unsupported schema version | `astral_push_graph` | VERIFIED |
| S20 | Unauthorized push | `astral_push_graph` | VERIFIED |
| S21 | Stale revision | `astral_push_graph` | VERIFIED |
| S22 | Page not found | public HTTP `GET /<slug>` | VERIFIED |
| S23 | Duplicate slug | `astral_push_graph` | VERIFIED |
| S24 | Invalid state transition | `astral_publish_unit` | VERIFIED |
| S25 | Push to DELETED unit id | `astral_push_graph` | VERIFIED |
| S26 | Malformed graph payload | `astral_push_graph` | VERIFIED |
| S27 | Unknown unit id on management op | `astral_get_unit` / `astral_publish_unit` / `astral_unpublish_unit` / `astral_delete_unit` / `astral_update_metadata` | VERIFIED |
| S28 | `GET /<slug>` serving surface | public HTTP `GET /<slug>` | VERIFIED |
| S29 | Management/push HTTP surface reachable | all management/push MCP tools | VERIFIED |

**Total: 29 / 29 VERIFIED (un-parked, executed live against the Unit D MCP
surface).** No scenario failed.
