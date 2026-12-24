# L3 attack surface — Firmament NAT/mTLS enrollment, encrypted-session lifecycle, later offline cache

- **Status:** PLAN ONLY — deferred by accepted ruling D-AST-07/D-AST-08; phase-1 seams pinned, later-phase contract open (FR-ASTRAL-20 / GAP-20).
- **Companion:** [`design.md`](./design.md), [`unit-tests.md`](./unit-tests.md).
- **Trust boundary / assets:** Astral process and foundation port boundary; credentials/keys/certificates, unit/content metadata, TLS listener, bundle trust/artifact store, bridge/operator authority, public/app/operator origin separation and cache/session seams.
- **Attacker capabilities / preconditions:** untrusted network caller (guest/authenticated/operator-origin spoof), hostile module/bundle/config/asset input, compromised persisted artifact/state, malformed port response, or misconfigured deployment. No attacker is assumed to have the host OS or a valid unexpired trusted credential unless stated.

## Local vectors

| Vector | Scenario / attacker capability | Impact | Mitigation / canonical refusal | Unit test ID | Integration anchor / status |
| --- | --- | --- | --- | --- | --- |
| **A20-AV-01** | Premature unimplemented cache/session path activation — Feature flag/config/caller probing | Plaintext cache/key exposure/security bypass | Phase-1 refusal/seam only + operator deferred state | A20-UT-01/02 | Pending foundation adoption; reference seam covered by existing tests |
| **A20-AV-02** | Key/cert/secret leakage or inline key ingestion — Misconfigured/later-phase input | Credential/session compromise | Secret refusal + redaction + vault/key-custody separation | A20-UT-03/04 | Pending foundation adoption; reference seam covered by existing tests |
| **A20-AV-03** | NAT/mTLS enrollment/rotation abuse (later) — Hostile enrollment/rotation caller | Impersonation/expired cert use | Host-owned enrollment/rotation/revocation bounds + operator auth | A20-UT-03/04 | Pending foundation adoption; reference seam covered by existing tests |
| **A20-AV-04** | Offline cache data residency/plaintext failure (later) — Later-phase enablement/storage | Disclosure of cached content | Option-1 disabled by default, encrypted at rest, GUI-only keys, read-only MCP status | A20-UT-01/04 | Pending foundation adoption; reference seam covered by existing tests |

## Control and negative assertions

- **Happy-path control:** valid fixture follows the planned signature and produces expected state with no refusal/error log.
- **Malformed/negative:** every malformed/invalid input is refused with canonical reason, no state mutation, no uncaught throw, and structured redacted log with correlation/request id, subject, field.
- **Accepted exceptions / phase-1 deferrals:** deferred capabilities (offline cache, E2E encrypted-session key lifecycle, encrypted-session key fields) expose only declared seams/refusals; exact deferred behavior stays in `docs/pending.md` and `docs/specs/firmament.md`.
- **No invented global IDs:** these are Astral-local L3 vectors (`A20-AV-nn`) tied to FR-ASTRAL-20 / GAP-20; no new suite-wide global vector IDs are claimed.

## Findings / open items

No findings recorded in this planning pass; implementation findings will be
recorded after the foundation contract lands and the green adapter is exercised
against real foundation ports.
