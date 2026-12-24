# L3 unit tests — BridgePort outbound tunnel/static address and admin route/panel authority

- **Status:** PLAN ONLY — contract pinned in Provident-Node commit `00be67b`; production implementation pending — green adoption awaits foundation implementation (FR-ASTRAL-19 / GAP-19).
- **Companion:** [`design.md`](./design.md), [`attack-surface.md`](./attack-surface.md).
- **Harness/fixtures:** deterministic injected clock; fake foundation ports returning success/typed refusals/throws; fixed IDs/digests/bytes; secret sentinels (`secret-token-sentinel`, `PRIVATE KEY` sentinel); no network/real filesystem/real keys.

## Case table

| ID | Class | Method / fixture | Expected outcome / refusal | Structured log assertion |
| --- | --- | --- | --- | --- |
| A19-UT-01 | happy | configured target connect/status/static-address/disconnect; operator route/panel register+resolve+render | wire shapes correct; static only connected; panel renders | No refusal/error log (happy path). |
| A19-UT-02 | malformed | unknown/malformed target/status/config; bad schema; inline secrets; static non-connected; bridge auth/connect failure; cache request | canonical bridge refusals; status failed/disconnected; cache `bridge-cache-unsupported`; prior retained | level=error/warn; subsystem=astral.*; event=refusal; canonical refusal; correlationId/requestId; subject; field; redacted detail; no secret sentinel. |
| A19-UT-03 | attack | operator registry app/public/MCP/non-operator/duplicate/over-limit registrations; operator gate spoof/missing cookie/bad CSRF/stale reauth | canonical admin/auth refusals; no mutation; audit redacted | level=error/warn; subsystem=astral.*; event=refusal; canonical refusal; correlationId/requestId; subject; field; redacted detail; no secret sentinel. |
| A19-UT-04 | logs | bridge/admin status + audit probes for cookie/CSRF/key/secret sentinels; MCP config attempt | sentinel absent; MCP only read-only status | level=error/warn; subsystem=astral.*; event=refusal; canonical refusal; correlationId/requestId; subject; field; redacted detail; no secret sentinel. |

## Integration-test review

- **Existing coverage:** standalone reference tests cover the current seam and
  phase-1 behavior (`tests/unit-e-*` through `unit-k-integration.test.ts`, and
  `tests/unit-l-seo.test.ts` as appropriate); retained as regression controls.
- **Missing until foundation lands:** live foundation-port integration cases for
  FR-ASTRAL-19 using the planned signatures; production adoption cases with real
  host-runtime/security-auth/content-store/bundle/bridge/admin implementations;
  cross-component parity with MCP/UI/operator surfaces; error-log sink
  assertions for malformed adapter/port responses.
- **Classification:** existing seam coverage = covered; production adoption
  cases = missing/blocked on foundation; attack vectors map to
  `A19-UT-*` cases in `attack-surface.md`.
