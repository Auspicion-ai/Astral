# L3 unit tests — Signed-bundle installer, trust persistence, artifact store, combined assembly

- **Status:** PLAN ONLY — contract pinned in Provident-Node commit `00be67b`; production implementation pending — green adoption awaits foundation implementation (FR-ASTRAL-18 / GAP-18).
- **Companion:** [`design.md`](./design.md), [`attack-surface.md`](./attack-surface.md).
- **Harness/fixtures:** deterministic injected clock; fake foundation ports returning success/typed refusals/throws; fixed IDs/digests/bytes; secret sentinels (`secret-token-sentinel`, `PRIVATE KEY` sentinel); no network/real filesystem/real keys.

## Case table

| ID | Class | Method / fixture | Expected outcome / refusal | Structured log assertion |
| --- | --- | --- | --- | --- |
| A18-UT-01 | happy | valid Ed25519 manifest/trust/install via operator-origin/stdio; enable/disable | public-only trust; install/assembly persisted; transitions | No refusal/error log (happy path). |
| A18-UT-02 | malformed | non-Ed25519/wrong key/malformed/extra/oversize manifest/signature/artifacts; untrusted/revoked/namespace/digest/assembly/version conflict | canonical bundle refusals; no partial install; prior retained | level=error/warn; subsystem=astral.*; event=refusal; canonical refusal; correlationId/requestId; subject; field; redacted detail; no secret sentinel. |
| A18-UT-03 | attack | private-key/secret fields in trust/manifest; key sentinel in errors/logs; app-origin/browser/MCP/public install | secret/admin refusals; sentinel absent; no install | level=error/warn; subsystem=astral.*; event=refusal; canonical refusal; correlationId/requestId; subject; field; redacted detail; no secret sentinel. |
| A18-UT-04 | malformed | corrupt/tampered persisted artifacts on reload; missing artifact/trust record | admission refusal; no partial/poisoned state | level=error/warn; subsystem=astral.*; event=refusal; canonical refusal; correlationId/requestId; subject; field; redacted detail; no secret sentinel. |

## Integration-test review

- **Existing coverage:** standalone reference tests cover the current seam and
  phase-1 behavior (`tests/unit-e-*` through `unit-k-integration.test.ts`, and
  `tests/unit-l-seo.test.ts` as appropriate); retained as regression controls.
- **Missing until foundation lands:** live foundation-port integration cases for
  FR-ASTRAL-18 using the planned signatures; production adoption cases with real
  host-runtime/security-auth/content-store/bundle/bridge/admin implementations;
  cross-component parity with MCP/UI/operator surfaces; error-log sink
  assertions for malformed adapter/port responses.
- **Classification:** existing seam coverage = covered; production adoption
  cases = missing/blocked on foundation; attack vectors map to
  `A18-UT-*` cases in `attack-surface.md`.
