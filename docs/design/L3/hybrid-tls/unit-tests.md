# L3 unit tests — Native TLS/ACME/SNI/cert-vault and trusted-proxy adoption

- **Status:** PLAN ONLY — contract pinned in Provident-Node commit `00be67b`; production implementation pending — green adoption awaits foundation implementation (FR-ASTRAL-16 / GAP-16).
- **Companion:** [`design.md`](./design.md), [`attack-surface.md`](./attack-surface.md).
- **Harness/fixtures:** deterministic injected clock; fake foundation ports returning success/typed refusals/throws; fixed IDs/digests/bytes; secret sentinels (`secret-token-sentinel`, `PRIVATE KEY` sentinel); no network/real filesystem/real keys.

## Case table

| ID | Class | Method / fixture | Expected outcome / refusal | Structured log assertion |
| --- | --- | --- | --- | --- |
| A16-UT-01 | happy | native bound listener + valid domain/self-signed/vault ref; trusted-proxy valid policy | active status/domain/expiry; request accepted | No refusal/error log (happy path). |
| A16-UT-02 | malformed | bad mode/config/missing listenerBound/duplicate domain/bad expiry/missing vault/inline secret | `config-invalid`/`tls-required`/`tls-domain-conflict`/secret refusal; prior retained; no secret in error | level=error/warn; subsystem=astral.*; event=refusal; canonical refusal; correlationId/requestId; subject; field; redacted detail; no secret sentinel. |
| A16-UT-03 | attack | trusted-proxy bad peer/missing proto/oversized/wrong hops/Host/Origin; ACME failure/timeout/rate | canonical refusal; no false assurance | level=error/warn; subsystem=astral.*; event=refusal; canonical refusal; correlationId/requestId; subject; field; redacted detail; no secret sentinel. |
| A16-UT-04 | attack | status/log/MCP probe for cert/key material; MCP config attempt | no secret leak; config tools hidden/unknown; read-only status only | level=error/warn; subsystem=astral.*; event=refusal; canonical refusal; correlationId/requestId; subject; field; redacted detail; no secret sentinel. |

## Integration-test review

- **Existing coverage:** standalone reference tests cover the current seam and
  phase-1 behavior (`tests/unit-e-*` through `unit-k-integration.test.ts`, and
  `tests/unit-l-seo.test.ts` as appropriate); retained as regression controls.
- **Missing until foundation lands:** live foundation-port integration cases for
  FR-ASTRAL-16 using the planned signatures; production adoption cases with real
  host-runtime/security-auth/content-store/bundle/bridge/admin implementations;
  cross-component parity with MCP/UI/operator surfaces; error-log sink
  assertions for malformed adapter/port responses.
- **Classification:** existing seam coverage = covered; production adoption
  cases = missing/blocked on foundation; attack vectors map to
  `A16-UT-*` cases in `attack-surface.md`.
