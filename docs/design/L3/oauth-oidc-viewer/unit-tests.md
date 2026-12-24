# L3 unit tests — OAuth/OIDC connector validation and authenticated-viewer claims

- **Status:** PLAN ONLY — contract pinned in Provident-Node commit `00be67b`; production implementation pending — green adoption awaits foundation implementation (FR-ASTRAL-14 / GAP-14).
- **Companion:** [`design.md`](./design.md), [`attack-surface.md`](./attack-surface.md).
- **Harness/fixtures:** deterministic injected clock; fake foundation ports returning success/typed refusals/throws; fixed IDs/digests/bytes; secret sentinels (`secret-token-sentinel`, `PRIVATE KEY` sentinel); no network/real filesystem/real keys.

## Case table

| ID | Class | Method / fixture | Expected outcome / refusal | Structured log assertion |
| --- | --- | --- | --- | --- |
| A14-UT-01 | happy | valid connector claims map to viewer; guest read-only unchanged | authenticated viewer sees allowed units; guest only public | No refusal/error log (happy path). |
| A14-UT-02 | malformed | missing connector/empty token/malformed claims/wrong issuer/audience/expired/nonce/state | `auth-required`; fail closed; no mutation | level=error/warn; subsystem=astral.*; event=refusal; canonical refusal; correlationId/requestId; subject; field; redacted detail; no secret sentinel. |
| A14-UT-03 | attack | viewer claims operator role without operator gate; connector throws/timeouts | operator refused `admin-required`/origin; fail closed; no uncaught throw | level=error/warn; subsystem=astral.*; event=refusal; canonical refusal; correlationId/requestId; subject; field; redacted detail; no secret sentinel. |
| A14-UT-04 | attack | token/cookie/claim sentinel in logs/errors/responses; open redirect/host bypass | sentinel absent; host/origin-bound redirects/cookies | level=error/warn; subsystem=astral.*; event=refusal; canonical refusal; correlationId/requestId; subject; field; redacted detail; no secret sentinel. |

## Integration-test review

- **Existing coverage:** standalone reference tests cover the current seam and
  phase-1 behavior (`tests/unit-e-*` through `unit-k-integration.test.ts`, and
  `tests/unit-l-seo.test.ts` as appropriate); retained as regression controls.
- **Missing until foundation lands:** live foundation-port integration cases for
  FR-ASTRAL-14 using the planned signatures; production adoption cases with real
  host-runtime/security-auth/content-store/bundle/bridge/admin implementations;
  cross-component parity with MCP/UI/operator surfaces; error-log sink
  assertions for malformed adapter/port responses.
- **Classification:** existing seam coverage = covered; production adoption
  cases = missing/blocked on foundation; attack vectors map to
  `A14-UT-*` cases in `attack-surface.md`.
