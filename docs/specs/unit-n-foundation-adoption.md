# Unit N — Green Adoption Against Local Provident-Node: Green-Scenario Artifact

- **Date:** 2026-12-25
- **Source:** Provident-Node local project implementation commits through `decd1f5` (contracts `00be67b`/`c3e40e1` + content-store/security-auth/module-system/host-runtime/mcp-surface/TLS-OIDC implementations). No production npm release; local instance copied/built under `node_modules/provident-node` via `npm run sync:provident-node`.
- **Scope:** Astral adoption wrapper `src/adoption/index.ts` over real Provident-Node modules; A11–A19 L3 green battery; standalone reference harness/seams remain.
- **Scenarios verified (8 tests, `tests/unit-n-foundation-adoption.test.ts`; red set: suite load failure before adapter; intermediate 2 failed / 6 passed; final 8/8):**
  - **A11:** provision scoped credential once; verify bearer decision `{toolId, scopes, authorityKind}`; source_tool mismatch `scope-insufficient`; app-origin admin refused `admin-origin-required`; raw token absent from credential JSON.
  - **A12/A17:** content-store unit/asset/presentation round-trip on disk, SHA-256 digest, visibility gating through `PublicContentProviderPort` (guest public only; authenticated unit non-enumerating `content-store-unknown`), invalid visibility refused.
  - **A13:** `ModuleIngestionProviderPort` pushGraph applied/noop/stale and inactive-module refusal against content store.
  - **A14:** `PublicViewerSessionService` beginLogin/completeCallback/validate/logout, canonical `provident_public_viewer_session` cookie, single-use state replay `oidc-state-mismatch`.
  - **A15:** D-44 `resolvePublicHostConfig` defaults/precedence/refusal and host/listener separation validation.
  - **A16:** `validateHostTlsConfiguration` `tls-required` false-assurance refusal and valid bound listener; `validateTrustedProxyRequest` allow/refuse.
  - **A18:** signed-bundle manifest validation refusal, deterministic assembly digest, public-key-only trust service add/lookup/namespace refusal + redaction.
  - **A19:** `BridgePort` status + `bridge-cache-unsupported`; admin route registry operator authority/allowed vs app-origin refusal; tool exposure validation/filtering hides GUI-only tool.
- **Validation trio:** `npm test` green (**781 tests**, 42 files), `npm run typecheck` clean, `npm run build` clean.
- **Boundary:** adoption adapters consume the local Provident-Node instance; no sibling source edited. Standalone Astral reference harness remains intact until a production Node release is adopted. FR-ASTRAL-20 remains deferred.
