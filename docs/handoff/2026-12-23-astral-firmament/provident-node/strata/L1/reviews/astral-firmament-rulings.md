# Astral–Firmament foundation extension rulings (D-33…D-40)

- **Date:** 2026-12-23
- **Scope:** Provident-Node design corpus; read-only review/decision record. **No code or L2/L3 contract changed by this record.**
- **Inherited inputs:** Suite-Design `docs/decisions.md` D-AST-01…10 (2026-12-23), `docs/specs/firmament.md`, `docs/specs/astral.md`, `docs/specs/astral-mvp-design.md`.
- **Scoping artifact:** `strata/L1/astral-firmament-extensions.md` (component deltas, dependency waves, delegation plan).

## Rulings

| ID | Ruling (accepted option) | Key consequences |
|---|---|---|
| **D-33** | Host-owned public web surface + declared module content-provider port. | `host-runtime` owns public listener/route class, Host/Origin/CSP, reserved route/slug namespace, guest/auth gate, binary asset serving; Astral modules register graphs/metadata/presentation via declared provider port. |
| **D-34** | `host-runtime` owns TLS, ACME, SNI map, and trusted-proxy policy. | Real `node:https` listener, ACME/self-signed/SNI, vault cert refs, per-listener bind separation, trusted-proxy peer allowlist + required forwarded HTTPS proto; plaintext `tls:true` false-assurance path fixed. |
| **D-35** | Guest sessions with a limited read-only authority class. | Guest session token/cookie (canonical cookie/limit/record census additions), guest session lifecycle/rotation/revocation/rate limits, closed read-only guest authority arm; guests never gain mutations/module/runtime capabilities/MCP/operator access/non-public records. Authenticated non-guest viewers validate via required OAuth/OIDC connectors; privileged panes stay role/scope + admin-origin + CSRF + fresh re-auth. |
| **D-36** | Host-side sanitized server-rendered public HTML projection + Astral-owned per-unit presentation config. | Public projection renders sanitized hosted-unit graph data with public CSP/cache policy; no realm-channel auth/browser shell for guests; shared sanitizer/CSS grammar; app/Electron 0.5.0 four-zone parity untouched; viewer-scoped layout out of scope. |
| **D-37** | New host-managed content/asset store root in ProfileLayout with a declared provider port. | Binary-capable, content-type metadata, bounds, atomic writes, path jail, event-tracked file access, reconstruction, public-serving integration; existing text-only `module-storage` contract unchanged. |
| **D-38** | Signed manifest + trusted publisher key store + per-app namespace. | Bundle manifest/artifact digests + publisher signature; trusted publisher keys in privileged operator pane; installer at operator-origin/stdio boundary; persistence under `module-artifacts/`; per-app ownership namespace + combined assembly identity; admission verifies on load; modules remain trusted/no-sandbox. |
| **D-39** | `shared-contracts` bridge port + `host-runtime` bridge subsystem. | Shared `BridgeTarget`/`BridgeStatus`/state/provider port; host outbound multiplexed mTLS tunnel, vault cert refs, keepalive/backoff/reconnect, static address, operator-origin GUI route; generic `provident-app`/`local-web-app` targets; Firmament external; phase 1 live-or-fail, cache deferred. |
| **D-40** | Manifest/registry tool exposure metadata + operator-origin admin route/panel extension contract. | `mcpExposed`/`guiOnly`/`adminOnly` metadata in module declarations and MCP filtering; generic privileged operator-origin admin route/panel registration (admin cookie + CSRF + fresh re-auth + audit; never app-origin); default MCP composition wires `modulePort`. |

## Follow-up rulings (2026-12-23)

| Follow-up | Ruling |
|---|---|
| Guest role | Reuse existing built-in `guest` role/`Authority.kind='guest'`; add in-memory guest sessions in `security-auth`, canonical cookie `provident_guest_session` on `public` origin, read-only public-projection scope; `DoorAuthority`/`CallerClass` stay closed/unchanged; existing MCP `allowGuest` remains separate/local. |
| Guest persistence | In-memory only; bounded TTL/rotation/revocation/rate/capacity; restart logs guests out; no durable profile root/reconstruction. |
| Module content access | New declared `content`/`publication` module door + capability in `MainHalfCtx`/manifest; amends D-24 exact-10-key rule to 11 keys; mediated by `module-system` via `PublicContentProviderPort`/`ContentAssetStorePort`. |
| Content store | New `content-store` subdivision (#19) implements `ContentAssetStorePort` and owns the `content/` root; `profile-store` stays durability/WAL/FileAccessEvent provider; `module-storage`/`StoragePort` stay text-only v1. |
| Signed bundle | Ed25519 closed phase-1 algorithm; operator-held private signing keys; public trust keys in `provident-bundle-trust.json` via `ControlPolicyPersistencePort` kind `bundle-trust`; verified bundles under `module-artifacts/bundles/<appNamespace>/<bundleId>/` via extended `ModuleArtifactPersistencePort`; combined assembly identity. |
| BridgePort/D-10 | `shared-contracts` declares `BridgePort`; `host-runtime` implements it and injects the port into consumers (`mcp-surface`/status/operator) with no consumer source import/back-edge; D-10 note: composition root may implement shared provider ports; cycles forbidden. |
| Admin routes/panels | Separate operator-origin HTTP route/panel registry (`AdminRouteRegistration`/`AdminPanelRegistration` + `AdminRoutePanelPort`), not frozen RPC method census; `security-auth` owns registry/authority; admin cookie+CSRF+fresh re-auth+audit; never app-origin. |
| Tool metadata policy | Legacy defaults `mcpExposed:true/guiOnly:false/adminOnly:false`; contradicting flags refuse `tool-exposure-conflict`; non-exposed tools omitted from `tools/list`; direct call returns existing non-enumerating `tool-unknown`. |
| Public host rule | Public host distinct from app/operator hostnames (D-17); separate public listener/bind/port; no plaintext fallback. |

## Status and constraints

- All rulings are accepted; no pending decisions in D-33…D-40.
- Canonical additions (refusal/limit/cookie/core-record/provider-port/ProfileLayout entries) must be single-sourced in `strata/canonical/*.json`, then propagated with `node strata/tools/docs-generate.mjs` and checked with `node strata/tools/docs-lint.mjs`.
- Per-component L2/L3 authoring follows `strata/L1/astral-firmament-extensions.md` §3 waves; one independent subagent per component; independent read-only adversarial review; no production code in the design phase.
- Open follow-ups inherited from Suite-Design: Firmament NAT keepalive/reconnect/static-address + mTLS enrollment/rotation/revocation (`firmament.md` §7.3); end-to-end encrypted-session key lifecycle/handoff/recovery (`firmament.md` §7.4); later-phase offline fallback cache (`firmament.md` §7.5, D-AST-08); MCP surface provisional (`pending.md` #2).
