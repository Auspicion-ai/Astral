# Unit C — Public Serving: Live Pending Scenario Battery

- **Author:** Live-scenario runner (Unit C — Public serving).
- **Status:** **VERIFIED / UN-PARKED (2026-09-01).** The MCP-surface scenarios
  (C12, C13) were un-parked and executed live against the MCP surface (Unit D) —
  **17/17 PASS** (15 HTTP-surface scenarios already VERIFIED + C12/C13 now
  VERIFIED via MCP).
- **Revisit condition:** none — the Astral MCP surface (Unit D) is exposed and
  this battery is fully green.
- **Authority:** `docs/specs/unit-c-greens.md` (the green-scenario artifact);
  `docs/specs/astral-mvp-design.md` §5.8 (public-status state machine), §5.9
  (provisional MCP surface), §7.8 (MCP access to security configuration), §7.14
  (TLS/domain status unavailable); `docs/decisions.md` (MCP-SURFACE-DEFERRED,
  D4-CARVEOUT-SCOPE, ASTRAL-MVP-DEPLOYMENT); `docs/next-steps.md` (Unit D
  done).

---

## 1. Why this battery was parked (now un-parked)

> **UN-PARKED (2026-09-01):** Unit D exposed the MCP surface at
> `POST /_astral/mcp`. The parked MCP scenarios (C12, C13) were executed live
> against it — **17/17 PASS** (15 HTTP-surface scenarios already VERIFIED +
> C12/C13 now VERIFIED via MCP). The historical "why parked" text below is
> retained for provenance.

The live-scenario gate attempts to follow the `*-greens.md` scenarios against
the **LIVE application using its MCP/UI tools**, exercising full MCP/UI feature
parity. The Astral MCP surface is **PROVISIONAL** (decision
**MCP-SURFACE-DEFERRED**, `docs/decisions.md`) and is finalized in **Unit D —
MCP surface**, which is **NOT yet built** (`docs/next-steps.md` lists Unit D as
`pending`, "Depends on Units A–C. Finalizes the provisional MCP surface.").

At the time of this run, **no Astral MCP tools are exposed to the runner**: the
runner's toolset contains no `astral_*` MCP tools, no Astral MCP server is
running, and the built module (`dist/server/index.js`) exposes **no MCP
surface** — every probed MCP route (`/mcp`, `/_astral/mcp`, `/_astral/tools`,
`/_astral/mcp/tools/list`) returns HTTP 404. The provisional MCP tool set in
`docs/specs/astral-mvp-design.md` §5.9 is documentation only — it is not yet
implemented or exposed.

**What this meant for the 17 Unit C scenarios:**

- **C1–C11, C16–C19 (15 scenarios)** exercise the **live HTTP surface**
  (`GET /_astral/public-status`, `POST /_astral/domain`, `POST /_astral/tls`,
  `GET /<slug>`, `GET /<slug>/<asset-path>`), which **is** available. These were
  verified **PASS** against the live module in `docs/specs/unit-c-greens.md`
  (15 PASS, 0 FAIL) and re-confirmed by this runner's smoke test (C1/C2/C3/C7/C8/
  C9/C19 all behave as documented). They are **not** parked.
- **C12, C13 (2 scenarios)** exercise the **MCP surface** (`astral_get_public_status`
  in the tool set; the security-config carve-out). The MCP surface was **not
  exposed** at the time, so these **could not be exercised against the live app**.
  They were **parked** in this battery.

Parked scenarios are **NOT a failure** — this is the expected outcome while the
MCP surface is deferred. A later iteration of the live-scenario runner will
execute this battery once Unit D exposes the MCP surface.

---

## 2. MCP tool mapping (provisional, from `docs/specs/astral-mvp-design.md` §5.9)

Each Unit C behavior maps to the provisional MCP tool(s) it would exercise.
Serving and config scenarios exercise the **public HTTP serving surface**
(`GET /<slug>`, `GET /<slug>/<asset-path>`) and the **GUI-only config routes**
(`POST /_astral/domain`, `POST /_astral/tls`), which have **no MCP tool** — they
are the GUI/public web surface. Only the read-only status tool
(`astral_get_public_status`) is MCP-exposed.

| Unit C behavior | Greens scenarios | Provisional MCP tool(s) / surface |
| --- | --- | --- |
| Public-status state machine (§5.8) | C1–C6 | `astral_get_public_status` (read-only, MCP-exposed) |
| Public-status read-only (GET, stable) | C6 | `astral_get_public_status` |
| Public-status + config routes auth-gated (§5.4.1) | C7–C9 | `astral_get_public_status` (auth) + GUI-only config routes |
| Custom-domain config route present (§5.8) | C10 | GUI-only `POST /_astral/domain` (no MCP tool — D4 carve-out) |
| TLS config route present (§5.8) | C11 | GUI-only `POST /_astral/tls` (no MCP tool — D4 carve-out) |
| `astral_get_public_status` in MCP tool set (§5.9) | C12 | `astral_get_public_status` |
| Security-config tools have no MCP tool (§7.8) | C13 | `astral_set_custom_domain` / `astral_configure_tls` / `astral_configure_bridge` — GUI-only, no MCP tool |
| §7.4 XSS — served content/asset does not execute script | C16 | public HTTP `GET /<slug>` + `GET /<slug>/<asset-path>` (no MCP tool) |
| §7.5 SSRF — no server-side fetch to internal/private address | C17 | public HTTP `GET /<slug>/<asset-path>` (no MCP tool) |
| §7.6 Path-traversal — no file outside namespace served | C18 | public HTTP `GET /<slug>/<asset-path>` (no MCP tool) |
| Bridge config route absent (deferred) | C19 | `astral_configure_bridge` — GUI-only, deferred, no MCP tool |

**MCP tools required by this battery (1):** `astral_get_public_status`. The
security-config tools (`astral_set_custom_domain`, `astral_configure_tls`,
`astral_configure_bridge`) are GUI-only and have **no MCP tool** (see §3).

---

## 3. D4 carve-out note

Per decision **D4-CARVEOUT-SCOPE** (`docs/decisions.md`) and
`docs/specs/astral-mvp-design.md` §5.9, the following security-configuration
features are **GUI-only** and have **no MCP tool**: custom-domain config
(`astral_set_custom_domain`), TLS cert management (`astral_configure_tls`), and
Firmament bridge config (`astral_configure_bridge`). An MCP call attempting to
reach them fails with a "not available via MCP" error (§7.8).

This carve-out is **in Unit C scope** (unlike Units A/B, where it was noted as
out-of-scope). The later iteration must **not** expect an MCP tool for any
security-configuration behavior: C10/C11 (config routes present) are exercised
via the **GUI-only HTTP routes**, and C13 (carve-out) is verified by confirming
the security-config tools are **absent** from the MCP tool set.

---

## 4. Per-scenario verification steps (for the later iteration)

The later iteration should run the live Astral server (the built module
`dist/server/index.js`, exported `createAstralServer`), expose the MCP surface
(Unit D), and verify each scenario through the MCP tool(s) listed, cross-checked
against the live HTTP surface where the scenario specifies one. The exact HTTP
surface, `PublicStatus` shape, and config-route request bodies are pinned in
`docs/specs/unit-c-greens.md` §0.

### 4.1 Previously-parked scenarios (now VERIFIED via the MCP surface — Unit D)

> **UN-PARKED (2026-09-01):** the MCP surface is exposed at `POST /_astral/mcp`.
> C12 and C13 were executed live against it and are now **VERIFIED**.

- **C12 — `astral_get_public_status` in the MCP tool set (§5.9).** Probe the
  live MCP surface (e.g. `astral_list_tools` / the MCP `tools/list` method).
  Expect `astral_get_public_status` (read-only, non-security) is in the MCP tool
  set. Then call `astral_get_public_status()` and cross-check the returned
  `PublicStatus` against `GET /_astral/public-status` (Bearer) — both must
  report the same read-only status.
- **C13 — Security-config tools have no MCP tool (§7.8, D4 carve-out).** Probe
  the live MCP tool set. Expect `astral_set_custom_domain`, `astral_configure_tls`,
  and `astral_configure_bridge` are **absent** (GUI-only, no MCP tool); an MCP
  call attempting to reach any of them fails with a "not available via MCP"
  error (§7.8, D4-CARVEOUT-SCOPE).

### 4.2 Already-verified scenarios (HTTP surface — not parked)

These 15 scenarios were verified **PASS** against the live HTTP module in
`docs/specs/unit-c-greens.md` and re-confirmed by this runner's smoke test. The
later iteration should re-run them as a regression check once the MCP surface is
exposed, cross-checking the MCP tool where one exists.

- **C1 — No domain → unavailable.** `GET /_astral/public-status` (Bearer) on a
  fresh server → HTTP 200; `available === false`; `tlsStatus.state ===
  "unavailable"`; `reason === "domain not configured"` (§5.8, §7.14).
- **C2 — Domain set, no cert → unavailable.** `POST /_astral/domain` with
  `{ domain: "example.com" }`, then `GET /_astral/public-status` → `available ===
  false`; `tlsStatus.state === "unavailable"`; `reason === "no cert issued"` (§5.8).
- **C3 — Domain + TLS lets-encrypt → available.** `POST /_astral/tls` with
  `{ mode: "lets-encrypt" }`, then `GET /_astral/public-status` → `available ===
  true`; `tlsStatus.state === "configured"`; `tlsStatus.mode === "lets-encrypt"`
  (§5.8).
- **C4 — Domain + TLS self-signed → available.** `POST /_astral/tls` with
  `{ mode: "self-signed" }`, then `GET /_astral/public-status` → `available ===
  true`; `tlsStatus.state === "configured"`; `tlsStatus.mode === "self-signed"`
  (§5.8).
- **C5 — Expired cert → unavailable (§7.14).** Inject a `publicStore` whose
  `getPublicStatus()` returns the documented expired-cert state
  (`tlsStatus.state === "unavailable"`, `reason === "cert expired"`,
  `available === false`); `GET /_astral/public-status` (Bearer) → HTTP 200, the
  expired-cert state is reported **read-only** (§7.14).
- **C6 — Public-status is read-only.** `GET /_astral/public-status` (Bearer)
  twice → both HTTP 200 with identical bodies (read-only GET, no mutation) (§5.8).
- **C7 — Public-status route auth-gated.** `GET /_astral/public-status` with no
  `Authorization` header → HTTP 401 (§5.4.1).
- **C8 — Custom-domain config route auth-gated.** `POST /_astral/domain` with (a)
  no `Authorization` header and (b) a wrong Bearer token → both HTTP 401 (§5.4.1,
  §5.9 carve-out).
- **C9 — TLS config route auth-gated.** `POST /_astral/tls` with no
  `Authorization` header → HTTP 401 (§5.4.1, §5.9 carve-out).
- **C10 — Custom-domain config route present.** `POST /_astral/domain` with
  `{ domain: "example.com" }` (Bearer) → HTTP 200 (GUI-only route present,
  §5.8, §5.4.1).
- **C11 — TLS config route present.** `POST /_astral/tls` with
  `{ mode: "lets-encrypt" }` (Bearer) → HTTP 200 (GUI-only route present, §5.8,
  §5.4.1).
- **C16 — §7.4 XSS.** Push a PUBLISHED unit `c1` (`slug="c-one"`); upload an
  asset `evil.js` whose content is `<script>alert(1)</script>`. `GET /c-one` and
  `GET /c-one/evil.js` must not execute untrusted script — the unit is served as
  `application/json` (a `HostedUnit`, not executable HTML); the asset is served
  as `application/octet-stream` with `X-Content-Type-Options: nosniff` (not
  `text/html`) (§7.4).
- **C17 — §7.5 SSRF.** Push a PUBLISHED unit `c1` (`slug="c-one"`); upload an
  asset `ref.txt` whose content references an internal/private address
  (`http://127.0.0.1:9999/secret`). `GET /c-one/ref.txt` serves the stored bytes
  as-is; the server performs **no server-side fetch** to the internal/private
  address (§7.5).
- **C18 — §7.6 Path-traversal.** Push a PUBLISHED unit `c1` (`slug="c-one"`)
  with an asset. `GET /c-one/<asset-path>` requests using `..`, absolute, or
  encoded traversal (`..%2f`, `%2e%2e`, `..%2F`, `%2e%2e%2f`, `../../etc/passwd`,
  `//etc/passwd`, `../secret`) are all rejected (HTTP 400 or 404); no file
  outside the unit's asset namespace is served (§7.6).
- **C19 — Bridge config route absent (deferred).** `POST /_astral/configure_bridge`
  and `POST /_astral/bridge` (Bearer) → both HTTP 404 (unknown operation) — the
  Firmament bridge is DEFERRED and `astral_configure_bridge` is a GUI-only
  carve-out that is not present (§5.8, §5.9).

---

## 5. Scenario inventory

| # | Scenario | MCP/UI tool required | Status |
| --- | --- | --- | --- |
| C1 | No domain → unavailable | `astral_get_public_status` / HTTP `GET /_astral/public-status` | VERIFIED (HTTP) |
| C2 | Domain set, no cert → unavailable | `astral_get_public_status` / HTTP `GET /_astral/public-status` | VERIFIED (HTTP) |
| C3 | Domain + TLS lets-encrypt → available | `astral_get_public_status` / HTTP `GET /_astral/public-status` | VERIFIED (HTTP) |
| C4 | Domain + TLS self-signed → available | `astral_get_public_status` / HTTP `GET /_astral/public-status` | VERIFIED (HTTP) |
| C5 | Expired cert → unavailable (reported read-only) | `astral_get_public_status` / HTTP `GET /_astral/public-status` | VERIFIED (HTTP) |
| C6 | Public-status is read-only (GET, stable) | `astral_get_public_status` / HTTP `GET /_astral/public-status` | VERIFIED (HTTP) |
| C7 | Public-status route auth-gated | `astral_get_public_status` (auth) | VERIFIED (HTTP) |
| C8 | Custom-domain config route auth-gated | GUI-only `POST /_astral/domain` | VERIFIED (HTTP) |
| C9 | TLS config route auth-gated | GUI-only `POST /_astral/tls` | VERIFIED (HTTP) |
| C10 | Custom-domain config route present | GUI-only `POST /_astral/domain` | VERIFIED (HTTP) |
| C11 | TLS config route present | GUI-only `POST /_astral/tls` | VERIFIED (HTTP) |
| C12 | `astral_get_public_status` in MCP tool set | `astral_get_public_status` | **VERIFIED** (MCP) |
| C13 | Security-config tools have no MCP tool | `astral_set_custom_domain` / `astral_configure_tls` / `astral_configure_bridge` (absent) | **VERIFIED** (MCP) |
| C16 | §7.4 XSS — served content/asset does not execute script | public HTTP `GET /<slug>` + `GET /<slug>/<asset-path>` | VERIFIED (HTTP) |
| C17 | §7.5 SSRF — no server-side fetch to internal/private address | public HTTP `GET /<slug>/<asset-path>` | VERIFIED (HTTP) |
| C18 | §7.6 Path-traversal — no file outside namespace served | public HTTP `GET /<slug>/<asset-path>` | VERIFIED (HTTP) |
| C19 | Bridge config route absent (deferred) | `astral_configure_bridge` (absent) | VERIFIED (HTTP) |

**Total: 17 scenarios — 17 VERIFIED (15 HTTP-surface PASS in `unit-c-greens.md` +
C12/C13 VERIFIED via the MCP surface, Unit D).** No scenario failed.
