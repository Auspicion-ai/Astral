# L3 design — Signed-bundle installer, trust persistence, artifact store, combined assembly

- **Status:** PLAN ONLY — contract pinned in Provident-Node commit `00be67b`; **production implementation pending** — green adoption awaits foundation implementation (FR-ASTRAL-18 / GAP-18).
- **Date:** 2026-12-23
- **Companion:** [`unit-tests.md`](./unit-tests.md), [`attack-surface.md`](./attack-surface.md), `docs/foundation-requests/PROVIDENT-NODE-DISPOSITION.md`, `docs/foundation-requests/` FR-ASTRAL-18, `docs/defects.md` GAP-18, `docs/specs/astral-revision-unit-contracts.md`.
- **Current Astral seam / integration points:** `src/domain/bundle.ts` (`BundleReferenceVerifier`, `BundleTrustStore`, `BundleInstaller`), `src/domain/astral-bundle.ts` (manifest builder/projection).
- **Dependencies / consumers:** Provident-Node `module-system`/`security-auth`/`packaging` FR-ASTRAL-18. Consumers: operator-origin/stdio installer, trust store persistence, artifact store, combined app assembly/admission.

## 1. Scope and boundary

This L3 pass plans Astral-side function signatures, validation/refusal/log
contracts, and test seams for adopting the foundation contract requested by
**FR-ASTRAL-18 (GAP-18)**. No production code changes in this pass; the
standalone reference adapter/seam remains current until the owning foundation
lands. Astral does not edit sibling source.

## 2. Planned TypeScript-style signatures

```ts
export interface BundleTrustPort {
  addPublicKey(record: BundleTrustRecord): Promise<Outcome<BundleTrustRecord>>;
  revoke(publisherKeyId: string, options?: { expectedVersion?: number; reason?: string }): Promise<Outcome<BundleTrustRecord>>;
  get(publisherKeyId: string): Promise<Outcome<BundleTrustRecord>>;
  list(): Promise<Outcome<BundleTrustRecord[]>>;
}
export interface ModuleArtifactPersistencePort {
  writeBundle(input: { appNamespace: string; bundleId: string; manifestDigest: string; artifacts: BundleArtifacts }): Promise<Outcome<{ bundlePath: string; version: number }>>;
  readBundle(input: { appNamespace: string; bundleId: string }): Promise<Outcome<{ manifest: SignedBundleManifest; artifacts: BundleArtifacts }>>;
}
export interface BundleInstallerPort {
  install(input: { manifest: SignedBundleManifest; artifacts: BundleArtifacts; origin: 'operator-origin' | 'stdio' }): Promise<Outcome<BundleInstallRecord>>;
  enable(input: { appNamespace: string; bundleId: string; expectedVersion?: number }): Promise<Outcome<BundleInstallRecord>>;
  disable(input: { appNamespace: string; bundleId: string; expectedVersion?: number }): Promise<Outcome<BundleInstallRecord>>;
  list(): Promise<Outcome<BundleInstallRecord[]>>;
}
export function validateSignedBundleManifest(input: unknown): Outcome<SignedBundleManifest>;
```

## 3. State, invariants, validation order, refusals and logging

- Closed phase-1 Ed25519 signature; canonical manifest digest, artifact digests, deterministic assembly digest; private signing keys never accepted/stored/returned.
- Trust store public-key-only persistence (`provident-bundle-trust.json` kind `bundle-trust`); active/revoked states; namespace/ownedModules containment; bounded records/keys/versions.
- Installer origin `operator-origin`/`stdio` only; app-origin/browser/MCP/public refused `admin-origin-required`/`admin-forbidden`; no partial install/poisoning.
- Artifact persistence `module-artifacts/bundles/<appNamespace>/<bundleId>/` per-app namespace/CAS/version conflict; admission re-verifies on load.
- Refusals: `bundle-malformed`, `bundle-limit-refused`, `bundle-signature-invalid`, `bundle-publisher-untrusted`, `bundle-digest-mismatch`, `bundle-namespace-refused`, `bundle-assembly-mismatch`, `bundle-version-conflict`, `bundle-install-refused`, `secret-value-refused`/`value-not-admitted`.
- Log: `{level:'error'|'warn', subsystem:'astral.bundles', event:'bundle.refused', operation, refusal, correlationId/requestId, subject:<bundleId|publisherKeyId>, field, detail:{redacted:true}}`; no key/signature bytes.

## 4. Test seams and fixtures

- Deterministic injected clock (`now`) for expiry/reauth/rotation; no ambient wall-clock assertions.
- Injected fault/refusal seams for foundation ports (auth/connector/vault/filesystem/ACME/tunnel) so every refusal path is reachable without network or real keys.
- Fixed IDs/bytes/digests; no private keys/real credentials in fixtures; secret sentinels for redaction checks.
- Every malformed/invalid case asserts typed refusal/reason, structured redacted log, no state mutation, no uncaught throw/unhandled rejection.
- Battery IDs: `A18-UT-nn` (`unit-tests.md`); attack vectors `A18-AV-nn` (`attack-surface.md`).

## 5. Exit criteria when the foundation contract lands

- Implement the production adapter behind these signatures with `A18-UT-*`, `A18-AV-*`, and the validation trio (`npm test`, `npm run typecheck`, `npm run build`).
- Verify reference-adapter behavior does not regress and no foundation/sibling source is modified from this repo.
