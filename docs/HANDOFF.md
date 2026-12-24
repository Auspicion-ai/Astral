# Astral → Suite-Tool Issue Handoff

This is the issue-handoff document (AGENTS.md item 5): the finished catalogue
of requirement gaps / defects discovered while building Astral or consuming a
suite tool's source. Each row is an issue candidate for the ORIGINAL project
(the tool's own adjacent folder). This repo does NOT fix another tool's source
— the fix shapes below are owned by the tool's project.

Full catalogue: `docs/defects.md` (this file is the handoff assembly; defects.md
is the living tracker). Where relevant, "consumer workaround" = what Astral
does today so the gap is not blocking.

---

## Round 1 — (no sibling-tool defects yet)

Unit A (core webhost) is implemented (2026-09-01). The adversarial pass recorded
5 spec gaps (GAP-1–5) in `docs/defects.md`; these were **Astral-internal
requirement gaps** (they reference Astral's own `docs/specs/astral-mvp-design.md`
sections), NOT sibling-tool defects, so they were not handoff candidates. All 5
are now **RESOLVED** (GAP-1/2/3/4 in code+tests+spec, GAP-5 via the §5.4.1
"HTTP surface" spec pin).

Unit B (authoring + assets + site) is implemented (2026-09-01). Its adversarial
pass recorded 2 spec gaps (GAP-6–7) in `docs/defects.md`; these are also
**Astral-internal requirement gaps** (they reference Astral's own
`docs/specs/astral-mvp-design.md` sections), NOT sibling-tool defects, so they
are not handoff candidates.

Unit C (public serving) is implemented (2026-09-01). Its adversarial pass
recorded 2 spec gaps (GAP-8–9) in `docs/defects.md`; these are also
**Astral-internal requirement gaps** (they reference Astral's own
`docs/specs/astral-mvp-design.md` sections), NOT sibling-tool defects, so they
are not handoff candidates.

Unit D (MCP surface) is implemented (2026-09-01). Its adversarial pass recorded
1 package gap (GAP-10) in `docs/defects.md` (double-encoded asset path stored
but unservable); this is an **Astral-internal requirement gap** (it references
Astral's own `docs/specs/astral-mvp-design.md` §5.6/§7.6), NOT a sibling-tool
defect, so it is not a handoff candidate.

No suite tool's source has been consumed against its contract yet, so no
sibling-tool defect has been discovered. The first handoff round will open when
a suite tool's source is consumed against its `docs/specs/*.md` contract.

## Round 2 — Astral–Firmament foundation extension gaps (2026-12-23)

The 2026-12-23 revised scope (D-AST-01…10 + approved Provident-Node foundation
extensions) exposed cross-project gaps in the handoff foundation contracts.
These are recorded in `docs/defects.md` as **GAP-11…GAP-20** and are handoff
candidates for the owning projects; this repo does NOT patch another project's
source. Astral provides labeled local reference adapters/seams for the
standalone harness and records foundation ownership here.

| GAP | Owning project | Issue summary | Astral consumer workaround |
| --- | --- | --- | --- |
| **GAP-11** | Provident-Node (`security-auth`) | Scoped suite service credentials (toolId/scopes incl. `astral:push`/expiry, bridge mTLS identity) not contracted (D-AST-09 remaining work). | Reference `ScopedCredentialVerifier` seam; transport-only credentials.  Filed as `docs/foundation-requests/FR-ASTRAL-11-scoped-suite-service-credentials.md`. |
| **GAP-12** | Provident-Node (`shared-contracts`/`content-store`) | `HostedUnitMetadata` lacks unit-level `visibility: 'public'\|'authenticated'`. | Optional Astral-local visibility field.  Filed as `docs/foundation-requests/FR-ASTRAL-12-hosted-unit-visibility.md`. |
| **GAP-13** | Provident-Node (`host-runtime`) | No declared general module HTTP ingestion-route capability (D-AST-09 vs D-33/D-40); production push route needs a host-runtime seam or MCP/bridge mTLS route. | Reference `POST /_astral/push` on app/operator harness.  Filed as `docs/foundation-requests/FR-ASTRAL-13-module-http-ingestion-route.md`. |
| **GAP-14** | Provident-Node (`security-auth`/`host-runtime`) | Required OAuth/OIDC connector validation and authenticated-viewer claim port not defined in handoff. | Fail-closed `OAuthOidcConnector` seam.  Filed as `docs/foundation-requests/FR-ASTRAL-14-oauth-oidc-viewer-claims.md`. |
| **GAP-15** | Provident-Node (`host-runtime`/`shared-contracts`) | Public listener/env/CLI and public host config naming unspecified (coordinator gap). | Server options `publicHost`/`appHost`/`operatorHost`.  Filed as `docs/foundation-requests/FR-ASTRAL-15-public-host-config-naming.md`. |
| **GAP-16** | Provident-Node (`host-runtime`) | Real native TLS/ACME/SNI/cert-vault/trusted-proxy implementation absent from handoff (PLAN ONLY shared-contracts only). | `TlsReferenceAdapter` validation/status; no real cert issuance; refuses false assurance.  Filed as `docs/foundation-requests/FR-ASTRAL-16-native-tls-acme-sni-trusted-proxy.md`. |
| **GAP-17** | Provident-Node (`content-store`/`host-runtime`) | Real `content/` ProfileLayout store, atomic writes, FileAccessEvent, reconstruction, public asset serving absent from handoff. | In-memory `ContentAssetReferenceStore` with bounds/path jail/digest/version; provider port seam.  Filed as `docs/foundation-requests/FR-ASTRAL-17-binary-content-store-public-serving.md`. |
| **GAP-18** | Provident-Node (`module-system`/`security-auth`/`packaging`) | Signed-bundle installer/trust persistence/artifact store/combined assembly absent from handoff. | `BundleReferenceVerifier` Ed25519 + in-memory trust/install records; private keys never accepted/stored.  Filed as `docs/foundation-requests/FR-ASTRAL-18-signed-bundle-installer-assembly.md`. |
| **GAP-19** | Provident-Node (`host-runtime`/`mcp-surface`/`security-auth`) | `BridgePort` outbound tunnel/keepalive/static address and `AdminRoutePanelPort` authority/dispatch absent from handoff. | `BridgeReferencePort` state/status adapter + `OperatorPaneReferenceRegistry`; no tunnel/network code.  Filed as `docs/foundation-requests/FR-ASTRAL-19-bridge-tunnel-admin-authority.md`. |
| **GAP-20** | Provident-Node/Firmament (open/deferred) | NAT keepalive/mTLS enrollment (`firmament.md` §7.3); E2E encrypted-session key lifecycle (`firmament.md` §7.4); later-phase offline cache (D-AST-08). | `bridge-cache-unsupported`/`encryptedSession` boolean seams only; tracked in `docs/pending.md`.  Filed as `docs/foundation-requests/FR-ASTRAL-20-firmament-later-phase-seams.md`. |

**Disposition (2026-12-24):** all GAP-11…19 foundation requests have **contracts pinned in the Provident-Node design corpus** (commit `00be67b`, D-33…D-44) with canonical records/ports/limits/refusals/cookies/ProfileLayout entries, per-component L2/L3 contracts and test/attack cases; **production implementation in Provident-Node is still pending** (no Node release claims these features). GAP-20 remains **deferred by accepted ruling** D-AST-07/D-AST-08, not rejected. No FR was rejected. See `docs/foundation-requests/PROVIDENT-NODE-DISPOSITION.md` and each FR's §7 disposition.

**Astral-internal resolved gap:** GAP-21 — revised contract import dropped
GAP-3/5/6/7/8/9 pins and `docs/specs/firmament.md`; restored/adapted in the
2026-12-23 spec-reconciliation unit (AR-09).

## Handoff mechanics

- The owning project receives these as issues (symptom / reproduction / root
  cause / proposed fix shape above). File them against the tool's own tracker.
- None of these require a behavior change in THIS repo to unblock; the consumer
  workarounds are in place.
- Environment-only findings and top-level architecture questions are NOT tool
  defects — they are recorded in `docs/decisions.md` / `docs/pending.md` for
  this repo's own maintenance.
