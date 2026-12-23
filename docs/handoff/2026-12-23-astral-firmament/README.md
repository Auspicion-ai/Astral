# Astral handoff — Astral–Firmament stack rulings (2026-12-23)

- **For:** the Astral project agent.
- **Source:** Auspicion Suite top-level architecture rulings `D-AST-01…10` (2026-12-23) in `suite-design/docs/decisions.md`, reflected in the revised `docs/specs/astral.md` and `docs/specs/astral-mvp-design.md`, plus the approved Provident-Node foundation extensions and Wave-1 `shared-contracts` delta.

## What was copied / updated

- **Primary contracts (updated in `docs/specs/`):**
  - `astral.md` — baseline contract revised per D-AST-01…10.
  - `astral-mvp-design.md` — feature-minimal design revised per D-AST-01…10.
- **Reference copies (this handoff folder):**
  - `suite-design/docs/specs/firmament.md` — external Firmament boundary contract (peer tool).
  - `suite-design/docs/decisions.md` — full suite decision register (see rows `D-AST-01…10` and amended `FIRMAMENT-AUTH`/`FIRMAMENT-DATAFLOW`/`ASTRAL-MVP-DEPLOYMENT`).
  - `provident-node/strata/L1/astral-firmament-extensions.md` and `reviews/astral-firmament-rulings.md` — approved foundation-extension scope, component roster/waves, and Provident-Node local rulings `D-33…D-40`.
  - `provident-node/strata/L2/shared-contracts/**` — Wave-1 shared-contracts L2/L3 delta (public surface, TLS/trusted proxy, guest session/authority, content store, signed bundles, bridge, tool exposure metadata, operator admin route/panel registry; `SC-IT-53…62`, `SC-UT-29…45`).
  - `provident-node/strata/canonical/{refusals,limits,contracts}.json` + `generated/contracts.md` — canonical census the foundation will implement against.

## Key rulings affecting Astral (do not reopen)

1. **Runtime / deployment (D-AST-01/03/05/06):** Astral is a **Provident modular app on Provident-Node** (Firmament is an external service). Three modes: own webhost; modules sideloaded into another Provident app via **runtime signed-bundle install** (Ed25519, trusted publisher keys, per-app namespace, combined assembly) and projected to Firmament; and tunnelling another locally-hosted web app via a generic bridge target (local bridge client lives in Provident-Node host bridge subsystem).
2. **Viewer roles (D-AST-02, Provident-Node D-35 follow-up):** anonymous visitors are **guests**; guests get an **in-memory guest session** + canonical `provident_guest_session` cookie on the public surface and read-only access to the PUBLISHED public projection only (no mutations, module/runtime caps, MCP, operator/admin, or non-public records). Authenticated non-guest viewers require validated **OAuth/OIDC** connectors; privileged users see operator panes. Reuse the existing `guest` role/`Authority.kind='guest'` concept; do not add arms to closed `DoorAuthority`/`CallerClass`.
3. **Hybrid TLS (D-AST-03):** native TLS-at-host (ACME/Let's Encrypt, self-signed intranet, SNI/custom-domain store) **and** trusted-proxy mode behind Firmament/external proxy (peer-address allowlist, required `X-Forwarded-Proto: https`). No plaintext `tls:true` fallback.
4. **Public presentation (D-AST-04):** additive **stage-only / owner-selected minimal formatting** projection rendered without the foundation four pane-placement zones (`top`/`left`/`stage`/`right`/`bottom`), pane chrome, tab strip, menus, or workspace panes/zones, and without operator/admin/credential DOM. Server-rendered sanitized public HTML (Provident-Node D-36). App/Electron 0.5.x parity untouched; viewer-scoped realm layout is speculative/deferred.
5. **Public serving surface (Provident-Node D-33):** host-runtime owns the public listener/route class, Host/Origin/CSP, reserved route/slug namespace (including `/.well-known/acme-challenge/*`, `/mcp`, `/auth/*`, `/channel/*`, `/bootstrap/*`), guest/authenticated gate, and binary asset serving; Astral modules provide unit graphs/metadata/presentation via a declared content/publication provider port. Public host must be distinct from app/operator hostnames.
6. **Storage (D-AST-01, Provident-Node D-37 follow-up):** new host-managed **content-store** subdivision owns the binary-capable `content/` root + `ContentAssetStorePort`; existing text-only module storage is unchanged.
7. **Firmament bridge (D-AST-06/07/08):** generic `BridgeTarget = { targetId, kind: "provident-app" | "local-web-app", label? }`; phase 1 is live-or-fail; **offline fallback cache deferred** to a later phase (option 1: disabled by default, encrypted at rest, GUI-only enablement/keys, MCP read-only status). End-to-end **encrypted session** is split from the cache (renamed from "mirroring") and its key lifecycle/handoff/recovery remains open in `firmament.md` §7.4.
8. **Push ingestion (D-AST-09):** revision-authoritative `provident-graph/1`; exact replay of current `(unitId, revision, contentHash)` = no-op; different hash at higher revision updates; equal/lower revision = stale refusal; metadata-only change requires higher revision; scoped authenticated route + MCP push tool using suite service credentials/bridge mTLS; MCP signature carries/derives `state` + content hash.
9. **D4 carve-out (D-AST-10, Provident-Node D-40 follow-up):** security config (bridge creds/certs, encrypted-session config, later-phase cache enablement/keys, custom-domain/TLS/ACME) is **GUI-only in privileged operator-gated panes**; module tool metadata `mcpExposed`/`guiOnly`/`adminOnly` (legacy defaults) enforced in MCP filtering; non-exposed direct calls return existing non-enumerating `tool-unknown`; generic operator-origin admin route/panel registry (not frozen RPC method census).

## What to do next (per Astral AGENTS.md gates)

1. Read this README, `docs/HANDOVER.md` (amended note), revised `docs/specs/astral.md` + `astral-mvp-design.md`, and the handoff reference copies.
2. **Design/spec gate first:** the existing implementation (Units A–D, 298 tests green) reflects the old MVP and is now **behind the revised contract**. Run the Astral AGENTS.md proposal-review/spec gate for the revised scope before changing code. Do not implement directly from this handoff without the gate.
3. Proposed workstreams (split into units per RCA-5, each red→green→adversarial→greens):
   - **Viewer roles/auth:** guest in-memory sessions + public cookie + read-only public projection path; required OIDC/OAuth non-guest validation; privileged operator panes.
   - **Public presentation & serving:** server-rendered sanitized stage-only/minimal projection (no four-zone chrome/operator DOM), reserved namespace/slug rules, public host isolation, public CSP/cache.
   - **Hybrid TLS:** native ACME/self-signed/SNI + trusted-proxy mode; fix `tls:true` false assurance; read-only public status.
   - **Push ingestion:** revision precedence + scoped auth + MCP signature reconciliation (`state`, `content_hash`, `revision`).
   - **Deployment modes/sideload:** signed-bundle module bundle (Ed25519, publisher trust, per-app namespace, combined assembly) and Firmament projection interfaces.
   - **Bridge/tunnel:** Astral-side bridge status/static address/generic target config; local bridge client is a Provident-Node host subsystem (do not reimplement locally in Astral).
   - **MCP surface/operator panes:** update provisional tool set/parity for revised spec; remove duplicate `astral_edit_graph` in favor of `astral_push_graph`; tool exposure metadata; GUI-only privileged operator panes.
4. **Do not implement offline fallback cache or E2E encrypted-session key lifecycle** in phase 1 beyond the pinned seams; track as deferred/open.
5. Record any cross-project gap in `docs/defects.md`/`docs/HANDOFF.md`; never patch Provident-Node or Firmament source from this repo.
