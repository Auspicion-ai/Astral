# L3 design — Public listener/env/CLI and host configuration naming

- **Status:** PLAN ONLY — contract pinned in Provident-Node commit `00be67b`; **production implementation pending** — green adoption awaits foundation implementation (FR-ASTRAL-15 / GAP-15).
- **Date:** 2026-12-23
- **Companion:** [`unit-tests.md`](./unit-tests.md), [`attack-surface.md`](./attack-surface.md), `docs/foundation-requests/PROVIDENT-NODE-DISPOSITION.md`, `docs/foundation-requests/` FR-ASTRAL-15, `docs/defects.md` GAP-15, `docs/specs/astral-revision-unit-contracts.md`.
- **Current Astral seam / integration points:** `src/server/hosts.ts` (`validateHostSeparation`, `hostMatches`, `originMatches`), `src/server/index.ts` options, `src/server/public-server.ts`.
- **Dependencies / consumers:** Provident-Node `host-runtime`/`shared-contracts` FR-ASTRAL-15. Consumers: host-runtime config loader, Astral server options adapter, operator/public/app surfaces.

## 1. Scope and boundary

This L3 pass plans Astral-side function signatures, validation/refusal/log
contracts, and test seams for adopting the foundation contract requested by
**FR-ASTRAL-15 (GAP-15)**. No production code changes in this pass; the
standalone reference adapter/seam remains current until the Provident-Node production implementation
lands. Astral does not edit sibling source.

## 2. Planned TypeScript-style signatures

```ts
export interface HostOriginEndpoint { scheme: string; host: string; port: number; }
export interface HostOrigins { app: HostOriginEndpoint; operator: HostOriginEndpoint; public: HostOriginEndpoint; }
export interface PublicHostConfig {
  publicHost: string;
  publicPort?: number;
  publicBindHost?: string;
  origins: HostOrigins;
  env: { host: 'PROVIDENT_PUBLIC_HOST'; port: 'PROVIDENT_PUBLIC_PORT'; bind: 'PROVIDENT_PUBLIC_BIND' };
  cli: { host: '--public-host'; port: '--public-port'; bind: '--public-bind' };
  defaults: { origin: 'http://public.localhost:3779'; bind: '127.0.0.1' };
}
export function resolvePublicHostConfig(input: {
  env?: Record<string, string | undefined>;
  cli?: Record<string, string | undefined>;
  file?: Partial<PublicHostConfig>;
}): Outcome<PublicHostConfig>;
export function validateHostSeparation(config: Partial<HostOrigins>): Outcome<HostOrigins>;
```

## 3. State, invariants, validation order, refusals and logging

- Public host distinct from app and operator hosts (and distinct bind/port where applicable); equal/missing-shared refuses `HostOriginError` (`host-origin-refused`/`config-invalid`).
- Precedence (foundation-pinned): CLI > env > file > defaults; invalid/empty values fail startup; no silent shared-origin fallback.
- Public origin serves only public routes; management/app/operator surfaces never reachable on public host.
- Status/config read-only reports active non-secret names; secrets are refs only.
- Log: `{level:'error', subsystem:'astral.host-config', event:'config.refused', operation, refusal, correlationId/requestId, subject:'host-config', field, detail:{redacted:true}}`.

## 4. Test seams and fixtures

- Deterministic injected clock (`now`) for expiry/reauth/rotation; no ambient wall-clock assertions.
- Injected fault/refusal seams for foundation ports (auth/connector/vault/filesystem/ACME/tunnel) so every refusal path is reachable without network or real keys.
- Fixed IDs/bytes/digests; no private keys/real credentials in fixtures; secret sentinels for redaction checks.
- Every malformed/invalid case asserts typed refusal/reason, structured redacted log, no state mutation, no uncaught throw/unhandled rejection.
- Battery IDs: `A15-UT-nn` (`unit-tests.md`); attack vectors `A15-AV-nn` (`attack-surface.md`).

## 5. Exit criteria when the foundation contract lands

- Implement the production adapter behind these signatures with `A15-UT-*`, `A15-AV-*`, and the validation trio (`npm test`, `npm run typecheck`, `npm run build`).
- Verify reference-adapter behavior does not regress and no foundation/sibling source is modified from this repo.
