# L3 design — OAuth/OIDC connector validation and authenticated-viewer claims

- **Status:** PLAN ONLY — **green implementation awaits foundation work** (FR-ASTRAL-14 / GAP-14).
- **Date:** 2026-12-23
- **Companion:** [`unit-tests.md`](./unit-tests.md), [`attack-surface.md`](./attack-surface.md), `docs/foundation-requests/` FR-ASTRAL-14, `docs/defects.md` GAP-14, `docs/specs/astral-revision-unit-contracts.md`.
- **Current Astral seam / integration points:** `src/reference/viewer-auth.ts` (`OAuthOidcConnector`, fail-closed `authenticateNonGuest`), `src/reference/guest.ts` (guest authority), `src/server/public-server.ts`, `src/reference/operator-panes.ts`.
- **Dependencies / consumers:** Provident-Node `security-auth`/`host-runtime` FR-ASTRAL-14. Consumers: public viewer gate, operator/privileged gate, guest/cookie/session lifecycle.

## 1. Scope and boundary

This L3 pass plans Astral-side function signatures, validation/refusal/log
contracts, and test seams for adopting the foundation contract requested by
**FR-ASTRAL-14 (GAP-14)**. No production code changes in this pass; the
standalone reference adapter/seam remains current until the owning foundation
lands. Astral does not edit sibling source.

## 2. Planned TypeScript-style signatures

```ts
export interface AuthenticatedViewerClaims {
  principalRef: string; issuer: string; audience: string; subject: string;
  scopes: readonly string[]; roles: readonly string[];
  issuedAt?: number; expiresAt: number; nonce?: string;
}
export interface OAuthOidcConnector {
  name: string;
  buildAuthorizationUrl?(input: { state: string; nonce: string; redirectUri: string }): string;
  exchangeCode?(input: { code: string; state: string; nonce?: string; redirectUri: string; now?: number }): Promise<Outcome<AuthenticatedViewerClaims>>;
  validateToken?(input: { token: string; now?: number }): Outcome<AuthenticatedViewerClaims>;
}
export interface ViewerAuthPort {
  authenticate(input: { token?: string; host: string; origin?: string; now?: number }): Outcome<PublicViewerContext>;
}
export function mapClaimsToViewer(claims: AuthenticatedViewerClaims): Outcome<PublicViewerContext>;
```

## 3. State, invariants, validation order, refusals and logging

- Missing connector/invalid/expired/wrong issuer/audience/missing claim/connector error refuses `auth-required`; guest read-only remains separate.
- Mapping keeps `DoorAuthority`/`CallerClass` closed; authenticated viewer never gains operator powers without operator role/scope + operator gate.
- Validation order: presence -> connector -> signature/issuer/audience/state/nonce/expiry/clock skew -> claim shape -> viewer mapping.
- Cookies/sessions host/origin bound; CSRF/re-auth for operator; tokens/claims/raw headers never logged/returned.
- Log: `{level:'error'|'warn', subsystem:'astral.oidc', event:'viewer.auth.refused', operation, refusal:'auth-required'|'admin-required', correlationId/requestId, subject:'viewer', field, detail:{redacted:true}}`.

## 4. Test seams and fixtures

- Deterministic injected clock (`now`) for expiry/reauth/rotation; no ambient wall-clock assertions.
- Injected fault/refusal seams for foundation ports (auth/connector/vault/filesystem/ACME/tunnel) so every refusal path is reachable without network or real keys.
- Fixed IDs/bytes/digests; no private keys/real credentials in fixtures; secret sentinels for redaction checks.
- Every malformed/invalid case asserts typed refusal/reason, structured redacted log, no state mutation, no uncaught throw/unhandled rejection.
- Battery IDs: `A14-UT-nn` (`unit-tests.md`); attack vectors `A14-AV-nn` (`attack-surface.md`).

## 5. Exit criteria when the foundation contract lands

- Implement the production adapter behind these signatures with `A14-UT-*`, `A14-AV-*`, and the validation trio (`npm test`, `npm run typecheck`, `npm run build`).
- Verify reference-adapter behavior does not regress and no foundation/sibling source is modified from this repo.
