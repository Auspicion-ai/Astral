# Unit G — Viewer roles/guest sessions, visibility, public presentation: Green-Scenario Artifact

> Revised-scope verification artifact (2026-12-23). Scenarios are derived from
> `docs/specs/astral.md`, `docs/specs/astral-mvp-design.md`, and
> `docs/specs/astral-revision-unit-contracts.md` and exercised through the
> automated verification suite; full-suite trio is green.

## Scenarios verified

- **G.1 guest session lifecycle/cookie/limits + fail-closed OIDC seam** — PASS (`tests/unit-g-guest.test.ts, tests/unit-g-visibility.test.ts`).
- **G.2 presentation validation + sanitized public projection** — PASS (`tests/unit-g-presentation.test.ts, tests/unit-g-public-render.test.ts`).

## Result

All scenarios PASS; no FAIL findings. Validation trio: `npm test`, `npm run typecheck`, `npm run build` green.
