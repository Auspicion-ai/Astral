# L3 design — Binary content store, FileAccessEvent/reconstruction, public provider

- **Status:** PLAN ONLY — **green implementation awaits foundation work** (FR-ASTRAL-17 / GAP-17).
- **Date:** 2026-12-23
- **Companion:** [`unit-tests.md`](./unit-tests.md), [`attack-surface.md`](./attack-surface.md), `docs/foundation-requests/` FR-ASTRAL-17, `docs/defects.md` GAP-17, `docs/specs/astral-revision-unit-contracts.md`.
- **Current Astral seam / integration points:** `src/domain/assets.ts` (`AssetStore`), `src/reference/content.ts` (`ContentAssetReferenceStore`, `PublicContentProviderReference`), `src/server/public-server.ts` asset serving.
- **Dependencies / consumers:** Provident-Node `content-store`/`host-runtime` FR-ASTRAL-17 + FR-ASTRAL-12 visibility. Consumers: public asset route/provider, management asset tools, host FileAccessEvent/reconstruction.

## 1. Scope and boundary

This L3 pass plans Astral-side function signatures, validation/refusal/log
contracts, and test seams for adopting the foundation contract requested by
**FR-ASTRAL-17 (GAP-17)**. No production code changes in this pass; the
standalone reference adapter/seam remains current until the owning foundation
lands. Astral does not edit sibling source.

## 2. Planned TypeScript-style signatures

```ts
export interface ContentAssetStorePort {
  putAsset(input: { unitId: string; path: string; content: Uint8Array; contentType: string; expectedVersion?: number }): Promise<Outcome<ContentAssetMetadata>>;
  getAsset(input: { unitId: string; path: string; includeContent?: boolean }): Promise<Outcome<ContentAssetMetadata & { content?: Uint8Array }>>;
  listAssets(input: { unitId: string }): Promise<Outcome<ContentAssetMetadata[]>>;
  withdrawAsset(input: { unitId: string; path: string; expectedVersion?: number }): Promise<Outcome<ContentAssetMetadata>>;
}
export interface PublicContentProviderPort {
  listPublicUnits(input: { viewer: PublicViewerContext }): Promise<Outcome<HostedUnitMetadata[]>>;
  getPublicUnit(input: { unitIdOrSlug: string; viewer: PublicViewerContext }): Promise<Outcome<PublicUnitProjection>>;
  getPublicAsset(input: { slug: string; path: string; viewer: PublicViewerContext }): Promise<Outcome<ServedAsset>>;
  getPresentation(input: { unitId: string }): Promise<Outcome<PublicPresentationConfig>>;
}
export interface FileAccessEventAppender {
  append(input: { context: HostSubsystemContext; event: FileAccessEvent }): Promise<Outcome<{ receipt: DurabilityReceipt }>>;
}
```

## 3. State, invariants, validation order, refusals and logging

- Atomic writes (temp+fsync+rename), bounded sizes/counts/listings/temp/quota, path jail (relative only, decode-until-stable, no traversal/control/backslash/depth/segment violations), content-type allowlist.
- Digest/version/CAS: SHA-256 contentDigest/sizeBytes/version; stale expectedVersion `content-store-version-conflict` no mutation; unknown/withdrawn `content-store-unknown`/`content-store-withdrawn`.
- Provider: PUBLISHED+visibility gating; authenticated viewer may see authenticated; non-public states/visibility never returned; asset identity by unit id/current slug; slug changes keep assets servable.
- FileAccessEvent/reconstruction host-owned append (branded context); reconstruction/quarantine deterministic no-follow/symlink guards; no raw host paths/secrets in public errors/logs.
- SSRF/XSS scanning + `nosniff`/cache policy preserved.
- Log: `{level:'error'|'warn', subsystem:'astral.content', event:'content.refused', operation, refusal, correlationId/requestId, subject:<unitId|assetId|path-hash>, field, detail:{redacted:true}}`.

## 4. Test seams and fixtures

- Deterministic injected clock (`now`) for expiry/reauth/rotation; no ambient wall-clock assertions.
- Injected fault/refusal seams for foundation ports (auth/connector/vault/filesystem/ACME/tunnel) so every refusal path is reachable without network or real keys.
- Fixed IDs/bytes/digests; no private keys/real credentials in fixtures; secret sentinels for redaction checks.
- Every malformed/invalid case asserts typed refusal/reason, structured redacted log, no state mutation, no uncaught throw/unhandled rejection.
- Battery IDs: `A17-UT-nn` (`unit-tests.md`); attack vectors `A17-AV-nn` (`attack-surface.md`).

## 5. Exit criteria when the foundation contract lands

- Implement the production adapter behind these signatures with `A17-UT-*`, `A17-AV-*`, and the validation trio (`npm test`, `npm run typecheck`, `npm run build`).
- Verify reference-adapter behavior does not regress and no foundation/sibling source is modified from this repo.
