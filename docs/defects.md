# Astral — Active Defect / Requirement-Gap List

Maintained by the document-archival loop (AGENTS.md item 4). This is the
implementation-test catalogue: defects and requirement gaps discovered while
building Astral or consuming a suite tool's source. Open gaps on top; RESOLVED
rows (with their dispositions) below. THIS PROJECT DOES NOT FIX ANOTHER TOOL'S
SOURCE — every row that names a sibling tool is a handoff candidate to the
owning project (see `docs/HANDOFF.md`).

Naming: `GAP-<n>` — a requirement gap, documentation gap, or missing
convenience. Observed symptom → reproduction → suspected root cause → proposed
fix shape (owned by the tool's own repo).

## OPEN

_(none — all recorded GAPs are resolved.)_

## RESOLVED

| GAP | Disposition |
| --- | --- |
| **GAP-10 — §5.6/§7.6: double-encoded asset path stored but unservable** | **RESOLVED (2026-09-01).** `src/domain/assets.ts` `normalizeAssetPath` now decodes repeatedly until stable (canonical form, capped at 20 passes), so a double-encoded traversal (`%252e%252e/...`) is rejected at upload and every stored path is servable. Regression-tested in `tests/unit-b-assets.test.ts` (GAP-10 block, 4 tests). |
| **GAP-8 — §5.8: custom-domain grammar unpinned** | **RESOLVED (2026-09-01).** Added `astral-mvp-design.md` §5.8 "Domain grammar (GAP-8 resolved)": a custom domain is a non-empty string of dot-separated ASCII hostname labels (alphanumeric with internal hyphens only); rejects control chars, whitespace, `/`, `:`, `..`/leading/trailing dot, single-label, `_`-labels, and IDN. Matches the implementation (H2 fix in `public.ts`). |
| **GAP-9 — §7.14: undeterminable `certExpiresAt` behavior unpinned** | **RESOLVED (2026-09-01).** Added `astral-mvp-design.md` §7.14 "(GAP-9 resolved)": a present-but-undeterminable `certExpiresAt` ⇒ the TLS status is unavailable (read-only); `getPublicStatus` reports `available: false` with reason `"invalid cert expiry"`, and `configureTls` rejects a non-string `certExpiresAt` with `InvalidTlsConfigError`. Matches the implementation (H1 fix in `public.ts`). |

| GAP | Disposition |
| --- | --- |
| **GAP-7 — §5.2: "canonical serialized graph" undefined** | **RESOLVED (2026-09-01).** Added `astral-mvp-design.md` §5.2 "Canonical serialization (GAP-7 resolved)": the content hash is SHA-256 of the graph serialized as **key-sorted (lexicographic, recursive) compact JSON**, making contentHash tool-independent so the `(unitId, contentHash)` idempotency discriminator works across tools. Matches the implementation (H5 fix in `editor.ts`). |
| **GAP-6 — §5.4.1 vs §7.4: serve-raw-JSON vs serve-sanitized contradiction** | **RESOLVED (2026-09-01, doc-review pass).** `astral-mvp-design.md` §5.4.1 now states that the served unit is **sanitized (XSS, §7.4) and scanned for internal/private references (SSRF, §7.5) before serving**; a unit whose content references an internal address is rejected with 400. Assets are served with `X-Content-Type-Options: nosniff` and a content-type allowlist. This pins the serving path as the sanitization point, matching the implementation (H1 fix). |
| **GAP-5 — §5.2/§5.3: management/push HTTP route spellings not pinned** | **RESOLVED (2026-09-01).** Added `astral-mvp-design.md` §5.4.1 "HTTP surface" pinning the exact `/_astral/*` route spellings, methods, auth (Bearer + body `authToken`), request/response shapes, and error mapping (401/400/404/409/413). Marked authoritative against `src/server/index.ts`. |
| **GAP-1 — §5.2 vs decision GRAPH-PUSH-FORMAT: idempotency-key contradiction** | **RESOLVED (2026-09-01, user decision).** The idempotency discriminator is `(unitId, contentHash)` — a same-contentHash push is a no-op (content unchanged) but the stored `revision` advances if the pushed revision is higher; the full strict-retry key is `(unitId, revision, contentHash)`. §5.2 prose rewritten to remove the contradiction. Pinned by the existing "advances the stored revision on the idempotent no-op path" test (unit-a-push). |
| **GAP-2 — §5.2: pusher-supplied slug/title ignored on update** | **RESOLVED** in Unit A: a pusher-supplied slug/title now takes effect on update (subject to slug-uniqueness §5.3). Spec updated (`astral-mvp-design.md` §5.2); tests added (`unit-a-push.test.ts`). |
| **GAP-3 — §5.4 vs §5.6: slug containing `/` ambiguous with asset-path route** | **RESOLVED** in Unit A: slugs containing `/` are rejected (`/` reserved as the slug/asset separator for §5.6). Spec updated (`astral-mvp-design.md` §5.4 "Slug grammar"); tests added (`unit-a-push.test.ts`). |
| **GAP-4 — §5.3: `list()` tie-breaking for equal revisions unspecified** | **RESOLVED** in Unit A: `list()` orders by monotonic `revision` ascending, tie-broken by unit id ascending. Spec updated (`astral-mvp-design.md` §5.3); test added (`unit-a-management.test.ts`). |

## SUPERSEDED / ARCHIVED

_(none.)_
