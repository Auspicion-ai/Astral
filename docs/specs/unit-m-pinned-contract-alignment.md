# Unit M — Pinned-Contract Local Alignment: Green-Scenario Artifact

- **Date:** 2026-12-24
- **Source:** Provident-Node disposition (commit `00be67b`; ProfileLayout sync `c3e40e1`) and `docs/foundation-requests/PROVIDENT-NODE-DISPOSITION.md`.
- **Scope:** Align Astral local reference types/constants/helpers to pinned contracts while keeping fail-closed reference seams; **no production foundation adoption claimed**.
- **Scenarios verified (9 tests, `tests/unit-m-pinned-contract-alignment.test.ts`; red set: 9 failed):**
  - Pinned constants/limits: `PUBLIC_VIEWER_COOKIE_NAME`, `SCOPED_SERVICE_SCOPES` includes `astral:push`, canonical `viewer.*`/`scopedService.*`/`ingest.*` limits.
  - `ScopedCredentialVerifier.verifyTransport` returns `{toolId, scopes}` decision; `sourceTool` mismatch refuses `scope-insufficient` without token leak; missing/expired/unknown scope refusals.
  - `serializePublicViewerSessionCookie` canonical attributes (`provident_public_viewer_session`, `Path=/`, `HttpOnly`, `SameSite=Lax`, `Secure` under TLS, `Max-Age=3600`, no `Domain`).
  - D-44 public host names/defaults (`http://public.localhost:3779`, `127.0.0.1`, `PROVIDENT_PUBLIC_*`, `--public-*`), CLI > env > file > defaults precedence, invalid port / collapsed host/port fail-closed `HostOriginError`.
  - `ContentAssetMetadata`/`HostedUnitMetadata` optional canonical fields present.
- **Validation trio:** `npm test` green (**773 tests**), `npm run typecheck` clean, `npm run build` clean.
