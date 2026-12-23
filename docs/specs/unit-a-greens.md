# Unit A — Core Webhost: Green-Scenario Artifact

> **HISTORICAL — pre-ruling (2026-09-01) evidence.** This artifact covers the old Units A–D contract and is retained for provenance only; see  and  for the revised Units E–K contract.

- **Author:** Blind-test writer (Unit A — Core webhost).
- **Authority:** `docs/specs/astral-mvp-design.md` (§5.1–§5.4, §7.1–§7.3, §7.7, §7.9–§7.13), `docs/specs/astral.md` (§4.1–§4.3, §6.x), `docs/decisions.md` (GRAPH-PUSH-FORMAT).
- **Method:** scenarios derived from the DOCUMENTATION ONLY. The live module (`dist/server/index.js`, exported `createAstralServer`) is imported and exercised over HTTP. No `src/` was read to author these scenarios.
- **Scope:** push ingestion (§5.2), management surface (§5.3), serving (§5.4), and the documented fail-states. The Firmament bridge, static-asset store, in-app editor, site home/nav, and MCP surface are OUT of Unit A scope (deferred / other units).

---

## 0. Live HTTP surface under test

The documentation pins the serving surface (`GET /<slug>`, §5.4) and the
management/push operations (§5.2, §5.3) but does not pin exact HTTP route
spellings. The live module exposes the following HTTP surface, which the
scenarios exercise:

| Method | Path | Auth | Maps to (spec) |
| --- | --- | --- | --- |
| `GET` | `/<slug>` | none | Serving (§5.4) — PUBLISHED unit at its slug, else 404 |
| `POST` | `/_astral/push` | Bearer | Push ingestion (§5.2) |
| `GET` | `/_astral/units` | Bearer | List units (§5.3) |
| `GET` | `/_astral/units/<unitId>` | Bearer | Get unit (§5.3) |
| `POST` | `/_astral/units/<unitId>/publish` | Bearer | Publish unit (§5.3) |
| `POST` | `/_astral/units/<unitId>/unpublish` | Bearer | Unpublish unit (§5.3) |
| `POST` | `/_astral/units/<unitId>/delete` | Bearer | Delete unit (§5.3) |
| `POST` | `/_astral/units/<unitId>/metadata` | Bearer | Update metadata (§5.3) |

**Auth.** Management/push routes require `Authorization: Bearer <token>` where
`<token>` is a configured authorized token (§5.2 push authorization; §7.2).
The push body additionally carries the `authToken` field checked by the
ingestion layer.

**Push request shape** (receive-side, §5.2): `{ schemaVersion, unitId, graph,
state, contentHash, revision, slug?, title?, sourceTool }`, where
`schemaVersion` must equal `provident-graph/1`, `state` is `PUBLISHED` or
`DRAFT`, `revision` is a non-negative integer, and `graph` is a Provident graph
(`{ nodes: object[], edges: object[] }`).

**Error mapping observed on the live surface** (used by the fail-state
scenarios): unsupported schema / unauthorized / malformed graph / malformed push
→ HTTP 400; page-not-found → 404; unit-not-found → 404; duplicate-slug /
invalid-transition / stale / push-to-deleted → 409. (The stale-push and
push-to-DELETED statuses were raised from 400 to 409 by the Unit D adversarial
H6 fix, which maps `StalePushError` / `DeletedUnitPushError` to 409 on the shared
HTTP handler.)

---

## 1. Push ingestion — happy paths (§5.2)

### S1. New PUBLISHED unit auto-publishes
- **Setup:** server with an authorized token.
- **Action:** push a new unit `u1` with `state=PUBLISHED`, `revision=1`,
  `contentHash="h1"`, a valid graph, `slug="one"`, `title="One"`,
  `sourceTool="emerald"`.
- **Expected:** outcome `created`; returned unit `state === "PUBLISHED"`;
  `GET /one` returns HTTP 200 with the unit.

### S2. New DRAFT unit stays DRAFT
- **Setup:** server with an authorized token.
- **Action:** push a new unit `u2` with `state=DRAFT`, `revision=1`,
  `contentHash="h2"`, a valid graph, `slug="two"`.
- **Expected:** outcome `created`; returned unit `state === "DRAFT"`;
  `GET /two` returns HTTP 404 (not served).

### S3. Slug derived from unit id when omitted
- **Setup:** server with an authorized token.
- **Action:** push a new unit `u3` with `state=DRAFT`, `revision=1`,
  `contentHash="h3"`, a valid graph, and **no `slug`**.
- **Expected:** outcome `created`; returned unit `slug === "u3"` (derived from
  the unit id, §5.1).

### S4. Same contentHash → no-op
- **Setup:** server with an authorized token; push unit `u4` (`state=PUBLISHED`,
  `revision=1`, `contentHash="h4"`, `slug="four"`).
- **Action:** re-push `u4` with the **same** `contentHash="h4"` and the same
  `revision=1`.
- **Expected:** outcome `noop`; unit `state` unchanged (`PUBLISHED`); unit
  `revision` unchanged (`1`); `GET /four` still serves it.

### S5. Different contentHash + higher revision → update, state unchanged
- **Setup:** server with an authorized token; push unit `u5` (`state=PUBLISHED`,
  `revision=1`, `contentHash="h5a"`, `slug="five"`).
- **Action:** re-push `u5` with a **different** `contentHash="h5b"`, a **higher**
  `revision=2`, and a different graph.
- **Expected:** outcome `updated`; unit `revision === 2`; unit `contentHash ===
  "h5b"`; unit `state` unchanged (`PUBLISHED`); `GET /five` serves the new graph.

### S6. Honored `state` on create
- **Setup:** server with an authorized token.
- **Action:** push a new unit `u6a` with `state=PUBLISHED` and a new unit `u6b`
  with `state=DRAFT` (both `revision=1`).
- **Expected:** `u6a` created `PUBLISHED` (auto-publish) and `u6b` created
  `DRAFT` — the pushed `state` is honored on create (§5.2, GRAPH-PUSH-FORMAT).

---

## 2. Management surface (§5.3)

### S7. List returns non-DELETED units, revision-ascending
- **Setup:** push `m1` (`revision=1`, `state=DRAFT`), `m2` (`revision=3`,
  `state=PUBLISHED`), `m3` (`revision=2`, `state=DRAFT`); delete `m2`.
- **Action:** `GET /_astral/units`.
- **Expected:** returns only non-DELETED units (`m1`, `m3`); ordered by
  `revision` ascending (`m1` revision 1, then `m3` revision 2); `m2` (DELETED)
  absent.

### S8. Get unit
- **Setup:** push unit `g1` (`state=DRAFT`, `revision=1`, `slug="g-one"`).
- **Action:** `GET /_astral/units/g1`.
- **Expected:** HTTP 200 with the unit's metadata and graph (`unitId`, `slug`,
  `state`, `revision`, `graph`).

### S9. Publish DRAFT → PUBLISHED
- **Setup:** push unit `p1` (`state=DRAFT`, `revision=1`, `slug="p-one"`).
- **Action:** `POST /_astral/units/p1/publish`.
- **Expected:** unit `state === "PUBLISHED"`; `GET /p-one` returns HTTP 200.

### S10. Publish UNPUBLISHED → PUBLISHED
- **Setup:** push unit `p2` (`state=PUBLISHED`, `revision=1`, `slug="p-two"`);
  unpublish it (→ UNPUBLISHED).
- **Action:** `POST /_astral/units/p2/publish`.
- **Expected:** unit `state === "PUBLISHED"`; `GET /p-two` returns HTTP 200.

### S11. Publish PUBLISHED → no-op
- **Setup:** push unit `p3` (`state=PUBLISHED`, `revision=1`, `slug="p-three"`).
- **Action:** `POST /_astral/units/p3/publish`.
- **Expected:** success (no error); unit `state` stays `PUBLISHED`.

### S12. Unpublish PUBLISHED → UNPUBLISHED
- **Setup:** push unit `q1` (`state=PUBLISHED`, `revision=1`, `slug="q-one"`).
- **Action:** `POST /_astral/units/q1/unpublish`.
- **Expected:** unit `state === "UNPUBLISHED"`; `GET /q-one` returns HTTP 404
  (withdrawn from serving).

### S13. Unpublish non-PUBLISHED → no-op
- **Setup:** push unit `q2` (`state=DRAFT`, `revision=1`, `slug="q-two"`).
- **Action:** `POST /_astral/units/q2/unpublish`.
- **Expected:** success (no error); unit `state` stays `DRAFT`.

### S14. Delete → DELETED
- **Setup:** push unit `d1` (`state=PUBLISHED`, `revision=1`, `slug="d-one"`).
- **Action:** `POST /_astral/units/d1/delete`.
- **Expected:** unit `state === "DELETED"`; absent from `GET /_astral/units`;
  `GET /d-one` returns HTTP 404.

### S15. Delete DELETED → no-op
- **Setup:** push unit `d2`, delete it (→ DELETED).
- **Action:** `POST /_astral/units/d2/delete` again.
- **Expected:** success (no error); unit stays `DELETED`.

### S16. Update metadata
- **Setup:** push unit `m4` (`state=DRAFT`, `revision=1`, `slug="m-four"`,
  `title="Old"`).
- **Action:** `POST /_astral/units/m4/metadata` with `{ slug: "m-renamed",
  title: "New" }`.
- **Expected:** unit `slug === "m-renamed"` and `title === "New"`.

---

## 3. Serving (§5.4)

### S17. PUBLISHED served at slug
- **Setup:** push unit `s1` (`state=PUBLISHED`, `revision=1`, `slug="serve-me"`).
- **Action:** `GET /serve-me`.
- **Expected:** HTTP 200 with the unit.

### S18. DRAFT / UNPUBLISHED / DELETED / absent → 404
- **Setup:** push `s2` (`state=DRAFT`, `slug="s-draft"`), `s3`
  (`state=PUBLISHED`, `slug="s-pub"` then unpublish → UNPUBLISHED), `s4`
  (`state=PUBLISHED`, `slug="s-del"` then delete → DELETED).
- **Action:** `GET /s-draft`, `GET /s-pub`, `GET /s-del`, and `GET /no-such-slug`.
- **Expected:** all four return HTTP 404 (page-not-found, §7.7).

---

## 4. Fail-states (§7.1–§7.3, §7.7, §7.9–§7.13)

### S19. §7.1 Unsupported schema version
- **Setup:** server with an authorized token.
- **Action:** push a new unit with `schemaVersion="provident-graph/2"`.
- **Expected:** push rejected (HTTP 400); no unit created.

### S20. §7.2 Unauthorized push
- **Setup:** server with an authorized token.
- **Action:** (a) push with no `Authorization` header; (b) push with a Bearer
  header but a body `authToken` that is not an authorized token.
- **Expected:** both rejected; no unit created. (a) HTTP 401; (b) HTTP 400.

### S21. §7.3 Stale revision
- **Setup:** push unit `st1` (`state=PUBLISHED`, `revision=5`, `contentHash="a"`,
  `slug="st-one"`).
- **Action:** re-push `st1` with a **different** `contentHash="b"` and a
  `revision` **equal to** `5` (and again with `revision=4`, lower).
- **Expected:** both rejected (HTTP 409); stored unit unchanged (`revision=5`,
  `contentHash="a"`); `GET /st-one` still serves the original.

### S22. §7.7 Page not found
- **Setup:** server with no PUBLISHED unit at a given slug.
- **Action:** `GET /missing-page`.
- **Expected:** HTTP 404 (page-not-found).

### S23. §7.9 Duplicate slug
- **Setup:** push `dup1` (`state=PUBLISHED`, `revision=1`, `slug="shared"`).
- **Action:** push a new unit `dup2` (`state=PUBLISHED`, `revision=1`,
  `slug="shared"`).
- **Expected:** push rejected (HTTP 409 duplicate slug); `dup2` not created;
  `dup1` unchanged.

### S24. §7.10 Invalid state transition
- **Setup:** push unit `inv1` (`state=PUBLISHED`, `revision=1`, `slug="inv-one"`);
  delete it (→ DELETED).
- **Action:** `POST /_astral/units/inv1/publish` (DELETED→PUBLISHED, not in the
  valid set).
- **Expected:** rejected (HTTP 409 invalid state transition); unit stays
  `DELETED`.

### S25. §7.11 Push to a DELETED unit id
- **Setup:** push unit `del1` (`state=PUBLISHED`, `revision=1`, `slug="del-one"`);
  delete it (→ DELETED).
- **Action:** re-push `del1` with a new `contentHash` and higher `revision`.
- **Expected:** push rejected (HTTP 409); the DELETED unit is not resurrected
  (still DELETED, not served).

### S26. §7.12 Malformed graph payload
- **Setup:** server with an authorized token.
- **Action:** push a new unit whose `graph` fails validation (e.g. missing
  `nodes`/`edges`, or `nodes` not an array of objects).
- **Expected:** push rejected (HTTP 400); no unit created.

### S27. §7.13 Unknown unit id on management operation
- **Setup:** server with an authorized token; no unit `ghost`.
- **Action:** `GET /_astral/units/ghost`, `POST /_astral/units/ghost/publish`,
  `POST /_astral/units/ghost/unpublish`, `POST /_astral/units/ghost/delete`,
  `POST /_astral/units/ghost/metadata`.
- **Expected:** each rejected (HTTP 404 unit-not-found); no state change.

---

## 5. Server surface (§5.4 + management/push HTTP)

### S28. `GET /<slug>` serving surface
- **Setup:** push a PUBLISHED unit `srv1` (`slug="srv-one"`).
- **Action:** `GET /srv-one`.
- **Expected:** HTTP 200 with the unit; a non-PUBLISHED or absent slug returns
  HTTP 404 (covered by S18/S22).

### S29. Management/push HTTP surface reachable
- **Setup:** server with an authorized token.
- **Action:** exercise the management/push routes from §0 (push, list, get,
  publish, unpublish, delete, metadata) with a valid Bearer token.
- **Expected:** each route responds as documented in §1–§3; the surface is
  reachable over HTTP.

---

## 6. Scenario inventory

| # | Scenario | Spec anchor |
| --- | --- | --- |
| S1 | New PUBLISHED auto-publishes | §5.2 |
| S2 | New DRAFT stays DRAFT | §5.2 |
| S3 | Slug derived from unit id | §5.1/§5.2 |
| S4 | Same contentHash → no-op | §5.2 |
| S5 | Different contentHash + higher revision → update, state unchanged | §5.2 |
| S6 | Honored `state` on create | §5.2 |
| S7 | List non-DELETED, revision-ascending | §5.3 |
| S8 | Get unit | §5.3 |
| S9 | Publish DRAFT→PUBLISHED | §5.3 |
| S10 | Publish UNPUBLISHED→PUBLISHED | §5.3 |
| S11 | Publish PUBLISHED→no-op | §5.3 |
| S12 | Unpublish PUBLISHED→UNPUBLISHED | §5.3 |
| S13 | Unpublish non-PUBLISHED→no-op | §5.3 |
| S14 | Delete→DELETED | §5.3 |
| S15 | Delete DELETED→no-op | §5.3 |
| S16 | Update metadata | §5.3 |
| S17 | PUBLISHED served at slug | §5.4 |
| S18 | DRAFT/UNPUBLISHED/DELETED/absent → 404 | §5.4/§7.7 |
| S19 | Unsupported schema version | §7.1 |
| S20 | Unauthorized push | §7.2 |
| S21 | Stale revision | §7.3 |
| S22 | Page not found | §7.7 |
| S23 | Duplicate slug | §7.9 |
| S24 | Invalid state transition | §7.10 |
| S25 | Push to DELETED unit id | §7.11 |
| S26 | Malformed graph payload | §7.12 |
| S27 | Unknown unit id on management op | §7.13 |
| S28 | `GET /<slug>` serving surface | §5.4 |
| S29 | Management/push HTTP surface reachable | §5.2/§5.3 |
