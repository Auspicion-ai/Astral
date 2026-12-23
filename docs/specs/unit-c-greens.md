# Unit C — Public Serving: Green-Scenario Artifact

> **HISTORICAL — pre-ruling (2026-09-01) evidence.** This artifact covers the old Units A–D contract and is retained for provenance only; see  and  for the revised Units E–K contract.

- **Author:** Blind-test writer (Unit C — Public serving).
- **Authority:** `docs/specs/astral-mvp-design.md` (§5.8 direct VPS hosting + DNS
  addressing + TLS-at-host, §5.9 MCP surface / `astral_get_public_status` +
  security-config carve-out, §5.4.1 HTTP surface, §7.4 XSS, §7.5 SSRF, §7.6
  path-traversal, §7.8 MCP access to security configuration, §7.14 TLS/domain
  status unavailable), `docs/specs/astral.md` (§4.x, §6.x), `docs/specs/unit-a-greens.md`
  and `docs/specs/unit-b-greens.md` (the existing `/_astral/*` surface and
  `GET /<slug>` serving that Unit C extends), `docs/decisions.md`
  (ASTRAL-MVP-DEPLOYMENT, D4-CARVEOUT-SCOPE, MCP-SURFACE-DEFERRED).
- **Method:** scenarios derived from the DOCUMENTATION ONLY. The live module
  (`dist/server/index.js`, exported `createAstralServer`) is imported and
  exercised over HTTP. No `src/` was read to author these scenarios.
- **Scope:** the public-status surface (§5.8), the read-only public-status route
  and the GUI-only custom-domain/TLS config routes (§5.4.1), the MCP surface
  (§5.9) and its security-config carve-out (§7.8), the §7.14 TLS/domain-status
  fail-state, and the public-serving security fail-states (§7.4–§7.6) on the
  public path.

---

## 0. Live HTTP surface under test

The documentation pins the public-status read-only surfacing (§5.8) and the
GUI-only custom-domain/TLS config routes (§5.4.1, §5.9 carve-out). §5.4.1 now
enumerates their exact HTTP route spellings (added in the doc-review pass). The
live module exposes the following surface, which the scenarios exercise:

| Method | Path | Auth | Maps to (spec) |
| --- | --- | --- | --- |
| `GET` | `/_astral/public-status` | Bearer | Public status, read-only (§5.8, `astral_get_public_status`) |
| `POST` | `/_astral/domain` | Bearer | Custom-domain config, GUI-only (§5.8, `astral_set_custom_domain`) |
| `POST` | `/_astral/tls` | Bearer | TLS cert management, GUI-only (§5.8, `astral_configure_tls`) |
| `POST` | `/_astral/push` | Bearer | Push ingestion (§5.2) — used to set up PUBLISHED units for the security scenarios |
| `POST` | `/_astral/units/<unitId>/assets` | Bearer | Asset upload (§5.6) — used to set up assets for the security scenarios |
| `GET` | `/<slug>` | none | Serving (§5.4) — PUBLISHED unit at its slug |
| `GET` | `/<slug>/<asset-path>` | none | Asset serving (§5.6) |

**Auth.** Every `/_astral/*` request must carry `Authorization: Bearer <token>`
where `<token>` is a configured authorized token (§5.4.1); otherwise **401**.
The push body additionally carries the `authToken` field checked by the
ingestion layer (§5.4.1, §7.2).

**PublicStatus shape** (observed on the live surface): `{ domain?, tlsStatus:
{ state, mode?, reason? }, available, reason? }`. The `tlsStatus.state` is
`unavailable` (with a `reason`) or `configured` (with a `mode`); `available` is
a boolean.

**Config route request bodies** (observed on the live surface):
- `POST /_astral/domain` body `{ domain: string }` → sets the custom domain.
- `POST /_astral/tls` body `{ mode: "lets-encrypt" | "self-signed" }` → configures
  TLS. An invalid `mode` returns **400** (`invalid tls mode`); a malformed domain
  returns **400** (`malformed domain`).

**Error mapping observed on the live surface** (used by the fail-state
scenarios): unauthorized → 401; malformed domain / invalid tls mode / asset
path-traversal → 400; page-not-found / unit-not-found / unknown `/_astral/*`
operation → 404.

---

## 1. §5.8 Public-status state machine

### C1. No domain → unavailable
- **Setup:** a fresh server with an authorized token; no domain configured.
- **Action:** `GET /_astral/public-status` (Bearer).
- **Expected:** HTTP 200; `available === false`; `tlsStatus.state ===
  "unavailable"`; `reason === "domain not configured"` (§5.8, §7.14).

### C2. Domain set, no cert → unavailable
- **Setup:** server with an authorized token.
- **Action:** `POST /_astral/domain` with `{ domain: "example.com" }`, then
  `GET /_astral/public-status`.
- **Expected:** domain set (200); status `available === false`;
  `tlsStatus.state === "unavailable"`; `reason === "no cert issued"` (§5.8).

### C3. Domain + TLS lets-encrypt → available
- **Setup:** server with an authorized token; domain `example.com` set.
- **Action:** `POST /_astral/tls` with `{ mode: "lets-encrypt" }`, then
  `GET /_astral/public-status`.
- **Expected:** TLS configured (200); status `available === true`;
  `tlsStatus.state === "configured"`; `tlsStatus.mode === "lets-encrypt"` (§5.8).

### C4. Domain + TLS self-signed → available
- **Setup:** server with an authorized token; domain `example.com` set.
- **Action:** `POST /_astral/tls` with `{ mode: "self-signed" }`, then
  `GET /_astral/public-status`.
- **Expected:** TLS configured (200); status `available === true`;
  `tlsStatus.state === "configured"`; `tlsStatus.mode === "self-signed"` (§5.8).

### C5. Expired cert → unavailable (§7.14)
- **Setup:** server with an authorized token and a `publicStore` whose
  `getPublicStatus()` returns the documented expired-cert state
  (`tlsStatus.state === "unavailable"`, `reason === "cert expired"`,
  `available === false`).
- **Action:** `GET /_astral/public-status` (Bearer).
- **Expected:** HTTP 200; the expired-cert state is reported **read-only** —
  `available === false`; `tlsStatus.state === "unavailable"`;
  `reason === "cert expired"` (§7.14).

### C6. Public-status is read-only
- **Setup:** server with an authorized token.
- **Action:** `GET /_astral/public-status` twice (Bearer).
- **Expected:** both return HTTP 200 with identical bodies — the route is a
  read-only GET that does not mutate state (§5.8).

---

## 2. §5.4.1 HTTP surface — auth-gating of the public-status + config routes

### C7. Public-status route is auth-gated
- **Setup:** server with an authorized token.
- **Action:** `GET /_astral/public-status` with **no** `Authorization` header.
- **Expected:** HTTP 401 (unauthorized) — every `/_astral/*` request must carry
  a valid Bearer token (§5.4.1).

### C8. Custom-domain config route is auth-gated
- **Setup:** server with an authorized token.
- **Action:** `POST /_astral/domain` with (a) no `Authorization` header and (b) a
  wrong Bearer token.
- **Expected:** both return HTTP 401 (unauthorized) — the custom-domain config
  route is GUI-only and auth-gated (§5.4.1, §5.9 carve-out).

### C9. TLS config route is auth-gated
- **Setup:** server with an authorized token.
- **Action:** `POST /_astral/tls` with no `Authorization` header.
- **Expected:** HTTP 401 (unauthorized) — the TLS config route is GUI-only and
  auth-gated (§5.4.1, §5.9 carve-out).

### C10. Custom-domain config route present
- **Setup:** server with an authorized token.
- **Action:** `POST /_astral/domain` with `{ domain: "example.com" }` (Bearer).
- **Expected:** HTTP 200 — the GUI-only custom-domain config route is present
  and reachable with a valid token (§5.8, §5.4.1).

### C11. TLS config route present
- **Setup:** server with an authorized token.
- **Action:** `POST /_astral/tls` with `{ mode: "lets-encrypt" }` (Bearer).
- **Expected:** HTTP 200 — the GUI-only TLS config route is present and
  reachable with a valid token (§5.8, §5.4.1).

### C19. Bridge config route absent (deferred)
- **Setup:** server with an authorized token.
- **Action:** `POST /_astral/configure_bridge` and `POST /_astral/bridge`
  (Bearer).
- **Expected:** both return HTTP 404 (unknown operation) — the Firmament bridge
  is DEFERRED in the minimal pass and `astral_configure_bridge` is a GUI-only
  carve-out that is not present (§5.8, §5.9).

---

## 3. §5.9 MCP surface + §7.8 carve-out

### C12. `astral_get_public_status` in the MCP tool set
- **Setup:** server with an authorized token.
- **Action:** probe the live module for an MCP tool surface (e.g. `/mcp`,
  `/_astral/mcp`, `/_astral/tools`, `/_astral/mcp/tools/list`).
- **Expected:** `astral_get_public_status` (read-only, non-security) is in the
  MCP tool set (§5.9).
- **Result:** **FINDING** — the live module exposes **no MCP surface** (all
  probed MCP routes return 404). The MCP surface is PROVISIONAL and deferred per
  decision MCP-SURFACE-DEFERRED (Unit D finalizes it). This scenario cannot be
  run against the live module; it is a documented deferral, not a
  doc-vs-behavior contradiction.

### C13. Security-config tools have no MCP tool (§7.8)
- **Setup:** server with an authorized token.
- **Action:** probe the live module for an MCP tool surface.
- **Expected:** `astral_set_custom_domain`, `astral_configure_tls`, and
  `astral_configure_bridge` are GUI-only and have **no MCP tool**; an MCP call
  attempting to reach them fails with a "not available via MCP" error (§5.9,
  §7.8, D4-CARVEOUT-SCOPE).
- **Result:** **FINDING** — the live module exposes **no MCP surface** (all
  probed MCP routes return 404). The MCP surface is PROVISIONAL and deferred per
  decision MCP-SURFACE-DEFERRED (Unit D finalizes it). The carve-out cannot be
  exercised against the live module; it is a documented deferral, not a
  doc-vs-behavior contradiction.

---

## 4. §7.4–§7.6 Public-serving security on the public path

### C16. §7.4 XSS — served content/asset does not execute untrusted script
- **Setup:** server with an authorized token; push a PUBLISHED unit `c1`
  (`slug="c-one"`); upload an asset `evil.js` whose content is
  `<script>alert(1)</script>`.
- **Action:** `GET /c-one` and `GET /c-one/evil.js`.
- **Expected:** the served page does not execute untrusted script. The unit is
  served as `application/json` (a `HostedUnit`, not executable HTML); the asset
  is served as `application/octet-stream` with `X-Content-Type-Options: nosniff`
  (not `text/html`), so a browser does not render/execute the embedded
  `<script>`. Untrusted script is not executed (§7.4).

### C17. §7.5 SSRF — no server-side fetch to internal/private addresses
- **Setup:** server with an authorized token; push a PUBLISHED unit `c1`
  (`slug="c-one"`); upload an asset `ref.txt` whose content references an
  internal/private address (`http://127.0.0.1:9999/secret`).
- **Action:** `GET /c-one/ref.txt`.
- **Expected:** the server serves the stored bytes as-is; it performs **no
  server-side fetch** to the internal/private address. No internal/private
  address is reachable through the public-serving path (§7.5).

### C18. §7.6 Path-traversal — no file outside the asset namespace is served
- **Setup:** server with an authorized token; push a PUBLISHED unit `c1`
  (`slug="c-one"`) with an asset.
- **Action:** `GET /c-one/<asset-path>` requests using `..`, absolute, or
  encoded traversal (`..%2f`, `%2e%2e`, `..%2F`, `%2e%2e%2f`, `../../etc/passwd`,
  `//etc/passwd`, `../secret`).
- **Expected:** every request is rejected (HTTP 400 or 404); no file outside the
  unit's asset namespace is served (§7.6). Encoded `..` and absolute-path forms
  return 400; raw `..` forms are normalized by the URL layer to a 404 (no file
  served). Either way, no file outside the namespace is served.

---

## 5. Scenario inventory + results

| # | Scenario | Spec anchor | Result |
| --- | --- | --- | --- |
| C1 | No domain → unavailable | §5.8/§7.14 | **PASS** |
| C2 | Domain set, no cert → unavailable | §5.8 | **PASS** |
| C3 | Domain + TLS lets-encrypt → available | §5.8 | **PASS** |
| C4 | Domain + TLS self-signed → available | §5.8 | **PASS** |
| C5 | Expired cert → unavailable (reported read-only) | §7.14 | **PASS** |
| C6 | Public-status is read-only (GET, stable) | §5.8 | **PASS** |
| C7 | Public-status route auth-gated | §5.4.1 | **PASS** |
| C8 | Custom-domain config route auth-gated | §5.4.1/§5.9 | **PASS** |
| C9 | TLS config route auth-gated | §5.4.1/§5.9 | **PASS** |
| C10 | Custom-domain config route present | §5.8/§5.4.1 | **PASS** |
| C11 | TLS config route present | §5.8/§5.4.1 | **PASS** |
| C12 | `astral_get_public_status` in MCP tool set | §5.9 | **FINDING** |
| C13 | Security-config tools have no MCP tool | §5.9/§7.8 | **FINDING** |
| C16 | §7.4 XSS — served content/asset does not execute script | §7.4 | **PASS** |
| C17 | §7.5 SSRF — no server-side fetch to internal/private address | §7.5 | **PASS** |
| C18 | §7.6 Path-traversal — no file outside namespace served | §7.6 | **PASS** |
| C19 | Bridge config route absent (deferred) | §5.8/§5.9 | **PASS** |

**Total: 17 scenarios — 15 PASS, 0 FAIL, 2 FINDING.**

---

## 6. Findings

**No FAIL.** All 15 runnable Unit C scenarios pass against the live module
(`dist/server/index.js`, `createAstralServer`).

**Findings (documented deferrals, not doc-vs-behavior contradictions):**
- **C12 / C13 (§5.9, §7.8):** the live module exposes **no MCP surface** — all
  probed MCP routes (`/mcp`, `/_astral/mcp`, `/_astral/tools`,
  `/_astral/mcp/tools/list`) return 404. The MCP surface is PROVISIONAL and
  deferred per decision **MCP-SURFACE-DEFERRED** (Unit D finalizes it). The
  `astral_get_public_status` tool (§5.9) and the security-config carve-out
  (§7.8, D4-CARVEOUT-SCOPE) therefore cannot be exercised against the live
  module. These are documented deferrals, not behavior contradictions. The
  live-scenario gate (AGENTS.md gate 6) should carry a pending MCP battery for
  Unit D.

**Notes (not failures):**
- The exact HTTP route spellings for the public-status and config routes were
  not enumerated in §5.4.1 at the time of this run (the docs pinned the MCP
  tools `astral_get_public_status` / `astral_set_custom_domain` /
  `astral_configure_tls` in §5.9 and the read-only surfacing in §5.8). The live
  module exposes `GET /_astral/public-status`, `POST /_astral/domain`, and
  `POST /_astral/tls`, which the scenarios exercise. This was a
  documentation-level route-spelling gap (the §5.4.1 table did not list the
  public-status/config routes), not a behavior contradiction — the documented
  behaviors (read-only status, GUI-only config, auth-gating, the state machine)
  all hold. The doc-review pass has since added these routes to §5.4.1, closing
  the gap.
- The expired-cert state (C5) is not reachable through the documented HTTP
  config surface with the default store (the `POST /_astral/tls` route ignores
  expiry fields). It is verified by injecting a `publicStore` whose
  `getPublicStatus()` returns the documented expired-cert state and confirming
  the server surfaces it read-only. This is consistent with the docs, which pin
  the expired-cert state as a status the server reports (§7.14), not a config
  action.
- The path-traversal fail-state (C18) holds: every traversal form is rejected
  (400 or 404) and no file outside the asset namespace is served. The `%2e%2e`
  (encoded `..`) form returns **400** (explicit path-traversal rejection),
  matching the §5.4.1 prose and the Unit B B5 reconciliation ("encoded `..` and
  absolute-path forms return HTTP 400"); raw `..` forms are normalized by the
  URL layer to a 404. Either way, no file outside the namespace is served, so
  the §7.6 security property holds.
- The XSS fail-state (C16) is satisfied by the serving model itself: units are
  served as `application/json` and assets as `application/octet-stream` with
  `X-Content-Type-Options: nosniff`, so untrusted `<script>` content is not
  executed. The docs' "served sanitized or rejected" language applies to rendered
  HTML; the live module does not render HTML in the minimal pass.
