# L3 unit tests — Binary content store, FileAccessEvent/reconstruction, public provider

- **Status:** PLAN ONLY — contract pinned in Provident-Node commit `00be67b`; production implementation pending — green adoption awaits foundation implementation (FR-ASTRAL-17 / GAP-17).
- **Companion:** [`design.md`](./design.md), [`attack-surface.md`](./attack-surface.md).
- **Harness/fixtures:** deterministic injected clock; fake foundation ports returning success/typed refusals/throws; fixed IDs/digests/bytes; secret sentinels (`secret-token-sentinel`, `PRIVATE KEY` sentinel); no network/real filesystem/real keys.

## Case table

| ID | Class | Method / fixture | Expected outcome / refusal | Structured log assertion |
| --- | --- | --- | --- | --- |
| A17-UT-01 | happy | binary put/get/list/withdraw + slug rename; provider public view | bytes/digest/size/version preserved; servable after rename | No refusal/error log (happy path). |
| A17-UT-02 | malformed | bad path traversal/double-encode/backslash/NUL/depth/segment; bad content type/oversize; CAS/unknown/withdrawn/malformed metadata | canonical `content-store-*`/`path-refused`; no partial write/mutation | level=error/warn; subsystem=astral.*; event=refusal; canonical refusal; correlationId/requestId; subject; field; redacted detail; no secret sentinel. |
| A17-UT-03 | attack | guest/authenticated visibility gating on provider/list/asset; non-public state | non-enumerating 404/empty; no metadata/title leak | level=error/warn; subsystem=astral.*; event=refusal; canonical refusal; correlationId/requestId; subject; field; redacted detail; no secret sentinel. |
| A17-UT-04 | attack | torn write/crash, symlink/parent-swap, temp cleanup, reconstruction; path/host/secret sentinel in logs | atomic recovery/refusal; structured redacted log; no raw host path/secret | level=error/warn; subsystem=astral.*; event=refusal; canonical refusal; correlationId/requestId; subject; field; redacted detail; no secret sentinel. |

## Integration-test review

- **Existing coverage:** standalone reference tests cover the current seam and
  phase-1 behavior (`tests/unit-e-*` through `unit-k-integration.test.ts`, and
  `tests/unit-l-seo.test.ts` as appropriate); retained as regression controls.
- **Missing until foundation lands:** live foundation-port integration cases for
  FR-ASTRAL-17 using the planned signatures; production adoption cases with real
  host-runtime/security-auth/content-store/bundle/bridge/admin implementations;
  cross-component parity with MCP/UI/operator surfaces; error-log sink
  assertions for malformed adapter/port responses.
- **Classification:** existing seam coverage = covered; production adoption
  cases = missing/blocked on foundation; attack vectors map to
  `A17-UT-*` cases in `attack-surface.md`.
