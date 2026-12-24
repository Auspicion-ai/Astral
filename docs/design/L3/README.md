# Astral L3 design passes — foundation-dependent adoption (PLAN ONLY)

These L3 design passes plan Astral-side function signatures, unit-test batteries,
and attack-surface coverage for **GAP-11…GAP-20** (filed as
**FR-ASTRAL-11…FR-ASTRAL-20** in `docs/foundation-requests/`). They are
**PLAN ONLY**: green implementation waits for the owning Provident-Node/Firmament
contract to land. No production code or sibling source is changed.

| Component | FR / GAP | Status |
| --- | --- | --- |
| [auth-scoped-credentials](auth-scoped-credentials/design.md) | FR-ASTRAL-11 / GAP-11 | PLAN ONLY — blocked on foundation |
| [hosted-unit-visibility](hosted-unit-visibility/design.md) | FR-ASTRAL-12 / GAP-12 | PLAN ONLY — blocked on foundation |
| [ingestion-route](ingestion-route/design.md) | FR-ASTRAL-13 / GAP-13 | PLAN ONLY — blocked on foundation |
| [oauth-oidc-viewer](oauth-oidc-viewer/design.md) | FR-ASTRAL-14 / GAP-14 | PLAN ONLY — blocked on foundation |
| [public-host-config](public-host-config/design.md) | FR-ASTRAL-15 / GAP-15 | PLAN ONLY — blocked on foundation |
| [hybrid-tls](hybrid-tls/design.md) | FR-ASTRAL-16 / GAP-16 | PLAN ONLY — blocked on foundation |
| [content-store-public](content-store-public/design.md) | FR-ASTRAL-17 / GAP-17 | PLAN ONLY — blocked on foundation |
| [signed-bundles](signed-bundles/design.md) | FR-ASTRAL-18 / GAP-18 | PLAN ONLY — blocked on foundation |
| [bridge-admin-authority](bridge-admin-authority/design.md) | FR-ASTRAL-19 / GAP-19 | PLAN ONLY — blocked on foundation |
| [firmament-later-phase](firmament-later-phase/design.md) | FR-ASTRAL-20 / GAP-20 | PLAN ONLY — blocked on foundation |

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

- Docs-only pass; no source/tests changed. Current baseline remains 764 tests / typecheck / build green.
