# FR-ASTRAL-16 — Native TLS/ACME/SNI/cert-vault and trusted-proxy enforcement

- **Filed:** 2026-12-23
- **Owner requested:** Provident-Node `host-runtime` (foundation)
- **Gap:** GAP-16 (`docs/defects.md`; `docs/HANDOFF.md` Round 2)
- **Priority / status:** P1 — required for direct VPS TLS and verified trusted-proxy mode (D-AST-03/D-34) — **CONTRACT PINNED — PRODUCTION IMPLEMENTATION PENDING** (Provident-Node design corpus, commit `00be67b`; see [PROVIDENT-NODE-DISPOSITION.md](PROVIDENT-NODE-DISPOSITION.md); not yet implemented in production)
- **Related:** D-AST-03; D-34 (`astral-firmament-extensions.md`); `docs/defects.md` GAP-16; `docs/specs/astral.md` §4.4/§6.14/§6.17

## 1. Use case

D-AST-03/D-34 require native TLS-at-host (ACME/Let's Encrypt, self-signed intranet, SNI/custom-domain cert store, vault secret refs) and trusted-proxy mode (peer allowlist, required `X-Forwarded-Proto: https`, hop/header bounds). The handoff is PLAN ONLY: shared-contracts types exist but no host-runtime L2/L3/implementation. Astral provides a local validation/status reference adapter (`src/domain/public.ts`) that refuses plaintext `tls:true` false assurance (`tls-required`) and reports read-only status, but cannot issue/renew/serve real certificates.

## 2. Requested contract

- Author/implement host-runtime TLS per D-34: `TlsConfig`/`TlsStatus`/`TlsDomainBinding` shapes (modes `disabled|native|trusted-proxy`, `listenerBound`, domain bindings, vault secret refs/ACME/self-signed, expiry/status), canonical refusals (`config-invalid`, `tls-required`, `tls-domain-conflict`, `secret-ref-refused`/`secret-value-refused`, `tls-certificate-unavailable`, `tls-acme-failed`, `trusted-proxy-refused`).
- Implement real native TLS listener binding, SNI/custom-domain selection, ACME order/renewal with bounded timeouts/rates (canonical limits `tls.*`), certificate/vault secret resolution, and cert status/expiry reporting with no false availability when no bound listener exists.
- Implement trusted-proxy mode: peer-address CIDR allowlist, exact required `X-Forwarded-Proto: https`, max hops/header-size bounds, Host/Origin preservation/validation, direct plaintext exposure refusal.
- Security-configuration actions (custom domain, TLS/ACME cert management) remain GUI/operator-origin only (no MCP tool), with read-only status exposed to app/operator and `astral_get_public_status`.

## 3. Acceptance rows

- Native TLS requires a bound listener and valid domain binding/secret ref/ACME-or-self-signed proof; bare `tls:true` without proof refuses `tls-required` with prior state retained.
- ACME/self-signed/SNI/cert-vault flows produce accurate active/pending/expired/failed status; unparseable expiry yields unavailable status; no secret material appears in status/logs.
- Trusted-proxy refuses non-allowlisted peers, missing/wrong/oversized forwarded proto, bad hops/Host/Origin with canonical refusals; direct plaintext exposure is refused.
- Read-only status is unavailable for disabled/unbound/`tls:true`; tests cover malformed configs, expiry boundaries, secret-ref abuse, and no false assurance.

## 4. Security and invariants

Certificate/key material is secret: vault refs only, no inline keys/certs, redacted errors/logs, no availability claim without real listener/proof. ACME issuance/renewal must be bounded and auditable; trusted-proxy decisions must fail closed.

## 5. Consumer workaround / current Astral seam

Astral does not patch the foundation and keeps the standalone reference adapter/seam documented in `docs/defects.md` GAP-16 and `docs/HANDOFF.md` Round 2. This request asks the owning foundation to pin/implement the production contract; Astral will adopt it once published.

## 6. Compatibility and non-goals

- Preserve phase-1 fail-closed behavior and existing reference-adapter shapes where possible; new fields/shapes are additive/versioned or explicitly refusal-pinned.
- Do not implement later-phase deferred items ahead of their contracts (see FR-ASTRAL-20 for GAP-20).
- Do not edit sibling-tool source from Astral; this filing is the handoff artifact for the owning project.

## 7. Provident-Node disposition (2026-12-24)

- **Ruling:** D-34 (accepted 2026-12-23; see `../Provident-Node/strata/L1/reviews/astral-firmament-rulings.md` and `astral-gap-decisions.md`).
- **What updated:** Host-owned TLS/ACME/SNI/trusted-proxy contracts/design, vault cert refs only, `tls-required` no-plaintext assurance, `tls.*` limits/refusals; cases `SC-IT-54`, `HR-IT-50`, `SEC-IT-56`, `PKG-IT-43/45`.
- **Still open:** Provident-Node TLS listener/ACME/SNI/trusted-proxy production implementation and operator panes.
- **Status:** Contract pinned in the Provident-Node design corpus; production implementation pending. No part of this FR was rejected.
