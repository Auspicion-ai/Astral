# L3 unit tests — Firmament NAT/mTLS enrollment, encrypted-session lifecycle, later offline cache

- **Status:** PLAN ONLY — deferred by accepted ruling D-AST-07/D-AST-08; phase-1 seams pinned, later-phase contract open (FR-ASTRAL-20 / GAP-20).
- **Companion:** [`design.md`](./design.md), [`attack-surface.md`](./attack-surface.md).
- **Harness/fixtures:** deterministic injected clock; fake foundation ports returning success/typed refusals/throws; fixed IDs/digests/bytes; secret sentinels (`secret-token-sentinel`, `PRIVATE KEY` sentinel); no network/real filesystem/real keys.

## Case table

| ID | Class | Method / fixture | Expected outcome / refusal | Structured log assertion |
| --- | --- | --- | --- | --- |
| A20-UT-01 | happy | phase-1 bridge status encryptedSession:false, no key/cache fields; deferred operator panels show unsupported/disabled | seams validated; no cache/session implementation | No refusal/error log (happy path). |
| A20-UT-02 | malformed | phase-1 cache/session requests; malformed bridgeId/target | `bridge-cache-unsupported`/`bridge-id-unknown`/`bridge-target-invalid`; no mutation | level=error/warn; subsystem=astral.*; event=refusal; canonical refusal; correlationId/requestId; subject; field; redacted detail; no secret sentinel. |
| A20-UT-03 | attack | key/cert/secret fields injected into status/config or session/cache; app/public/MCP enrollment/config attempt | secret/admin refusals; sentinel absent; GUI/operator-only | level=error/warn; subsystem=astral.*; event=refusal; canonical refusal; correlationId/requestId; subject; field; redacted detail; no secret sentinel. |
| A20-UT-04 | malformed | later-phase fixture when contract lands: enrollment/rotation/revocation failure; encrypted-session deferred lifecycle; log probe | canonical refusal/state; no partial state/secret leak | level=error/warn; subsystem=astral.*; event=refusal; canonical refusal; correlationId/requestId; subject; field; redacted detail; no secret sentinel. |

## Integration-test review

- **Existing coverage:** standalone reference tests cover the current seam and
  phase-1 behavior (`tests/unit-e-*` through `unit-k-integration.test.ts`, and
  `tests/unit-l-seo.test.ts` as appropriate); retained as regression controls.
- **Missing until foundation lands:** live foundation-port integration cases for
  FR-ASTRAL-20 using the planned signatures; production adoption cases with real
  host-runtime/security-auth/content-store/bundle/bridge/admin implementations;
  cross-component parity with MCP/UI/operator surfaces; error-log sink
  assertions for malformed adapter/port responses.
- **Classification:** existing seam coverage = covered; production adoption
  cases = missing/blocked on foundation; attack vectors map to
  `A20-UT-*` cases in `attack-surface.md`.
