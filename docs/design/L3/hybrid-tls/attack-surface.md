# L3 attack surface — Native TLS/ACME/SNI/cert-vault and trusted-proxy adoption

- **Status:** PLAN ONLY — contract pinned in Provident-Node commit `00be67b`; production implementation pending — green adoption awaits foundation implementation (FR-ASTRAL-16 / GAP-16).
- **Companion:** [`design.md`](./design.md), [`unit-tests.md`](./unit-tests.md).
- **Trust boundary / assets:** Astral process and foundation port boundary; credentials/keys/certificates, unit/content metadata, TLS listener, bundle trust/artifact store, bridge/operator authority, public/app/operator origin separation and cache/session seams.
- **Attacker capabilities / preconditions:** untrusted network caller (guest/authenticated/operator-origin spoof), hostile module/bundle/config/asset input, compromised persisted artifact/state, malformed port response, or misconfigured deployment. No attacker is assumed to have the host OS or a valid unexpired trusted credential unless stated.

## Local vectors

| Vector | Scenario / attacker capability | Impact | Mitigation / canonical refusal | Unit test ID | Integration anchor / status |
| --- | --- | --- | --- | --- | --- |
| **A16-AV-01** | TLS false assurance/plaintext downgrade — Misconfigured deployment | HTTP served as if HTTPS | `tls-required` unless real bound listener/policy proof | A16-UT-02/04 | Pending foundation adoption; reference seam covered by existing tests |
| **A16-AV-02** | Vault/secret leakage or inline secret ingestion — Malicious config input | Key/cert exposure | Vault refs only + redaction + refusal | A16-UT-02/04 | Pending foundation adoption; reference seam covered by existing tests |
| **A16-AV-03** | Trusted-proxy spoofing/header abuse — Untrusted peer/headers | HTTPS assertion bypass | Allowlist + exact proto + hop/header bounds + Host/Origin | A16-UT-03 | Pending foundation adoption; reference seam covered by existing tests |

## Control and negative assertions

- **Happy-path control:** valid fixture follows the planned signature and produces expected state with no refusal/error log.
- **Malformed/negative:** every malformed/invalid input is refused with canonical reason, no state mutation, no uncaught throw, and structured redacted log with correlation/request id, subject, field.
- **Accepted exceptions / phase-1 deferrals:** deferred capabilities (offline cache, E2E encrypted-session key lifecycle, encrypted-session key fields) expose only declared seams/refusals; exact deferred behavior stays in `docs/pending.md` and `docs/specs/firmament.md`.
- **No invented global IDs:** these are Astral-local L3 vectors (`A16-AV-nn`) tied to FR-ASTRAL-16 / GAP-16; no new suite-wide global vector IDs are claimed.

## Findings / open items

No findings recorded in this planning pass; implementation findings will be
recorded after the foundation contract lands and the green adapter is exercised
against real foundation ports.
