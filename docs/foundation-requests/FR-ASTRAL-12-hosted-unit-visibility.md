# FR-ASTRAL-12 — Unit-level `visibility` on `HostedUnitMetadata` / `PublicContentProviderPort`

- **Filed:** 2026-12-23
- **Owner requested:** Provident-Node `shared-contracts` / `content-store` (foundation)
- **Gap:** GAP-12 (`docs/defects.md`; `docs/HANDOFF.md` Round 2)
- **Priority / status:** P1 — required for guest vs authenticated viewer public serving per D-AST-02 — **CONTRACT PINNED — PRODUCTION IMPLEMENTATION PENDING** (Provident-Node design corpus, commit `00be67b`; see [PROVIDENT-NODE-DISPOSITION.md](PROVIDENT-NODE-DISPOSITION.md); not yet implemented in production)
- **Related:** D-AST-02; `docs/specs/astral.md` §4.1.1/§6.13; `docs/specs/astral-mvp-design.md` §5.10–§5.11; `docs/defects.md` GAP-12

## 1. Use case

D-AST-02 requires guests to see only the public projection and authenticated viewers to be able to view non-guest content. Canonical `ContentAssetMetadata` carries optional `visibility`, but canonical `HostedUnitMetadata` has no per-unit `visibility` field. Astral carries an optional local `visibility: 'public' | 'authenticated'` (`src/domain/types.ts`, `src/reference/content.ts`) and tests the guest/authenticated gating (`tests/unit-g-visibility.test.ts`), but the foundation contract cannot express the distinction.

## 2. Requested contract

- Add optional `visibility: 'public' | 'authenticated'` to canonical `HostedUnitMetadata` (default `'public'` when omitted) and expose it through `PublicContentProviderPort` metadata/graph/presentation responses.
- Apply the same default/validation at admission: invalid values are refused with the canonical malformed/value refusal; absent means public for backward compatibility.
- Specify viewer gating: guest sees only PUBLISHED `public` units; authenticated viewer may see PUBLISHED `authenticated` units subject to validated claims; DRAFT/UNPUBLISHED/DELETED and non-public records are never returned.
- Pin non-enumerating behavior for hidden/authenticated units on the public surface (404 `page-not-found`, never existence disclosure).

## 3. Acceptance rows

- Canonical contracts/JSON + generated views include the optional field and default; existing records remain valid.
- Guest request to an `authenticated` unit returns the same non-enumerating 404 as a missing slug; authenticated viewer sees the unit; DRAFT/UNPUBLISHED/DELETED never served.
- Provider-port metadata/graph/presentation/asset list all carry/enforce the same visibility; malformed visibility is refused without mutation.

## 4. Security and invariants

Visibility must fail closed (unknown viewer = guest). Hidden units must not leak through title/list/slug enumeration, error differentiation, or asset/public-provider metadata.

## 5. Consumer workaround / current Astral seam

Astral does not patch the foundation and keeps the standalone reference adapter/seam documented in `docs/defects.md` GAP-12 and `docs/HANDOFF.md` Round 2. This request asks the owning foundation to pin/implement the production contract; Astral will adopt it once published.

## 6. Compatibility and non-goals

- Preserve phase-1 fail-closed behavior and existing reference-adapter shapes where possible; new fields/shapes are additive/versioned or explicitly refusal-pinned.
- Do not implement later-phase deferred items ahead of their contracts (see FR-ASTRAL-20 for GAP-20).
- Do not edit sibling-tool source from Astral; this filing is the handoff artifact for the owning project.

## 7. Provident-Node disposition (2026-12-24)

- **Ruling:** D-AST-02/D-36/D-37/FR-12 (accepted 2026-12-23; see `../Provident-Node/strata/L1/reviews/astral-firmament-rulings.md` and `astral-gap-decisions.md`).
- **What updated:** `HostedUnitMetadata.visibility` `'public'|'authenticated'` default `'public'`; fail-closed viewer gating/non-enumerating hidden results; shared-contracts/content-store/host-runtime/module-system contracts and cases (`SC-IT-57`, `CST-IT-*`, `MS-IT-58`, `HR-IT-49/56`).
- **Still open:** Provident-Node content-store/host/module-system production implementation.
- **Status:** Contract pinned in the Provident-Node design corpus; production implementation pending. No part of this FR was rejected.
