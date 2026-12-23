# Unit I — Bridge status reference adapter + signed bundle Ed25519 verification + projection: Green-Scenario Artifact

> Revised-scope verification artifact (2026-12-23). Scenarios are derived from
> `docs/specs/astral.md`, `docs/specs/astral-mvp-design.md`, and
> `docs/specs/astral-revision-unit-contracts.md` and exercised through the
> automated verification suite; full-suite trio is green.

## Scenarios verified

- **I.1 bridge wire shapes/state/cache refusal/read-only service** — PASS (`tests/unit-i-bridge.test.ts`).
- **I.2 Ed25519 bundle trust/verify/installer operator boundary** — PASS (`tests/unit-i-bundle.test.ts`).
- **I.3 Astral bundle descriptor + Firmament projection validation** — PASS (`tests/unit-i-projection.test.ts`).

## Result

All scenarios PASS; no FAIL findings. Validation trio: `npm test`, `npm run typecheck`, `npm run build` green.
