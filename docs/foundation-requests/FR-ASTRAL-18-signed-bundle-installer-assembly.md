# FR-ASTRAL-18 — Runtime signed-bundle installer, trust persistence, artifact store, combined assembly

- **Filed:** 2026-12-23
- **Owner requested:** Provident-Node `module-system` / `security-auth` / `packaging` (foundation)
- **Gap:** GAP-18 (`docs/defects.md`; `docs/HANDOFF.md` Round 2)
- **Priority / status:** P1 — required for D-AST-05 module sideload and combined assembly — **CONTRACT PINNED — PRODUCTION IMPLEMENTATION PENDING** (Provident-Node design corpus, commit `00be67b`; see [PROVIDENT-NODE-DISPOSITION.md](PROVIDENT-NODE-DISPOSITION.md); not yet implemented in production)
- **Related:** D-AST-05; D-38 (`astral-firmament-extensions.md`); `docs/defects.md` GAP-18; `docs/specs/astral.md` §5.12/§6.16/§7.18

## 1. Use case

D-AST-05/D-38 require runtime signed-bundle module sideload: Ed25519 signature verification over a canonical manifest, trusted publisher keys (public only), per-app namespace ownership, `module-artifacts/` persistence, controlled enable/disable, and combined assembly. The handoff has record schemas/ports only, no module-system/packaging implementation. Astral provides reference verification/trust/install records (`src/domain/bundle.ts`, `src/domain/astral-bundle.ts`) with Ed25519 public keys, canonical manifest digest/artifact digests/assembly digest, operator-origin/stdio install admission, and no private-key storage.

## 2. Requested contract

- Implement signed-bundle installer admission from path/tarball or operator/stdio origin: verify Ed25519 signature, manifest/artifact digests, assembly digest, schemaVersion/signatureAlgorithm closed to `ed25519`, size/artifact/file/path bounds.
- Implement public-key-only `BundleTrustPort` persistence (add/revoke/list) with trust stores bounded/no private keys; publisher `appNamespaces`/`ownedModules` containment and canonical refusals (`bundle-malformed`, `bundle-limit-refused`, `bundle-signature-invalid`, `bundle-publisher-untrusted`, `bundle-digest-mismatch`, `bundle-namespace-refused`, `bundle-assembly-mismatch`, `bundle-version-conflict`, `bundle-install-refused`, `secret-value-refused`/`value-not-admitted`).
- Extend `ModuleArtifactPersistencePort`/artifact store for `module-artifacts/bundles/<appNamespace>/<bundleId>/`, per-app ownership namespace, install/enable/disable/version state, and combined descriptor/assembly identity; no partial install/poisoning on refusal.
- Enforce installer origin authority: operator-origin or local stdio only; app-origin/browser/MCP/public refused `admin-origin-required`/`admin-forbidden`; modules remain trusted/no-sandbox with no private signing key acceptance.
- Provide Astral module bundle/projection descriptor surfaces (manifest builder without private keys; `FirmamentProjectionDescriptor` modes own-webhost/sideloaded-combined/local-web-app-tunnel) and docs/guides for consumers.

## 3. Acceptance rows

- A valid Ed25519 signed manifest installs via operator-origin/stdio, persists under the app namespace, and reports assembly identity; enable/disable transitions work; list reflects state.
- Wrong key/signature, untrusted/revoked publisher, namespace/ownedModule escape, manifest/artifact/assembly digest mismatch, version conflict, oversized/malformed/secret-bearing manifest all refuse with canonical reasons and no partial state.
- App-origin/browser/MCP/public install attempts refuse; private keys are never accepted/stored/returned; no network/tunnel/filesystem implementation is claimed beyond the artifact store and verification contract.
- Trust rotation/revocation and persistence survive restart with bounded records and redacted errors/logs.

## 4. Security and invariants

Supply-chain boundary: only public keys in trust records; signatures/digests/namespace containment are mandatory; operator/stdio admission only; fail closed with no partial install; never log key material or untrusted manifest contents.

## 5. Consumer workaround / current Astral seam

Astral does not patch the foundation and keeps the standalone reference adapter/seam documented in `docs/defects.md` GAP-18 and `docs/HANDOFF.md` Round 2. This request asks the owning foundation to pin/implement the production contract; Astral will adopt it once published.

## 6. Compatibility and non-goals

- Preserve phase-1 fail-closed behavior and existing reference-adapter shapes where possible; new fields/shapes are additive/versioned or explicitly refusal-pinned.
- Do not implement later-phase deferred items ahead of their contracts (see FR-ASTRAL-20 for GAP-20).
- Do not edit sibling-tool source from Astral; this filing is the handoff artifact for the owning project.

## 7. Provident-Node disposition (2026-12-24)

- **Ruling:** D-38 (accepted 2026-12-23; see `../Provident-Node/strata/L1/reviews/astral-firmament-rulings.md` and `astral-gap-decisions.md`).
- **What updated:** Ed25519 `SignedBundleManifest`/`BundleTrustRecord`/`BundleInstallRecord`, public-key-only `BundleTrustPort`/`provident-bundle-trust.json`, `module-artifacts/bundles/<appNamespace>/<bundleId>/`, operator/stdio installer boundary, namespace/assembly/refusals; cases `SC-IT-58`, `SEC-IT-56`, `MS-IT-59/60`, `PS-IT-43/44`, `PKG-IT-44`; guide refs.
- **Still open:** Provident-Node admission/verification/trust/artifact persistence/combined assembly production implementation.
- **Status:** Contract pinned in the Provident-Node design corpus; production implementation pending. No part of this FR was rejected.
