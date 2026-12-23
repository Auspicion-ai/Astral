# Unit F — Surface split, reserved namespaces, hybrid TLS/status, operator panes: Green-Scenario Artifact

> Revised-scope verification artifact (2026-12-23). Scenarios are derived from
> `docs/specs/astral.md`, `docs/specs/astral-mvp-design.md`, and
> `docs/specs/astral-revision-unit-contracts.md` and exercised through the
> automated verification suite; full-suite trio is green.

## Scenarios verified

- **F.1 public/app/operator surface isolation + host separation** — PASS (`tests/unit-f-surface-isolation.test.ts`).
- **F.2 reserved namespaces + slug/asset-path grammar** — PASS (`tests/unit-f-reserved.test.ts`).
- **F.3 hybrid TLS / trusted proxy / read-only status** — PASS (`tests/unit-f-tls.test.ts`).
- **F.4 operator registry + origin/cookie/CSRF/reauth gate** — PASS (`tests/unit-f-operator-panes.test.ts`).

## Result

All scenarios PASS; no FAIL findings. Validation trio: `npm test`, `npm run typecheck`, `npm run build` green.
