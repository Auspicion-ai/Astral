# L3 design — Hosted unit visibility on metadata/public provider

- **Status:** PLAN ONLY — contract pinned in Provident-Node commit `00be67b`; **production implementation pending** — green adoption awaits foundation implementation (FR-ASTRAL-12 / GAP-12).
- **Date:** 2026-12-23
- **Companion:** [`unit-tests.md`](./unit-tests.md), [`attack-surface.md`](./attack-surface.md), `docs/foundation-requests/PROVIDENT-NODE-DISPOSITION.md`, `docs/foundation-requests/` FR-ASTRAL-12, `docs/defects.md` GAP-12, `docs/specs/astral-revision-unit-contracts.md`.
- **Current Astral seam / integration points:** `src/domain/types.ts` (`UnitVisibility`), `src/domain/store.ts` (push/update/serve), `src/reference/content.ts` (`HostedUnitMetadata`, provider), `src/server/public-server.ts` (`canSeeUnit`/listings/sitemap).
- **Dependencies / consumers:** Provident-Node `shared-contracts`/`content-store` FR-ASTRAL-12. Consumers: content-store metadata, public provider, management update, public renderer/routes/sitemap.

## 1. Scope and boundary

This L3 pass plans Astral-side function signatures, validation/refusal/log
contracts, and test seams for adopting the foundation contract requested by
**FR-ASTRAL-12 (GAP-12)**. No production code changes in this pass; the
standalone reference adapter/seam remains current until the owning foundation
lands. Astral does not edit sibling source.

## 2. Planned TypeScript-style signatures

```ts
export type UnitVisibility = 'public' | 'authenticated';
export interface HostedUnitMetadata {
  schemaVersion: 1; unitId: string; slug: string; title: string;
  state: 'DRAFT' | 'PUBLISHED' | 'UNPUBLISHED' | 'DELETED';
  revision: number; contentHash: string; sourceTool: string; updatedAt: string; version: number;
  visibility?: UnitVisibility; // default 'public'
}
export function normalizeUnitVisibility(input: unknown): Outcome<UnitVisibility>;
export function canViewerSeeUnit(
  unit: Pick<HostedUnitMetadata, 'state' | 'visibility'>,
  viewer: PublicViewerContext | null | undefined,
): boolean;
export function filterVisibleUnits(
  units: readonly HostedUnitMetadata[],
  viewer: PublicViewerContext | null | undefined,
): Outcome<HostedUnitMetadata[]>;
```

## 3. State, invariants, validation order, refusals and logging

- `visibility` defaults `public`; only `public|authenticated` admitted; malformed refuses `value-not-admitted` with no mutation.
- Guest/null viewer sees PUBLISHED public only; authenticated viewer sees PUBLISHED public+authenticated; DRAFT/UNPUBLISHED/DELETED never visible.
- Hidden/authenticated units return non-enumerating 404 and are excluded from lists/nav/sitemap; no title/existence leak.
- Validation order: shape/type -> visibility -> state -> viewer gate.
- Log: `{level:'error', subsystem:'astral.visibility', event:'unit.refused', operation, refusal, correlationId/requestId, subject:<unitId|slug>, field:'visibility'|'viewer', detail:{redacted:true}}`; no hidden title/content.

## 4. Test seams and fixtures

- Deterministic injected clock (`now`) for expiry/reauth/rotation; no ambient wall-clock assertions.
- Injected fault/refusal seams for foundation ports (auth/connector/vault/filesystem/ACME/tunnel) so every refusal path is reachable without network or real keys.
- Fixed IDs/bytes/digests; no private keys/real credentials in fixtures; secret sentinels for redaction checks.
- Every malformed/invalid case asserts typed refusal/reason, structured redacted log, no state mutation, no uncaught throw/unhandled rejection.
- Battery IDs: `A12-UT-nn` (`unit-tests.md`); attack vectors `A12-AV-nn` (`attack-surface.md`).

## 5. Exit criteria when the foundation contract lands

- Implement the production adapter behind these signatures with `A12-UT-*`, `A12-AV-*`, and the validation trio (`npm test`, `npm run typecheck`, `npm run build`).
- Verify reference-adapter behavior does not regress and no foundation/sibling source is modified from this repo.
