# L3 attack surface — BridgePort outbound tunnel/static address and admin route/panel authority

- **Status:** PLAN ONLY — contract pinned in Provident-Node commit `00be67b`; production implementation pending — green adoption awaits foundation implementation (FR-ASTRAL-19 / GAP-19).
- **Companion:** [`design.md`](./design.md), [`unit-tests.md`](./unit-tests.md).
- **Trust boundary / assets:** Astral process and foundation port boundary; credentials/keys/certificates, unit/content metadata, TLS listener, bundle trust/artifact store, bridge/operator authority, public/app/operator origin separation and cache/session seams.
- **Attacker capabilities / preconditions:** untrusted network caller (guest/authenticated/operator-origin spoof), hostile module/bundle/config/asset input, compromised persisted artifact/state, malformed port response, or misconfigured deployment. No attacker is assumed to have the host OS or a valid unexpired trusted credential unless stated.

## Local vectors

| Vector | Scenario / attacker capability | Impact | Mitigation / canonical refusal | Unit test ID | Integration anchor / status |
| --- | --- | --- | --- | --- | --- |
| **A19-AV-01** | Bridge secret/key leakage/inline credentials — Config/status/log input | mTLS key/cert disclosure | Vault refs only; secret refusal; redaction; no key fields | A19-UT-02/04 | Pending foundation adoption; reference seam covered by existing tests |
| **A19-AV-02** | Tunnel/state confusion/static address false claim — Hostile target/config or failed connect | Traffic misrouting/false availability | State machine + wire validation + static only connected/provisioned | A19-UT-01/02 | Pending foundation adoption; reference seam covered by existing tests |
| **A19-AV-03** | Operator boundary bypass (app/public/MCP/origin/CSRF/reauth) — Untrusted caller | Security config admin access | Operator gate + origin/surface refusals + fresh reauth/roles/scopes/audit | A19-UT-03/04 | Pending foundation adoption; reference seam covered by existing tests |
| **A19-AV-04** | Admin route/panel injection or shadowing — Malicious module registration | Route hijack/MCP exposure | Operator-surface-only registry, collision/unknown/bounds checks | A19-UT-03 | Pending foundation adoption; reference seam covered by existing tests |

## Control and negative assertions

- **Happy-path control:** valid fixture follows the planned signature and produces expected state with no refusal/error log.
- **Malformed/negative:** every malformed/invalid input is refused with canonical reason, no state mutation, no uncaught throw, and structured redacted log with correlation/request id, subject, field.
- **Accepted exceptions / phase-1 deferrals:** deferred capabilities (offline cache, E2E encrypted-session key lifecycle, encrypted-session key fields) expose only declared seams/refusals; exact deferred behavior stays in `docs/pending.md` and `docs/specs/firmament.md`.
- **No invented global IDs:** these are Astral-local L3 vectors (`A19-AV-nn`) tied to FR-ASTRAL-19 / GAP-19; no new suite-wide global vector IDs are claimed.

## Findings / open items

No findings recorded in this planning pass; implementation findings will be
recorded after the foundation contract lands and the green adapter is exercised
against real foundation ports.
