# L3 unit tests — Public listener/env/CLI and host configuration naming

- **Status:** PLAN ONLY — contract pinned in Provident-Node commit `00be67b`; production implementation pending — green adoption awaits foundation implementation (FR-ASTRAL-15 / GAP-15).
- **Companion:** [`design.md`](./design.md), [`attack-surface.md`](./attack-surface.md).
- **Harness/fixtures:** deterministic injected clock; fake foundation ports returning success/typed refusals/throws; fixed IDs/digests/bytes; secret sentinels (`secret-token-sentinel`, `PRIVATE KEY` sentinel); no network/real filesystem/real keys.

## Case table

| ID | Class | Method / fixture | Expected outcome / refusal | Structured log assertion |
| --- | --- | --- | --- | --- |
| A15-UT-01 | happy | distinct env+CLI config; foundation local defaults | resolved config; surfaces bind correctly | No refusal/error log (happy path). |
| A15-UT-02 | malformed | missing/equal shared host/port, empty/invalid hostname/port, conflicting precedence | `host-origin-refused`/`config-invalid`; no partial startup | level=error/warn; subsystem=astral.*; event=refusal; canonical refusal; correlationId/requestId; subject; field; redacted detail; no secret sentinel. |
| A15-UT-03 | attack | Host/Origin spoof on public/app/operator requests | 403; public never serves /_astral, /mcp, /_operator | level=error/warn; subsystem=astral.*; event=refusal; canonical refusal; correlationId/requestId; subject; field; redacted detail; no secret sentinel. |
| A15-UT-04 | logs | misconfiguration refusal with secret sentinel in env/file | structured redacted log; sentinel absent | level=error/warn; subsystem=astral.*; event=refusal; canonical refusal; correlationId/requestId; subject; field; redacted detail; no secret sentinel. |

## Integration-test review

- **Existing coverage:** standalone reference tests cover the current seam and
  phase-1 behavior (`tests/unit-e-*` through `unit-k-integration.test.ts`, and
  `tests/unit-l-seo.test.ts` as appropriate); retained as regression controls.
- **Missing until foundation lands:** live foundation-port integration cases for
  FR-ASTRAL-15 using the planned signatures; production adoption cases with real
  host-runtime/security-auth/content-store/bundle/bridge/admin implementations;
  cross-component parity with MCP/UI/operator surfaces; error-log sink
  assertions for malformed adapter/port responses.
- **Classification:** existing seam coverage = covered; production adoption
  cases = missing/blocked on foundation; attack vectors map to
  `A15-UT-*` cases in `attack-surface.md`.
