# Astral foundation feature requests (FR-ASTRAL)

These are feature requests filed by the Astral project for the foundation apps
(`../Provident-Node`, with Firmament where noted) for the cross-project gaps
recorded as **GAP-11…GAP-20** in `docs/defects.md` and `docs/HANDOFF.md` Round 2.
FR numbers intentionally match their GAP number (`FR-ASTRAL-11` ↔ `GAP-11`).
They are filing artifacts only; Astral keeps its standalone reference adapters
and does not edit sibling source.

| FR | GAP | Owner requested | Title | Status (2026-12-24) |
| --- | --- | --- | --- | --- |
| [FR-ASTRAL-11](FR-ASTRAL-11-scoped-suite-service-credentials.md) | GAP-11 | Provident-Node `security-auth` (foundation) | Scoped suite service credentials for push ingestion | Contract pinned; implementation pending (D-41) |
| [FR-ASTRAL-12](FR-ASTRAL-12-hosted-unit-visibility.md) | GAP-12 | Provident-Node `shared-contracts` / `content-store` (foundation) | Unit-level `visibility` on `HostedUnitMetadata` / `PublicContentProviderPort` | Contract pinned; implementation pending (D-AST-02/D-36/D-37/FR-12) |
| [FR-ASTRAL-13](FR-ASTRAL-13-module-http-ingestion-route.md) | GAP-13 | Provident-Node `host-runtime` (foundation) | Declared authenticated module HTTP ingestion route / provider seam | Contract pinned; implementation pending (D-42) |
| [FR-ASTRAL-14](FR-ASTRAL-14-oauth-oidc-viewer-claims.md) | GAP-14 | Provident-Node `security-auth` / `host-runtime` (foundation) | Required OAuth/OIDC connector validation and authenticated-viewer claim port | Contract pinned; implementation pending (D-43) |
| [FR-ASTRAL-15](FR-ASTRAL-15-public-host-config-naming.md) | GAP-15 | Provident-Node `host-runtime` / `shared-contracts` (foundation; coordinator gap) | Public listener/env/CLI and public-host configuration naming | Contract pinned; implementation pending (D-44) |
| [FR-ASTRAL-16](FR-ASTRAL-16-native-tls-acme-sni-trusted-proxy.md) | GAP-16 | Provident-Node `host-runtime` (foundation) | Native TLS/ACME/SNI/cert-vault and trusted-proxy enforcement | Contract pinned; implementation pending (D-34) |
| [FR-ASTRAL-17](FR-ASTRAL-17-binary-content-store-public-serving.md) | GAP-17 | Provident-Node `content-store` / `host-runtime` (foundation) | Binary `content/` content-store, atomic writes, FileAccessEvent, reconstruction, public asset serving | Contract pinned; implementation pending (D-37) |
| [FR-ASTRAL-18](FR-ASTRAL-18-signed-bundle-installer-assembly.md) | GAP-18 | Provident-Node `module-system` / `security-auth` / `packaging` (foundation) | Runtime signed-bundle installer, trust persistence, artifact store, combined assembly | Contract pinned; implementation pending (D-38) |
| [FR-ASTRAL-19](FR-ASTRAL-19-bridge-tunnel-admin-authority.md) | GAP-19 | Provident-Node `host-runtime` / `mcp-surface` / `security-auth` (foundation) | BridgePort outbound tunnel/keepalive/static address and admin route/panel authority | Contract pinned; implementation pending (D-39/D-40) |
| [FR-ASTRAL-20](FR-ASTRAL-20-firmament-later-phase-seams.md) | GAP-20 | Provident-Node / Firmament (foundation; deferred/open) | Firmament NAT/mTLS enrollment, E2E encrypted-session key lifecycle, and later-phase offline cache | Deferred by accepted ruling (D-AST-07/D-AST-08); not rejected |


> **Provident-Node disposition (2026-12-24):** see [PROVIDENT-NODE-DISPOSITION.md](PROVIDENT-NODE-DISPOSITION.md). FR-ASTRAL-11…19 are contract-pinned in Provident-Node design corpus commit `00be67b` and pending production implementation; FR-ASTRAL-20 is deferred by accepted ruling (D-AST-07/D-AST-08), not rejected. No FR was rejected.

## L3 design passes (PLAN ONLY)

Astral-side planned signatures, `*-UT-*` test batteries, and `*-AV-*` attack
surfaces for adopting these foundation contracts live in `docs/design/L3/`
(GAP-11…20 → FR-ASTRAL-11…20). Green implementation awaits foundation work.

## Filing status

All requests were filed 2026-12-23 against the 2026-12-23 Astral–Firmament
rulings `D-AST-01…10` and approved Provident-Node foundation extensions
(`astral-firmament-extensions.md`, D-33…D-44). As of 2026-12-24, **FR-ASTRAL-11…19
are contract-pinned in the Provident-Node design corpus and pending production
implementation; FR-ASTRAL-20 is deferred by accepted ruling (D-AST-07/D-AST-08),
not rejected. No FR was rejected.** The reference shapes in Astral are consumer
workarounds/seams, not foundation implementation claims.

## Filing mechanics

- File each request against the owning foundation's tracker with the symptom,
  contract, acceptance rows, and security invariants above.
- Never patch `../Provident-Node` or `../Firmament` from Astral; record the
  disposition in `docs/defects.md` / `docs/HANDOFF.md` when the owner responds.
- Update `docs/decisions.md` / `docs/pending.md` when a request lands or a
  deferred contract is opened.
