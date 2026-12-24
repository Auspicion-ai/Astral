# FR-ASTRAL-14 — Required OAuth/OIDC connector validation and authenticated-viewer claim port

- **Filed:** 2026-12-23
- **Owner requested:** Provident-Node `security-auth` / `host-runtime` (foundation)
- **Gap:** GAP-14 (`docs/defects.md`; `docs/HANDOFF.md` Round 2)
- **Priority / status:** P1 — required for non-guest viewer access per D-AST-02 — **CONTRACT PINNED — PRODUCTION IMPLEMENTATION PENDING** (Provident-Node design corpus, commit `00be67b`; see [PROVIDENT-NODE-DISPOSITION.md](PROVIDENT-NODE-DISPOSITION.md); not yet implemented in production)
- **Related:** D-AST-02; `docs/specs/astral.md` §4.1.1–§4.1.2/§6.13–§6.15; `docs/defects.md` GAP-14

## 1. Use case

D-AST-02 requires authenticated non-guest viewers to validate through required OAuth/OIDC connectors, and privileged users to reach operator panes. The handoff contains prose but no concrete connector interface, claim shape, validation order, or refusal contract. Astral provides a fail-closed `OAuthOidcConnector` seam (`src/reference/viewer-auth.ts`) with no connector → `auth-required` and a guest read-only authority model (`src/reference/guest.ts`), but production identity integration has no foundation contract.

## 2. Requested contract

- Define the injected OAuth/OIDC connector port: `{name, validate(token/claims/request) -> {principalRef, scopes, roles} | null}` (or equivalent), with issuer/audience/expiry/nonce/state validation responsibilities and clock-skew bounds.
- Define the authenticated-viewer claim shape and mapping to host roles (`guest` / authenticated non-guest / privileged operator), explicitly keeping `DoorAuthority`/`CallerClass` closed (no new arbitrary arms).
- Pin session/cookie/CSRF/re-auth integration for authenticated viewers and operator panes; a valid viewer must never gain operator powers without role/scope + operator gate.
- Pin fail-closed behavior: missing connector, invalid/unverifiable token, expired token, missing required claim, or connector error → typed `auth-required` (or canonical refusal) with no fallback to guest/operator privilege.
- Pin redirect/login/callback/logout routes, cookie attributes/name, origin/host binding, and redaction of tokens/claims in logs/errors/responses.

## 3. Acceptance rows

- With no connector configured, non-guest access is refused `auth-required`; guest read-only public projection still works.
- A valid connector-issued identity yields an authenticated viewer with mapped roles/scopes and cannot access operator panes unless the operator gate passes.
- Invalid/expired/wrong-audience/missing-claim tokens and connector failures refuse fail-closed with structured redacted logs and no mutation.
- Cookie/session/CSRF/redirect flows are origin/host bound and tested for fixation/CSRF/open-redirect/host-header attacks; tokens never leak.

## 4. Security and invariants

Authentication is a security boundary: fail closed, validate issuer/audience/expiry/state/nonce, bind cookies/sessions to host/origin, never log raw tokens/claims, and keep guest/authenticated/operator capabilities separate.

## 5. Consumer workaround / current Astral seam

Astral does not patch the foundation and keeps the standalone reference adapter/seam documented in `docs/defects.md` GAP-14 and `docs/HANDOFF.md` Round 2. This request asks the owning foundation to pin/implement the production contract; Astral will adopt it once published.

## 6. Compatibility and non-goals

- Preserve phase-1 fail-closed behavior and existing reference-adapter shapes where possible; new fields/shapes are additive/versioned or explicitly refusal-pinned.
- Do not implement later-phase deferred items ahead of their contracts (see FR-ASTRAL-20 for GAP-20).
- Do not edit sibling-tool source from Astral; this filing is the handoff artifact for the owning project.

## 7. Provident-Node disposition (2026-12-24)

- **Ruling:** D-43 (accepted 2026-12-23; see `../Provident-Node/strata/L1/reviews/astral-firmament-rulings.md` and `astral-gap-decisions.md`).
- **What updated:** `OAuthOidcConnectorPort`, `AuthenticatedPublicViewerRef`, `PublicViewerSession`, single-use `PublicViewerAuthState`, `provident_public_viewer_session`, `/auth/viewer/*`, fail-closed refusals/redaction; cases `SC-IT-65`, `SEC-IT-55`, `HR-IT-54`, `BSU-IT-64`, `RC-IT-73..75`; guide `docs/guides/public-hosting.md`.
- **Still open:** Provident-Node connector validation/viewer routes/session/auth-state production implementation.
- **Status:** Contract pinned in the Provident-Node design corpus; production implementation pending. No part of this FR was rejected.
