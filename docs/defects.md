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

| GAP | Symptom | Reproduction | Root cause | Proposed fix shape |
| --- | --- | --- | --- | --- |
| **GAP-8 — §5.8: custom-domain grammar unpinned** | The spec says custom domains "map via DNS (A/CNAME)" but never defines what a valid domain is (single-label? trailing dot? IDN/punycode? ports? `_`-labels? control chars?). The implementation enforces an ad hoc grammar (H2 fix) with no spec authority. | Read `docs/specs/astral-mvp-design.md` §5.8. | Domain grammar not pinned in the spec. | Pin a domain grammar in §5.8 (or reference a standard) so `setCustomDomain` validation is spec-driven. Current implementation (H2 fix) enforces dot-separated ASCII hostname labels (rejects control chars, whitespace, `/`, `:`, `..`, single-label, `_`-labels, IDN). |
| **GAP-9 — §7.14: undeterminable `certExpiresAt` behavior unpinned** | The spec lists "no cert issued, cert expired, domain not configured" as the unavailable conditions but is silent on a present-but-unparseable/malformed expiry. The implementation (H1 fix) treats an unparseable expiry as unavailable. | `configureTls('lets-encrypt', 'not-a-date')` → `getPublicStatus()` reports unavailable. | Spec does not pin that an undeterminable expiry ⇒ unavailable. | Pin in §7.14 that a present-but-undeterminable `certExpiresAt` ⇒ the TLS status is unavailable (read-only). Current implementation (H1 fix) reports `available: false` with reason `"invalid cert expiry"`. |
| **GAP-10 — §5.6/§7.6: double-encoded asset path stored but unservable** | `astral_upload_asset` with `asset_path: '%252e%252e/secret'` decodes once to `%2e%2e/secret` (not `..`), so it passes `assertSafeAssetPath` and is stored. When served, `serveAsset` decodes again to `../secret` and rejects it. Not a security hole (serving blocks it), but an upload succeeds for a path that can never be served. | Upload `asset_path: '%252e%252e/secret'` → stored; `GET /<slug>/%252e%252e/secret` → 404/400. | Asset path is decoded once at upload and again at serve; a double-encoded traversal survives upload but is rejected on serve. | Normalize the asset path to a single canonical form (decode exactly once, consistently) at both upload and serve, or reject double-encoded paths at upload. |

## RESOLVED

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
