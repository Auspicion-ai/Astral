# Astral — Revised-Scope Test Supersession Map (2026-12-23)

> **Implementation status (2026-12-23, updated):** the migration checklist
> below is COMPLETE. Units E–K are implemented; old A–D/H fixtures use canonical
> hashes; old C/D/F TLS/13-tool/carve-out assertions are migrated to the revised
> contract; full suite is green (754 tests). Historical A–D greens artifacts
> remain provenance only.

- **Purpose:** Record the measured pre-ruling baseline and the deliberate
  supersessions from the old Units A–D contract to revised Units E–J/K. Old
  greens artifacts remain historical evidence; this map prevents silent test
  deletion or stale claims.
- **Measured baseline before revised work:** **315 tests / 16 files**
  - Unit A: 79 — `unit-a-push` 33, `unit-a-management` 35, `unit-a-server` 11.
  - Unit B: 88 — `unit-b-assets` 20, `unit-b-site` 7, `unit-b-editor` 7,
    `unit-b-security` 13, `unit-b-server` 12, `unit-b-adversarial` 29.
  - Unit C: 44 — `unit-c-public` 15, `unit-c-server` 10,
    `unit-c-adversarial` 19.
  - Unit D: 104 — `unit-d-mcp` 62, `unit-d-protocol` 12, `unit-d-server` 6,
    `unit-d-adversarial` 24.
  - Historical docs cited 298 (A 78 / B 84 / C 44 / D 92); +17 drift reconciled
    here and in the trackers.

## Supersession table

| Old behavior / test area | Revised contract | Disposition |
| --- | --- | --- |
| `tests/unit-a-push.test.ts` same-hash-first idempotency, arbitrary supplied `contentHash` tokens, body `authToken` authority | AR-01/AR-07: revision-authoritative precedence, exact replay `(unitId, revision, contentHash)`, server recomputes canonical hash and rejects mismatch, transport-only scoped credentials | Superseded by `tests/unit-e-push-precedence.test.ts`, `unit-e-push-auth.test.ts`, `unit-e-mcp-push.test.ts`, `unit-e-foundation-contracts.test.ts`; old push tests migrated to omit/matching hashes and transport credentials. |
| `tests/unit-a-management.test.ts` metadata update does not bump revision | AR-01: metadata update bumps revision; slug change keeps assets servable | Existing management tests retained; revision/asset expectations updated; new Unit E tests cover. |
| `tests/unit-a-server.test.ts` / `unit-b-server.test.ts` combined single-origin harness; `GET /` default JSON | AR-04/AR-03: split public/app/operator surfaces; `/` default sanitized public HTML, JSON via `Accept: application/json` or `?format=json`; legacy combined harness kept for compatibility but split surfaces tested | Migrated/retained legacy harness tests where contract-compatible; new `unit-f-surface-isolation.test.ts`, `unit-g-public-render.test.ts`, `unit-g-visibility.test.ts` cover split/HTML/JSON negotiation. |
| `tests/unit-c-public.test.ts`, `unit-c-adversarial.test.ts`, `unit-c-server.test.ts` old `lets-encrypt`/`self-signed` available-without-listener model and app-origin `/_astral/domain`/`/_astral/tls` | AR-06/AR-04: hybrid `disabled|native|trusted-proxy`, `tls-required` false-assurance refusal, trusted-proxy allowlist/forwarded HTTPS proto, read-only status; config routes operator-origin `/_operator/*`, app-origin routes 404 | Superseded/migrated by `tests/unit-f-tls.test.ts`, `unit-f-surface-isolation.test.ts`, `unit-f-operator-panes.test.ts`; old files migrated with old-contract removals documented. |
| `tests/unit-d-mcp.test.ts` 13-tool list incl. `astral_edit_graph`; `McpToolNotAvailableError` / "not available via MCP" carve-out; missing presentation/status/bridge tools | AR-02: unified provisional 15-tool surface, `astral_edit_graph` removed, metadata filter, non-enumerating `tool-unknown` for hidden/unknown, new presentation/status/bridge tools | Superseded/migrated by `tests/unit-j-tool-exposure.test.ts`, `unit-j-mcp-surface.test.ts`, `unit-j-carveout.test.ts`, `unit-j-operator-panes.test.ts`; old D tests migrated. |
| `tests/unit-d-protocol.test.ts` 13-tool `tools/list`/`tools/call` carve-out error | AR-02: filtered `tools/list`, identical JSON-RPC unknown-tool error for hidden/unknown | Migrated to 15-tool filtered surface; new Unit J protocol assertions. |
| Asset path/string-only `tests/unit-b-assets.test.ts`, `unit-b-adversarial.test.ts` GAP-10 tests | AR-05/Unit H: binary-capable content, digest/size/contentType/version/bounds/path jail, provider visibility gating; GAP-10 decode-until-stable retained | Existing GAP-10/asset tests retained and migrated; new `unit-h-assets-binary.test.ts`, `unit-h-content-store.test.ts`, `unit-h-public-provider.test.ts`. |
| No prior bundle/bridge unit tests | AR-08/Unit I: Ed25519 public-key trust/namespace/assembly/installer boundary; bridge wire shapes/state/cache refusal/reference port | New `unit-i-bridge.test.ts`, `unit-i-bundle.test.ts`, `unit-i-projection.test.ts`. |
| No prior guest/presentation/visibility tests | AR-03/AR-10/Unit G: canonical guest session/cookie lifecycle, OIDC seam, visibility 404, presentation config/renderer CSP/no chrome | New `unit-g-guest.test.ts`, `unit-g-visibility.test.ts`, `unit-g-presentation.test.ts`, `unit-g-public-render.test.ts`. |
