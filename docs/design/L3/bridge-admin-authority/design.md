# L3 design — BridgePort outbound tunnel/static address and admin route/panel authority

- **Status:** PLAN ONLY — contract pinned in Provident-Node commit `00be67b`; **production implementation pending** — green adoption awaits foundation implementation (FR-ASTRAL-19 / GAP-19).
- **Date:** 2026-12-23
- **Companion:** [`unit-tests.md`](./unit-tests.md), [`attack-surface.md`](./attack-surface.md), `docs/foundation-requests/PROVIDENT-NODE-DISPOSITION.md`, `docs/foundation-requests/` FR-ASTRAL-19, `docs/defects.md` GAP-19, `docs/specs/astral-revision-unit-contracts.md`.
- **Current Astral seam / integration points:** `src/reference/bridge.ts` (`BridgeReferencePort`, `AstralBridgeService`), `src/reference/operator-panes.ts` (`OperatorPaneRegistry`, `OperatorAuthGate`), `src/server/index.ts` operator routes, `src/mcp/server.ts` bridge status.
- **Dependencies / consumers:** Provident-Node `host-runtime`/`mcp-surface`/`security-auth` FR-ASTRAL-19 (+ FR-ASTRAL-11/15/16). Consumers: host bridge subsystem, operator panes/routes, MCP bridge status, public/app config.

## 1. Scope and boundary

This L3 pass plans Astral-side function signatures, validation/refusal/log
contracts, and test seams for adopting the foundation contract requested by
**FR-ASTRAL-19 (GAP-19)**. No production code changes in this pass; the
standalone reference adapter/seam remains current until the Provident-Node production implementation
lands. Astral does not edit sibling source.

## 2. Planned TypeScript-style signatures

```ts
export interface BridgePort {
  getStatus(input?: { bridgeId?: string; target?: BridgeTarget }): Outcome<BridgeStatus>;
  connect(input: { target: BridgeTarget }): Promise<Outcome<BridgeStatus>>;
  disconnect(input: { bridgeId: string }): Promise<Outcome<BridgeStatus>>;
  getStaticAddress(input: { bridgeId: string }): Outcome<{ bridgeId: string; staticAddress: string; provisioned: boolean }>;
  getPhase1CacheStatus(input: { bridgeId: string }): Outcome<never>; // bridge-cache-unsupported
}
export interface BridgeConfigRecord {
  schemaVersion: 1; bridgeId: string; target: BridgeTarget; remoteEndpoint: string;
  clientCertSecretRef: string; caCertificateSecretRef?: string; enabled: boolean; version: number;
  label?: string; updatedAt?: string; updatedBy?: string; encryptedSessionDisabled?: boolean;
}
export interface AdminRouteRegistration {
  schemaVersion: 1; routeId: string; moduleName: string; path: string;
  methods: string[]; surface: 'operator'; reauthRequired: boolean; version: number;
  panelId?: string; label?: string; requiredRoles?: string[]; requiredScopes?: string[];
  auditCategory?: string; description?: string; enabled?: boolean;
}
export interface AdminPanelRegistration {
  schemaVersion: 1; panelId: string; routeId: string; moduleName: string; title: string;
  surface: 'operator'; reauthRequired: boolean; version: number;
  order?: number; description?: string; requiredRoles?: string[]; requiredScopes?: string[];
  entryRef?: string; refreshMs?: number;
}
export interface AdminRoutePanelPort {
  registerRoute(input: AdminRouteRegistration): Outcome<AdminRouteRegistration>;
  registerPanel(input: AdminPanelRegistration): Outcome<AdminPanelRegistration>;
  resolveRoute(input: { path: string; method: string; context: OperatorRequestContext }): Promise<Outcome<{ route: AdminRouteRegistration; panel?: AdminPanelRegistration }>>;
  renderPanel(input: { panelId: string; context: OperatorRequestContext }): Promise<Outcome<unknown>>;
  authorizeOperator(input: OperatorRequestContext): Outcome<OperatorSession>;
}
export interface ToolExposureMetadata {
  schemaVersion: 1; toolName: string; mcpExposed: boolean; guiOnly: boolean; adminOnly: boolean;
  moduleName?: string; group?: string; scope?: string; description?: string;
  inputSchemaRef?: string; invocationSource?: string;
}
```

## 3. State, invariants, validation order, refusals and logging

- Bridge: generic targets `provident-app|local-web-app`; wire status/config shapes pinned (no schemaVersion on status/target; config schemaVersion 1); vault refs only; state machine `disconnected|connecting|connected|failed`, phase-1 `offline-caching` unreachable (`bridge-cache-unsupported`); static address only connected+provisioned; reconnect/keepalive bounds `bridge.*`.
- Admin: operator-surface-only registrations; path/method/limit/collision/unknown refusals (`admin-route-*`/`admin-panel-*`/`panel-unreachable`); operator gate Host/Origin/cookie/CSRF/fresh reauth/role/scope; app/public/MCP/guest/viewer refused; audit redaction; security config GUI-only.
- Read-only status available app/MCP (`astral_bridge_status`), never config/connect/cache/key tools.
- Log: `{level:'error'|'warn', subsystem:'astral.bridge'|'astral.admin', event:'bridge.refused'|'admin.refused', operation, refusal, correlationId/requestId, subject:<bridgeId|routeId|panelId>, field, detail:{redacted:true}}`; no cookie/CSRF/secret values.

## 4. Test seams and fixtures

- Deterministic injected clock (`now`) for expiry/reauth/rotation; no ambient wall-clock assertions.
- Injected fault/refusal seams for foundation ports (auth/connector/vault/filesystem/ACME/tunnel) so every refusal path is reachable without network or real keys.
- Fixed IDs/bytes/digests; no private keys/real credentials in fixtures; secret sentinels for redaction checks.
- Every malformed/invalid case asserts typed refusal/reason, structured redacted log, no state mutation, no uncaught throw/unhandled rejection.
- Battery IDs: `A19-UT-nn` (`unit-tests.md`); attack vectors `A19-AV-nn` (`attack-surface.md`).

## 5. Exit criteria when the foundation contract lands

- Implement the production adapter behind these signatures with `A19-UT-*`, `A19-AV-*`, and the validation trio (`npm test`, `npm run typecheck`, `npm run build`).
- Verify reference-adapter behavior does not regress and no foundation/sibling source is modified from this repo.
