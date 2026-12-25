# Astral L3 design passes — foundation-dependent adoption (PLAN ONLY)

These L3 design passes plan Astral-side function signatures, unit-test batteries,
and attack-surface coverage for **GAP-11…GAP-20** (filed as
**FR-ASTRAL-11…FR-ASTRAL-20** in `docs/foundation-requests/`). They are
**PLAN ONLY**: the contracts for FR-ASTRAL-11…19 are pinned in Provident-Node
commit `00be67b` (D-33…D-44; see
`docs/foundation-requests/PROVIDENT-NODE-DISPOSITION.md`), but Node production
implementation is pending; green implementation waits for that implementation.
FR-ASTRAL-20 remains deferred by accepted ruling. No production code or sibling source is changed.

| Component | FR / GAP | Status |
| --- | --- | --- |
| [auth-scoped-credentials](auth-scoped-credentials/design.md) | FR-ASTRAL-11 / GAP-11 | ADOPTED (Unit N) — local Node implementation exercised; release pending |
| [hosted-unit-visibility](hosted-unit-visibility/design.md) | FR-ASTRAL-12 / GAP-12 | ADOPTED (Unit N) — local Node implementation exercised; release pending |
| [ingestion-route](ingestion-route/design.md) | FR-ASTRAL-13 / GAP-13 | ADOPTED (Unit N) — local Node implementation exercised; release pending |
| [oauth-oidc-viewer](oauth-oidc-viewer/design.md) | FR-ASTRAL-14 / GAP-14 | ADOPTED (Unit N) — local Node implementation exercised; release pending |
| [public-host-config](public-host-config/design.md) | FR-ASTRAL-15 / GAP-15 | ADOPTED (Unit N) — local Node implementation exercised; release pending |
| [hybrid-tls](hybrid-tls/design.md) | FR-ASTRAL-16 / GAP-16 | ADOPTED (Unit N) — local Node implementation exercised; release pending |
| [content-store-public](content-store-public/design.md) | FR-ASTRAL-17 / GAP-17 | ADOPTED (Unit N) — local Node implementation exercised; release pending |
| [signed-bundles](signed-bundles/design.md) | FR-ASTRAL-18 / GAP-18 | ADOPTED (Unit N) — local Node implementation exercised; release pending |
| [bridge-admin-authority](bridge-admin-authority/design.md) | FR-ASTRAL-19 / GAP-19 | ADOPTED (Unit N) — local Node implementation exercised; release pending |
| [firmament-later-phase](firmament-later-phase/design.md) | FR-ASTRAL-20 / GAP-20 | DEFERRED by accepted ruling (D-AST-07/D-AST-08) — phase-1 seams pinned; later contract open |

## Battery ID prefixes

- `A11` — Scoped suite service credentials adoption (`A11-UT-nn`, `A11-AV-nn`)
- `A12` — Hosted unit visibility on metadata/public provider (`A12-UT-nn`, `A12-AV-nn`)
- `A13` — Declared authenticated module HTTP ingestion route (`A13-UT-nn`, `A13-AV-nn`)
- `A14` — OAuth/OIDC connector validation and authenticated-viewer claims (`A14-UT-nn`, `A14-AV-nn`)
- `A15` — Public listener/env/CLI and host configuration naming (`A15-UT-nn`, `A15-AV-nn`)
- `A16` — Native TLS/ACME/SNI/cert-vault and trusted-proxy adoption (`A16-UT-nn`, `A16-AV-nn`)
- `A17` — Binary content store, FileAccessEvent/reconstruction, public provider (`A17-UT-nn`, `A17-AV-nn`)
- `A18` — Signed-bundle installer, trust persistence, artifact store, combined assembly (`A18-UT-nn`, `A18-AV-nn`)
- `A19` — BridgePort outbound tunnel/static address and admin route/panel authority (`A19-UT-nn`, `A19-AV-nn`)
- `A20` — Firmament NAT/mTLS enrollment, encrypted-session lifecycle, later offline cache (`A20-UT-nn`, `A20-AV-nn`)

## Validation status

- Unit M landed local reference types/constants/helpers aligned to the pinned contracts.
- Unit N landed green adoption adapters (`src/adoption/index.ts`) exercising the local Provident-Node project instance (synced/built via `npm run sync:provident-node`) across A11–A19; baseline is now **781 tests** / typecheck / build green. Production npm release remains pending; standalone reference seams remain intact.
- Status: FR-ASTRAL-11…19 implemented against local Provident-Node instance; FR-ASTRAL-20 deferred by accepted ruling (D-AST-07/D-AST-08).
