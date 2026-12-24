# FR-ASTRAL-17 — Binary `content/` content-store, atomic writes, FileAccessEvent, reconstruction, public asset serving

- **Filed:** 2026-12-23
- **Owner requested:** Provident-Node `content-store` / `host-runtime` (foundation)
- **Gap:** GAP-17 (`docs/defects.md`; `docs/HANDOFF.md` Round 2)
- **Priority / status:** P1 — required for host-managed binary storage and public asset serving per D-AST-01/D-37 — **OPEN FEATURE REQUEST** (filed; not implemented in the foundation)
- **Related:** D-AST-01; D-37 (`astral-firmament-extensions.md`); `docs/defects.md` GAP-17; `docs/specs/astral.md` §4.1/§5.3/§6.14; `docs/specs/astral-mvp-design.md` §5.6/§7.6

## 1. Use case

D-37 requires `content-store` subdivision #19: binary-capable `content/` ProfileLayout root, `ContentAssetStorePort`/public asset serving, atomic writes, path jail, digest/version metadata, FileAccessEvent tracking, reconstruction/quarantine, and public serving with visibility/state gating. The handoff has only shared-contracts records/port types, no content-store L2/L3/implementation. Astral provides an in-memory `AssetStore` + `ContentAssetReferenceStore` (`src/domain/assets.ts`, `src/reference/content.ts`) with bounds/path jail/digest/CAS/visibility and public provider port tests, but no real filesystem/ProfileLayout/FileAccessEvent implementation.

## 2. Requested contract

- Author/implement `content-store` #19: binary-capable `content/` root with atomic write (temp+fsync+rename), bounded per-asset/per-unit/total sizes and listing bounds, path jail (relative only, decode-until-stable, no traversal/control/backslash/depth/segment violations), content-type allowlist/size.
- Pin metadata (`ContentAssetMetadata`, `HostedUnitMetadata` with visibility per FR-ASTRAL-12), SHA-256 content digests, version/CAS conflict, withdrawn/unknown states, and canonical refusals (`content-store-*`/`path-refused`/`content-store-version-conflict` etc.).
- Implement FileAccessEvent append for host/content accesses and reconstruction/quarantine/repair semantics with no-follow/symlink/parent-swap protections; no secret/raw-path leakage in logs.
- Implement host-runtime public asset serving and `PublicContentProviderPort` lookup/gating (PUBLISHED + visibility + asset identity by unit id/current slug; slug changes keep assets servable).
- Preserve XSS/SSRF scanning on served HTML/assets and public headers (`nosniff`, allowlisted content type, bounded cache policy); public host isolation remains.

## 3. Acceptance rows

- Binary assets round-trip with exact bytes/digest/size/content-type; bounds/type/path/CAS/withdrawn/unknown refusals are canonical with no partial writes.
- Atomic writes survive crash/torn-write simulation; no temp siblings survive; reconstruction/quarantine restores or refuses deterministically; FileAccessEvent records required accesses.
- Public provider serves only PUBLISHED + allowed visibility units/assets; slug changes keep assets servable; DRAFT/UNPUBLISHED/DELETED/hidden units return non-enumerating 404.
- SSRF/XSS scans and public headers remain enforced; tests cover path traversal/double-encoding/backslash/NUL/depth/segment and host-public separation.

## 4. Security and invariants

Filesystem paths are untrusted input: strict path jail/no-follow/atomic writes, bounded quotas, no raw host paths in public errors/logs. Public serving must fail closed on visibility/state and preserve XSS/SSRF boundaries.

## 5. Consumer workaround / current Astral seam

Astral does not patch the foundation and keeps the standalone reference adapter/seam documented in `docs/defects.md` GAP-17 and `docs/HANDOFF.md` Round 2. This request asks the owning foundation to pin/implement the production contract; Astral will adopt it once published.

## 6. Compatibility and non-goals

- Preserve phase-1 fail-closed behavior and existing reference-adapter shapes where possible; new fields/shapes are additive/versioned or explicitly refusal-pinned.
- Do not implement later-phase deferred items ahead of their contracts (see FR-ASTRAL-20 for GAP-20).
- Do not edit sibling-tool source from Astral; this filing is the handoff artifact for the owning project.
