# L3 unit tests — Hosted unit visibility on metadata/public provider

- **Status:** PLAN ONLY — contract pinned in Provident-Node commit `00be67b`; production implementation pending — green adoption awaits foundation implementation (FR-ASTRAL-12 / GAP-12).
- **Companion:** [`design.md`](./design.md), [`attack-surface.md`](./attack-surface.md).
- **Harness/fixtures:** deterministic injected clock; fake foundation ports returning success/typed refusals/throws; fixed IDs/digests/bytes; secret sentinels (`secret-token-sentinel`, `PRIVATE KEY` sentinel); no network/real filesystem/real keys.

## Case table

| ID | Class | Method / fixture | Expected outcome / refusal | Structured log assertion |
| --- | --- | --- | --- | --- |
| A12-UT-01 | happy | public+guest; authenticated+authenticated viewer | visible; metadata carries visibility/default public | No refusal/error log (happy path). |
| A12-UT-02 | malformed | invalid/missing-type visibility on push/update/metadata | `value-not-admitted`; prior state retained | level=error/warn; subsystem=astral.*; event=refusal; canonical refusal; correlationId/requestId; subject; field; redacted detail; no secret sentinel. |
| A12-UT-03 | attack | guest requests authenticated unit/listing/nav/sitemap | non-enumerating 404; absent from listings; no title leak | level=error/warn; subsystem=astral.*; event=refusal; canonical refusal; correlationId/requestId; subject; field; redacted detail; no secret sentinel. |
| A12-UT-04 | attack | failed connector/cookie spoof as authenticated viewer | fail closed to guest view | level=error/warn; subsystem=astral.*; event=refusal; canonical refusal; correlationId/requestId; subject; field; redacted detail; no secret sentinel. |

## Integration-test review

- **Existing coverage:** standalone reference tests cover the current seam and
  phase-1 behavior (`tests/unit-e-*` through `unit-k-integration.test.ts`, and
  `tests/unit-l-seo.test.ts` as appropriate); retained as regression controls.
- **Missing until foundation lands:** live foundation-port integration cases for
  FR-ASTRAL-12 using the planned signatures; production adoption cases with real
  host-runtime/security-auth/content-store/bundle/bridge/admin implementations;
  cross-component parity with MCP/UI/operator surfaces; error-log sink
  assertions for malformed adapter/port responses.
- **Classification:** existing seam coverage = covered; production adoption
  cases = missing/blocked on foundation; attack vectors map to
  `A12-UT-*` cases in `attack-surface.md`.
