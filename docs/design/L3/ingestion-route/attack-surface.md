# L3 attack surface — Declared authenticated module HTTP ingestion route

- **Status:** PLAN ONLY — contract pinned in Provident-Node commit `00be67b`; production implementation pending — green adoption awaits foundation implementation (FR-ASTRAL-13 / GAP-13).
- **Companion:** [`design.md`](./design.md), [`unit-tests.md`](./unit-tests.md).
- **Trust boundary / assets:** Astral process and foundation port boundary; credentials/keys/certificates, unit/content metadata, TLS listener, bundle trust/artifact store, bridge/operator authority, public/app/operator origin separation and cache/session seams.
- **Attacker capabilities / preconditions:** untrusted network caller (guest/authenticated/operator-origin spoof), hostile module/bundle/config/asset input, compromised persisted artifact/state, malformed port response, or misconfigured deployment. No attacker is assumed to have the host OS or a valid unexpired trusted credential unless stated.

## Local vectors

| Vector | Scenario / attacker capability | Impact | Mitigation / canonical refusal | Unit test ID | Integration anchor / status |
| --- | --- | --- | --- | --- | --- |
| **A13-AV-01** | Public exposure/fallthrough of ingestion route — Host/origin confusion or route fallthrough | Unauthenticated graph writes | Route-class separation + host checks + reserved namespace | A13-UT-02/03 | Pending foundation adoption; reference seam covered by existing tests |
| **A13-AV-02** | Body/parser abuse (oversize/bad JSON/prototype) — Hostile caller | DoS/state corruption | Bounds/timeouts, plain-JSON validation, no mutation | A13-UT-02/04 | Pending foundation adoption; reference seam covered by existing tests |
| **A13-AV-03** | Revision/idempotency confusion — Replay/stale/mismatched hash | Content regression/resurrection | D-AST-09 precedence + canonical hash + deleted refusal | A13-UT-04 | Pending foundation adoption; reference seam covered by existing tests |

## Control and negative assertions

- **Happy-path control:** valid fixture follows the planned signature and produces expected state with no refusal/error log.
- **Malformed/negative:** every malformed/invalid input is refused with canonical reason, no state mutation, no uncaught throw, and structured redacted log with correlation/request id, subject, field.
- **Accepted exceptions / phase-1 deferrals:** deferred capabilities (offline cache, E2E encrypted-session key lifecycle, encrypted-session key fields) expose only declared seams/refusals; exact deferred behavior stays in `docs/pending.md` and `docs/specs/firmament.md`.
- **No invented global IDs:** these are Astral-local L3 vectors (`A13-AV-nn`) tied to FR-ASTRAL-13 / GAP-13; no new suite-wide global vector IDs are claimed.

## Findings / open items

No findings recorded in this planning pass; implementation findings will be
recorded after the foundation contract lands and the green adapter is exercised
against real foundation ports.
