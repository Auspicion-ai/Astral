# L3 design — shared-contracts

<!-- canonical-contract:begin -->
> **Canonical contract source:** Refusal, LIMITS, cookie, core-record, fault-point, provider-port, and ProfileLayout censuses are single-sourced in `strata/canonical/` (generated view: `strata/canonical/generated/contracts.md`). Inline copies must match those files; run `node strata/tools/docs-lint.mjs` after edits.
<!-- canonical-contract:end -->

- **Layer:** L3 design for `shared-contracts` · **Status:** PLAN ONLY (D-33…D-40 and §7 follow-up extensions applied) · **Date:** 2026-12-23
- **Companion:** [`../interface.md`](../interface.md), [`../detailed-plan.md`](../detailed-plan.md), [`unit-tests.md`](./unit-tests.md), [`attack-surface.md`](./attack-surface.md).
- **Canonical sources:** refusal, LIMITS, cookie, core-record, provider-port, fault-point, and ProfileLayout names are referenced only from `strata/canonical/*.json`; no local copies.

## 1. Scope, boundaries, dependencies and consumers

`shared-contracts` is the dependency-free, pure TypeScript source of truth for values, grammars, schemas, host contracts, provider-port interfaces, bounds and canonical censuses crossing subdivision boundaries. It owns `src/shared/**` (no `node:*`, no DOM, no Electron, no I/O, no clocks, no randomness, no mutable module state) plus pure contract fixtures under `src/shared/__contract__/**`.

- **Dependencies:** none at runtime; type-only closure must resolve without host/browser/upstream packages.
- **Consumers:** `host-runtime` (forward-only composition root, which may implement shared provider ports such as `BridgePort` for host-owned infrastructure and inject them into consumers per D-39/D-10), all other L2 subdivisions including new `content-store` (#19), built-in/foundation modules, external module authors via the published types subpath, `packaging`, and `oracle-harness`.
- **Out of scope:** persistence/transport/auth/store/render/process/HTTP implementations (including native TLS listeners/ACME/SNI, public web listener/SSR rendering, guest session store, content store, bundle installer, bridge tunnel, admin registry runtime) and any ownership of `tests/<component>/**` outside `tests/shared-contracts/**`.
- **Trust posture (D-02/D-15):** exported guards and validators are server-side structural and correctness controls; they are not a JavaScript sandbox. Server-side authority is always derived from verified bindings, never client-supplied module identity. Guest read-only authority and public viewer context are separate types outside the closed `DoorAuthority` and `CallerClass` unions; guest sessions are in-memory only and never grant app/operator/MCP/realm-channel mutation authority.

## 2. Module and file map

| Path | Responsibility | Key planned exports |
|---|---|---|
| `src/shared/index.ts` | Curated public root export of runtime constants and types. | Re-exports from `types/`, `constants/`, `grammar/`, `guards/`. |
| `src/shared/types-entry.ts` | Dependency-free manifest/artifact type subpath. | `ModuleManifest`, `ModuleDelivery`, `ModuleVerdict`, `BuiltModuleArtifact`, `ModuleBuildResult`. |
| `src/shared/types/refusals.ts` | Canonical outcome/refusal shapes and reason union. | `Outcome`, `Refusal`, `RefusalReason`, `JsonScalar`, `JsonValue`. |
| `src/shared/types/manifest.ts`, `artifact.ts` | Manifest, capability/delivery/verdict, app modules descriptor, build artifact/result. | `ModuleManifest`, `AppModulesDescriptor`, `BuiltModuleArtifact`, `ModuleBuildResult`. |
| `src/shared/types/ctx.ts`, `records.ts`, `render.ts` | Exact ctx key tuples, store/door types, tabs/view/tiles records, render descriptors/intents. | `MainHalfCtx`, `ClientHalfCtx`, `ClientStoreSurface`, `RenderNodeDescriptor`, `TabsRecord`. |
| `src/shared/types/channel.ts`, `journal.ts`, `events.ts` | Envelopes, cursors/floors, pending/control metadata, event taxonomy and subscriptions. | `ChannelRequest`, `ChannelReply`, `JournalCursor`, `FloorControlState`, `PendingRecord`, `EventEnvelope`. |
| `src/shared/types/host.ts`, `ports.ts`, `seams.ts` | Pure host config/paths/ports/origins/lock/log/clock/fault/lifecycle contracts and provider-port catalog. | `HostConfig`, `HostPaths`, `HostOrigins`, `HostLogPort`, `LogRecord`, `SecretValueRegistry`, `ProfileLockContract`, `ClockPort`, `FaultInjectionPort`, `TestSeamsConfig`, all canonical provider ports (incl. `PublicContentProviderPort`, `ContentAssetStorePort`, `BridgePort`, `AdminRoutePanelPort`, `BundleTrustPort`). |
| `src/shared/types/public.ts`, `tls.ts`, `guest.ts` | D-33/D-34/D-35/D-36 public surface/host/route/slug/CSP/cache/projection, TLS/trusted-proxy pure config/status/refs, guest session/viewer types. | `PublicSurfaceConfig`, `PublicHostConfig`, `PublicRouteDescriptor`, `PublicProjectionInput`, `PublicProjectionOutput`, `PublicCspPolicy`, `PublicViewerContext`, `GuestReadOnlyAuthority`; `TlsConfig`, `TlsStatus`, `TlsDomainBinding`, `TrustedProxyPolicy`, `TlsCertificateRef`; `GuestSession`; no TLS provider port. |
| `src/shared/types/content.ts`, `bundle.ts`, `bridge.ts`, `exposure.ts`, `admin-registry.ts` | D-37/D-38/D-39/D-40 content-store records/door, signed-bundle trust/install records, bridge wire/config/state, tool exposure metadata, admin route/panel registry records. | `HostedUnitMetadata`, `ContentAssetMetadata`, `PublicPresentationConfig`, `ContentDoor`; `SignedBundleManifest`, `BundleTrustRecord`, `BundleInstallRecord`; `BridgeTarget`, `BridgeStatus`, `BridgeConfigRecord`; `ToolExposureMetadata`; `AdminRouteRegistration`, `AdminPanelRegistration`. |
| `src/shared/grammar/public.ts`, `bundle.ts`, `exposure.ts`, `admin-registry.ts` | Pure validators and reusable sanitizer/CSS grammar/filter helpers for public projection, signed bundles, tool exposure and admin registry. | `validatePublicSlug`, `validatePublicRoute`, `validatePublicPresentationConfig`, `createPublicProjection`, `validatePublicStylesheet`, `validateSignedBundleManifest`, `validateBundleTrustRecord`, `validateBundleInstallRecord`, `validateToolExposureMetadata`, `resolveToolExposureDefaults`, `filterMcpExposedTools`, `validateAdminRouteRegistration`, `validateAdminPanelRegistration`. |
| `src/shared/types/security.ts`, `auth.ts`, `capabilities.ts`, `surface-policy.ts` | Roles/scopes/authority, capability bindings/proofs, tickets/opaque handles, origin/CSP/credential policy schemas. | `DoorAuthority`, `RuntimeAuthority`, `VerifiedCallerContext`, `HostSubsystemContext`, `CapabilityProof`, `BootstrapSessionToken`, `ResumeTicket`, `AdminOriginSessionBinding`. |
| `src/shared/types/persistence.ts`, `durability.ts`, `persistence-roots.ts` | WAL/checkpoint/durability/FileAccessEvent/reconstruction schemas and per-root persistence authority. | `WalRecord`, `DurabilityReceipt`, `CheckpointDescriptor`, `FileAccessEvent`, `ReconstructionPort`, `PersistenceRootAuthority`. |
| `src/shared/types/limits.ts`, `status.ts`, `assembly.ts`, `exceptions.ts`, `branding.ts` | Bounds types, status/metrics/lifecycle snapshots, assembly/census, parity/exception schemas, branding metadata. | `Limits`, `LimitKey`, `LimitDescriptor`, `StatusSnapshot`, `MetricsSnapshot`, `LifecycleStatus`, `AssemblyManifest`, `CensusLine`, `ParityClass`, `OracleExceptionRecord`. |
| `src/shared/constants/refusals.ts`, `limits.ts`, `defaults.ts`, `tools.ts`, `events.ts`, `rpc-methods.ts`, `gate-ids.ts`, `csp-policy.ts`, `public-policy.ts`, `platform.ts` | Frozen canonical tables and censuses (canonical source additions are referenced, not locally invented). | `REFUSAL_REASONS`, `REFUSAL_ALIASES`, `NON_REFUSAL_IDS`, `LIMITS`, `CANONICAL_COOKIES`, `PROVIDER_PORTS`, `FAULT_POINTS`, `PROFILE_LAYOUT`, `RPC_METHODS`, `PUBLIC_ROUTE_RESERVATIONS`, public CSP/cache policy constants. |
| `src/shared/grammar/refusals.ts`, `values.ts`, `limits.ts`, `paths.ts`, `module-name.ts`, `semver-range.ts`, `scopes.ts` | Pure grammars, refusal formatter/scrubber, JSON edge-value and prototype-safe clone/merge, limit override validation, path/name/version/scope validation. | `formatRefusal`, `createRefusalLogRecord`, `validatePlainJson`, `clonePlainJson`, `mergePlainJson`, `resolveLimitOverrides`. |
| `src/shared/guards/serializable.ts`, `is-refusal.ts` | Mandatory wire/server-side boundary validator and type guards. | `validateBoundaryValue`, `isRefusal`, `assertOutcomeShape`. |
| `src/shared/__contract__/**` | Pure schema/census fixtures (e.g. `file-access-event.fixture.json`, `browser-asset-manifest.fixture.json`). | Fixture JSON only. |

## 3. Canonical outcome, refusal and catalog shapes

```ts
export type JsonScalar = string | number | boolean | null;
export type JsonValue = JsonScalar | JsonValue[] | { [key: string]: JsonValue };

export type RefusalReason = string; // closed union generated from canonical refusal census
export type Outcome<T> = { status: 'answered'; value: T; receipt?: Receipt } | Refusal;
export interface Refusal {
  status: 'refused';
  reason: RefusalReason;
  subject: string;
  message: string;
  details?: Record<string, JsonScalar>;
}
export interface Receipt { readonly id: string; readonly durable: boolean; readonly at?: number; }
export interface LogRecord {
  level: 'debug' | 'info' | 'warn' | 'error';
  subsystem: string;
  event: string;
  operation: string;
  refusal?: RefusalReason;
  correlationId?: string;
  requestId?: string;
  subject?: string;
  field?: string;
  detail?: Record<string, JsonScalar>;
}
```

- `Outcome<T>` is the only success/refusal result shape for pure validators and projections; producers never throw across a boundary.
- Canonical names are emitted only from `REFUSAL_REASONS`; aliases from `REFUSAL_ALIASES` are input-only migration inputs resolved before emission and never returned as `reason`.
- `NON_REFUSAL_IDS` (`required-artifact-missing`, `forbidden-artifact-present`, `census-divergence`, `oracle-artifact-missing`, `oracle-artifact-mismatch`, `audit-truncated-line`, `unknown-refusal`) are never `Refusal.reason`; `unknown-refusal` is only the safe formatter fallback.
- `formatRefusal` accepts unknown input, whitelists `{status,reason,subject,message,details}` fields, bounds output, scrubs secret-like/control/newline/ANSI content and returns a printable string; unknown shapes render as `unknown-refusal`.
- `createRefusalLogRecord` produces a pure `LogRecord` with allowlisted redacted detail; host sinks own actual emission.

### Planned pure catalog class and helpers

```ts
export class CanonicalCatalog {
  constructor(data: CanonicalCatalogData);
  static readonly frozen: CanonicalCatalog;
  limit(key: string): Outcome<LimitDescriptor>;
  refusalReason(input: string): Outcome<RefusalReason>;
  cookie(name: string): Outcome<CanonicalCookie>;
  providerPort(name: string): Outcome<ProviderPortContract>;
  faultPoint(id: string): Outcome<FaultPointId>;
  profileLayoutEntry(name: string): Outcome<ProfileLayoutEntry>;
}
```

- Tables are deep-frozen and side-effect free on import; lookups use null-prototype dictionaries and never mutate caller data.
- `CanonicalCatalog` returns `config-invalid` or `value-not-admitted` refusals for unknown names rather than throwing; its detail is limited to the field name/class.

## 4. Planned function signatures and refusal outcomes

### 4.1 JSON safety, prototype safety and boundaries

```ts
export interface JsonValidationOptions {
  maxDepth?: number;          // defaults from shared LIMITS where a boundary maps one
  maxBytes?: number;
  maxStringBytes?: number;
  rejectUnknownKeys?: readonly string[];
}
export function validatePlainJson<T>(value: unknown, opts?: JsonValidationOptions): Outcome<T>;
export function validateBoundaryValue<T>(value: unknown, opts?: JsonValidationOptions): Outcome<T>;
export function clonePlainJson<T>(value: T): Outcome<T>;
export function mergePlainJson<T extends object>(base: T, patch: Partial<T>): Outcome<T>;
```

- Accepted: plain JSON strings/numbers/booleans/null, arrays, plain objects with own enumerable string keys; `null` store members are refused by store-value admission (`value-not-admitted`).
- Refused: `NaN`, `Infinity`, `-Infinity`, `BigInt`, `undefined`, functions, symbols, cycles, `Date`/custom instances, own/inherited getters, custom `toJSON` coercion, prototype keys (`__proto__`, `constructor`, `prototype`), unknown keys where exact-key schema is selected, and depth/byte/string overflow.
- Refusals: `value-not-admitted` for non-JSON edge values/overflow/unknown keys; `value-polluted` for prototype keys or prototype-affecting keys. Never invokes getters/`toJSON`; never mutates input or prototypes; returns fresh null-prototype dictionaries for maps.

### 4.2 Manifest, deployment descriptor and limits

```ts
export function validateModuleManifest(input: unknown): Outcome<ModuleManifest>;
export function checkContractVersion(manifest: unknown): Outcome<ContractCompatibility>;
export function validateAppModulesDescriptor(input: unknown, paths: HostPaths): Outcome<AppModulesDescriptor>;
export function validateLimitOverrides(input: unknown, base: Limits): Outcome<Limits>;
export function resolveLimits(input: { defaults: Limits; profileFile?: unknown; bootOverrides?: unknown; testSeams?: TestSeamsConfig }): Outcome<Limits>;
```

- Manifest failures: `manifest-malformed`, `capabilities-malformed`, `requires-malformed`, `listeners-malformed`, `declaration-overstated`, `declaration-undeclared`, `contract-version-refused`, `role-reserved`, `role-collision`, `dependency-unsatisfied`, `dependency-cycle`.
- Descriptor failures: `app-modules-malformed` (duplicate/malformed/partial), `path-refused` / `reserved-root-refused` (escape), `value-not-admitted` (edge/extra).
- Limits failures: `config-invalid` for unknown key/type/range/alias-only-as-row; overrides are validated before returning a new frozen `Limits`; security invariants are never relaxable.

### 4.3 Host contracts, lock/log/clock/fault seams and provider ports

```ts
export function validateHostConfig(input: unknown): Outcome<HostConfig>;
export function validateHostOrigins(input: unknown): Outcome<HostOrigins>;
export function validateHostPaths(input: unknown): Outcome<HostPaths>;
export function validateTestSeamsConfig(input: unknown, cli: { testMode: boolean }): Outcome<TestSeamsConfig | undefined>;
export function validateFaultPointId(input: unknown): Outcome<FaultPointId>;
export function validateProfileLockOwner(input: unknown): Outcome<LockOwnerMetadata>;

export interface HostLogPort {
  emit(record: LogRecord): void;
}
export interface SecretValueRegistry {
  registerSecret(value: string, label?: string): SecretHandle;
  scrub(text: string): string;
}
export interface ProfileLockContract {
  acquire(paths: HostPaths, owner: LockOwnerMetadata): Promise<Outcome<LockHandle>>;
  release(handle: LockHandle): Promise<Outcome<void>>;
  inspect(paths: HostPaths): Promise<Outcome<LockDiagnostics>>;
}
```

- `HostOrigins` refuses same-host app/operator configurations with `config-invalid`; extension `HostOrigins`/`PublicHostConfig`/`TlsConfig` refuse public host equal to app/operator or port-only listener sharing with `config-invalid`/`host-origin-refused`, invalid scheme/port/Host/Origin/remote TLS/proxy combinations with `config-invalid`, and `tls:true` without a real TLS listener with `tls-required`; `--mcp-port` or unknown limit override refuses `config-invalid` via host config shape.
- `TestSeamsConfig` accepts only when test mode is enabled; production seam keys or unknown/colon-form fault IDs refuse `config-invalid` / `test-seam-refused`.
- Canonical provider-port interfaces are declared exactly once in `types/ports.ts` using the names from `contracts.json` and single implementer/consumer lists; shared owns contracts only, never implementations.

### 4.4 Refusals, records, paths and transfer metadata

```ts
export function validateRefusalReason(input: unknown): Outcome<RefusalReason>;
export function resolveRefusalAlias(input: string): RefusalReason | undefined;
export function formatRefusal(input: unknown): string;
export function createRefusalLogRecord(input: RefusalLogInput): LogRecord;
export function validateTabsRecord(input: unknown): Outcome<TabsRecord>;
export function repairTabsRecord(input: unknown): Outcome<{ record: TabsRecord; receipt: RepairReceipt }>;
export function validatePathGrammar(input: unknown, opts: PathGrammarOptions): Outcome<NormalizedRelPath>;
export function validateReservedTempName(segment: string): Outcome<ReservedTempName>;
export function validateDialogueTransferMetadata(input: unknown): Outcome<DialogueTransferMetadata>;
```

- Refusal validation refuses unknown/unregistered names with `value-not-admitted` (aliases resolve only as input); `formatRefusal` never emits non-canonical reason tokens.
- Tabs/invariant failures: `tabs-invalid-row`, `tabs-template-foreign`, `tabs-template-unknown`, `tabs-target-refused`, `tabs-id-invalid`; repairs return deterministic receipt with no input mutation.
- Path failures: `path-refused` (empty/dotdot/backslash/control/NFC/case/depth/bytes), `reserved-name-refused` (reserved temp `.provident-tmp-<token>` mismatch/collision/nesting), `storage-path-refused` at storage adapter mapping.
- Dialogue metadata failures: `dialogue-malformed`, `dialogue-transfer-refused`, `dialogue-kind-refused` (kind), `dialogue-body-refused` (encoding), `dialogue-limit-refused` (caps), `dialogue-mode-refused` (mode selection); headers-only exactly-one form.

### 4.5 Authority, capabilities, persistence, events and idempotency

```ts
export function createVerifiedCallerContext(input: VerifiedCallerContextInput): Outcome<VerifiedCallerContext>;
export function createHostSubsystemContext(input: HostSubsystemContextInput): Outcome<HostSubsystemContext>;
export function validateFileAccessEvent(context: VerifiedCallerContext | HostSubsystemContext, event: unknown): Outcome<FileAccessEvent>;
export function validateRpcMethodDescriptor(input: unknown): Outcome<RpcMethodDescriptor>;
export function evaluateCallerMatrix(descriptor: RpcMethodDescriptor, caller: CallerContext): Outcome<RpcMethodDescriptor>;
export function validateRealmPersistenceRequest(input: unknown): Outcome<RealmPersistenceRequestByRoot>;
export function validateCapabilityBinding(input: unknown): Outcome<CapabilityBinding>;
export function validateBootstrapRecord(input: unknown, kind: BootstrapRecordKind): Outcome<BootstrapRecord>;
export function validateEventEnvelope(input: unknown): Outcome<EventEnvelope>;
export function validateEventSubscriptions(input: unknown): Outcome<EventSubscription[]>;
export function computeIdempotencyScope(input: IdempotencyInput): Outcome<IdempotencyScope>;
export function computeFingerprint(input: FingerprintInput): Outcome<FingerprintDigest>;
export function deriveBrowserSessionKey(serverKey: Uint8Array, domain: 'browser-session' | 'pre-auth-session', fields: readonly string[]): Outcome<string>;
```

- Branded context factories accept only server-internal trusted call sites; unbranded/wire/browser-supplied input refuses `origin-spoof-forbidden`, `host-invocation-missing`, `host-invocation-invalid` or `channel-caller-forbidden`.
- `validateFileAccessEvent` enforces the canonical six-branch matrix and exact key set; bad combinations refuse the same canonical origin/host/caller refusals, never emit a partial event.
- Capability/ticket/bootstrap failures: `channel-bootstrap-ticket-invalid` / `channel-bootstrap-ticket-expired` / `channel-bootstrap-ticket-replayed`, `channel-bootstrap-token-invalid` / `channel-bootstrap-token-expired` / `channel-bootstrap-token-replayed`, `channel-reload-ticket-invalid` / `channel-reload-ticket-expired` / `channel-reload-ticket-replayed`, `capability-output-refused`, `value-not-admitted`; records require exact `version`, `allowedTabId`, `browserSessionKey` and hash-only fields where specified.
- Persistence failures: `persistence-schema-invalid`, `persistence-path-refused`, `persistence-foreign-root`, `persistence-caller-forbidden`, `persistence-mutation-forbidden`, `persistence-version-conflict`, `persistence-request-id-conflict`.
- Event failures: `manifest-malformed`, `event-subscription-undeclared`, `event-reserved-name`, `event-source-forbidden`, `event-payload-refused`, `secret-value-refused`.
- Idempotency/fingerprint failures: `channel-payload-invalid`, `value-not-admitted`; raw agent tokens/capability proofs are never key components.
- Assembly/census/status/exception schemas validate exact fields and bounded values; malformed inputs return `value-not-admitted` (or the boundary-specific refusal listed above), and gate identifiers remain non-refusal identifiers.

### 4.6 Astral–Firmament extension signatures, validators, factories and provider ports (D-33…D-40)

```ts
// Public surface / projection (D-33/D-36; host-owned listener/route/CSP/slug/guest gate)
export interface PublicSurfaceConfig {
  schemaVersion: 1;
  surface: 'public';
  host: string;                       // distinct from app/operator hosts (D-17)
  listener: { bind: string; port: number; tls?: TlsConfig };
  allowedHosts: string[];
  cachePolicy: PublicCachePolicy;
  cspPolicy: PublicCspPolicy;
}
export interface PublicHostConfig { schemaVersion: 1; host: string; origin: string; distinctFrom: string[]; }
export interface PublicRouteDescriptor { schemaVersion: 1; kind: 'unit' | 'asset' | 'home' | 'well-known-acme'; slug?: string; assetPath?: string; reserved: boolean; }
export interface PublicProjectionInput { schemaVersion: 1; unit: HostedUnitMetadata; graph: JsonValue; presentation: PublicPresentationConfig; }
export interface PublicProjectionOutput { schemaVersion: 1; html: string; headers: Record<string, string>; cacheControl: 'no-store'; sanitizerGrammarVersion: string; }
export interface PublicViewerContext { schemaVersion: 1; kind: 'public-viewer'; authority: GuestReadOnlyAuthority | AuthenticatedPublicViewerRef; publicHost: string; requestId: string; }
export interface GuestReadOnlyAuthority { schemaVersion: 1; kind: 'guest-read-only'; authorityClass: 'guest-read-only'; guestSessionId: string; publicHost: string; scope: 'public-projection-read'; expiresAt: number; }
export interface AuthenticatedPublicViewerRef { schemaVersion: 1; kind: 'authenticated-viewer'; principalRef: string; publicHost: string; scopes: readonly string[]; } // OAuth/OIDC-derived; never grants operator/admin authority
export function validatePublicSurfaceConfig(input: unknown): Outcome<PublicSurfaceConfig>;
export function validatePublicHost(input: unknown, origins: HostOrigins): Outcome<PublicHostConfig>;
export function validatePublicSlug(input: unknown): Outcome<{ slug: string }>;
export function validatePublicRoute(input: unknown, reserved: readonly string[]): Outcome<PublicRouteDescriptor>;
export function validatePublicPresentationConfig(input: unknown): Outcome<PublicPresentationConfig>;
export function validateHostedUnitMetadata(input: unknown): Outcome<HostedUnitMetadata>;
export function validatePublicStylesheet(input: unknown): Outcome<{ css: string; digest: string }>;
export function createPublicProjection(input: PublicProjectionInput): Outcome<PublicProjectionOutput>; // reuses shared render sanitizer/CSS grammar; no four-zone chrome/operator DOM
// Pure validators refuse: config-invalid, host-origin-refused, host-origin-required, public-route-reserved,
// public-slug-refused, public-surface-unavailable, public-presentation-refused, render-content-refused,
// render-style-refused, render-url-refused, value-not-admitted, value-polluted.
```

```ts
// Native TLS / trusted proxy (D-34; pure config/status/types/limits + vault secret refs; NO TLS provider port)
export interface TlsConfig { schemaVersion: 1; mode: 'disabled' | 'native' | 'trusted-proxy'; domainBindings: TlsDomainBinding[]; hstsMaxAgeSec?: number; trustedProxy?: TrustedProxyPolicy; acme?: TlsAcmeConfig; }
export interface TlsStatus { schemaVersion: 1; mode: 'disabled' | 'native' | 'trusted-proxy'; active: boolean; listenerBound: boolean; domains: Array<{ domain: string; certificateRef?: string; state: 'active' | 'pending' | 'expired' | 'failed'; expiresAt?: number }>; lastErrorRefusal?: RefusalReason; }
export interface TlsDomainBinding { domain: string; certificateSecretRef?: string; acme?: boolean; }
export interface TrustedProxyPolicy { schemaVersion: 1; peerAllowlist: string[]; requiredForwardedProto: 'https'; maxHops: number; forwardedProtoHeaderMaxBytes: number; }
export interface TlsCertificateRef { schemaVersion: 1; certificateSecretRef: string; privateKeySecretRef: string; chainSecretRef?: string; }
export function validateTlsConfig(input: unknown): Outcome<TlsConfig>;        // tls:true without real native listener/tls mode refuses tls-required
export function validateTlsStatus(input: unknown): Outcome<TlsStatus>;
export function validateTrustedProxyPolicy(input: unknown): Outcome<TrustedProxyPolicy>; // trusted-proxy-refused
export function validateTlsCertificateRef(input: unknown): Outcome<TlsCertificateRef>;   // secret-ref-invalid/secret-ref-refused, no inline key
```

```ts
// Guest session / viewer (D-35 follow-up; reuse built-in guest role, in-memory only; outside closed DoorAuthority/CallerClass)
export interface GuestCookieDescriptor { name: 'provident_guest_session'; origin: 'public'; sameSite: 'Lax'; httpOnly: true; secure: 'under TLS'; path: '/'; domain: null; maxAgeSec: number; }
export function validateGuestSession(input: unknown): Outcome<GuestSession>;              // canonical record; exact fields/version/state; no durable root
export function validateGuestSessionCookie(input: unknown): Outcome<GuestCookieDescriptor>; // exact attrs/Max-Age from guest.sessionTtlMs
export function createGuestReadOnlyAuthority(session: GuestSession, publicHost: string): Outcome<GuestReadOnlyAuthority>;
export function createPublicViewerContext(input: { publicHost: string; requestId: string; guestSession?: GuestSession; authenticatedViewer?: AuthenticatedPublicViewerRef }): Outcome<PublicViewerContext>;
// Refusals: guest-session-invalid/expired/revoked/refused, guest-authority-forbidden, auth-required; never adds guest arm to DoorAuthority/CallerClass.
```

```ts
// Content store / content door (D-37 follow-up; content-store #19 owns content/; module-storage text-only unchanged)
export interface ContentDoor { // 11th MainHalfCtx key; closed module manifest content/publication capability; mediated by module-system
  listUnits(query?: { cursor?: string; limit?: number }): Promise<Outcome<{ items: HostedUnitMetadata[]; nextCursor?: string; complete: boolean }>>;
  readUnit(unitId: string): Promise<Outcome<{ metadata: HostedUnitMetadata; graph: JsonValue; presentation?: PublicPresentationConfig }>>;
  writeUnit(metadata: HostedUnitMetadata, opts?: { expectedVersion?: number }): Promise<Outcome<{ metadata: HostedUnitMetadata; receipt?: Receipt }>>;
  setPresentation(config: PublicPresentationConfig, opts?: { expectedVersion?: number }): Promise<Outcome<{ config: PublicPresentationConfig; receipt?: Receipt }>>;
  putAsset(input: ContentAssetWriteRequest): Promise<Outcome<{ metadata: ContentAssetMetadata; contentDigest: string; receipt?: Receipt }>>;
  listAssets(unitId: string, query?: { cursor?: string; limit?: number }): Promise<Outcome<{ items: ContentAssetMetadata[]; nextCursor?: string; complete: boolean }>>;
}
export interface ContentAssetWriteRequest { schemaVersion: 1; unitId: string; unitSlug: string; assetPath: string; contentType: string; bytes: Uint8Array; contentDigest?: string; visibility?: 'public' | 'private'; cacheControl?: string; sourceModule?: string; requestId?: string; }
export function validateContentAssetMetadata(input: unknown): Outcome<ContentAssetMetadata>;
export function validateContentWriteRequest(input: unknown): Outcome<ContentAssetWriteRequest>;
export interface PublicContentProviderPort {
  listPublishedUnits(query: { cursor?: string; limit?: number } | undefined, viewer: PublicViewerContext): Promise<Outcome<{ items: HostedUnitMetadata[]; nextCursor?: string; complete: boolean }>>;
  readPublishedUnit(unitIdOrSlug: string, viewer: PublicViewerContext): Promise<Outcome<{ metadata: HostedUnitMetadata; graph: JsonValue; presentation?: PublicPresentationConfig }>>;
  readPublicPresentation(unitId: string, viewer: PublicViewerContext): Promise<Outcome<PublicPresentationConfig>>;
  listPublicAssets(unitId: string, viewer: PublicViewerContext): Promise<Outcome<ContentAssetMetadata[]>>;
}
export interface ContentAssetStorePort {
  readUnit(unitId: string, context: VerifiedCallerContext | HostSubsystemContext): Promise<Outcome<{ metadata: HostedUnitMetadata; presentation?: PublicPresentationConfig }>>;
  writeUnit(metadata: HostedUnitMetadata, opts: { expectedVersion?: number; context: VerifiedCallerContext | HostSubsystemContext }): Promise<Outcome<{ metadata: HostedUnitMetadata; durabilityReceipt: DurabilityReceipt }>>;
  listUnits(query: { cursor?: string; limit?: number } | undefined, context: VerifiedCallerContext | HostSubsystemContext): Promise<Outcome<{ items: HostedUnitMetadata[]; nextCursor?: string; complete: boolean }>>;
  readPresentation(unitId: string, context: VerifiedCallerContext | HostSubsystemContext): Promise<Outcome<PublicPresentationConfig>>;
  writePresentation(config: PublicPresentationConfig, opts: { expectedVersion?: number; context: VerifiedCallerContext | HostSubsystemContext }): Promise<Outcome<{ config: PublicPresentationConfig; durabilityReceipt: DurabilityReceipt }>>;
  putAsset(input: ContentAssetWriteRequest, context: VerifiedCallerContext | HostSubsystemContext): Promise<Outcome<{ metadata: ContentAssetMetadata; contentDigest: string; durabilityReceipt: DurabilityReceipt }>>;
  readAsset(unitId: string, assetPath: string, context: VerifiedCallerContext | HostSubsystemContext): Promise<Outcome<{ metadata: ContentAssetMetadata; bytes: Uint8Array }>>;
  listAssets(unitId: string, query: { cursor?: string; limit?: number } | undefined, context: VerifiedCallerContext | HostSubsystemContext): Promise<Outcome<{ items: ContentAssetMetadata[]; nextCursor?: string; complete: boolean }>>;
  withdrawAsset(unitId: string, assetPath: string, opts: { expectedVersion?: number; context: VerifiedCallerContext | HostSubsystemContext }): Promise<Outcome<{ metadata: ContentAssetMetadata; durabilityReceipt: DurabilityReceipt }>>;
}
```

```ts
// Signed bundles (D-38 follow-up; Ed25519 closed phase 1; operator-held private keys outside Provident-Node)
export function validateBundleSignatureAlgorithm(input: unknown): Outcome<'ed25519'>;
export function validateSignedBundleManifest(input: unknown): Outcome<SignedBundleManifest>;
export function validateBundleTrustRecord(input: unknown): Outcome<BundleTrustRecord>;        // public keys only, Ed25519, state/validity
export function validateBundleInstallRecord(input: unknown): Outcome<BundleInstallRecord>;
export function validateBundleTrustStore(input: unknown): Outcome<{ schemaVersion: 1; records: BundleTrustRecord[] }>; // provident-bundle-trust.json
export function computeBundleAssemblyDigest(input: { bundleId: string; appNamespace: string; manifestDigest: string; artifactDigests: string[]; ownedModules: string[] }): Outcome<{ algorithm: 'sha256'; digest: string }>;
export interface BundleTrustPort { lookupPublisherKey(publisherKeyId: string, appNamespace: string): Promise<Outcome<BundleTrustRecord>>; listTrustRecords(): Promise<Outcome<{ records: BundleTrustRecord[]; revision: number; digest: string }>>; }
// Refusals: bundle-malformed, bundle-limit-refused, bundle-signature-invalid, bundle-publisher-untrusted,
// bundle-digest-mismatch, bundle-namespace-refused, bundle-assembly-mismatch, bundle-version-conflict, bundle-install-refused.
```

```ts
// Host bridge (D-39 follow-up; wire shapes pinned without schemaVersion; phase 1 live-or-fail; no cache/key lifecycle fields)
export function validateBridgeTarget(input: unknown): Outcome<BridgeTarget>;       // kind: 'provident-app' | 'local-web-app'
export function validateBridgeStatus(input: unknown): Outcome<BridgeStatus>;       // rejects schemaVersion; state includes offline-caching wire enum but phase 1 unreachable
export function validateBridgeConfigRecord(input: unknown): Outcome<BridgeConfigRecord>; // config record has schemaVersion; vault refs only, no key lifecycle
export function validateBridgeStateTransition(from: BridgeStatus['state'], to: BridgeStatus['state']): Outcome<{ from: BridgeStatus['state']; to: BridgeStatus['state'] }>; // offline-caching refuses bridge-cache-unsupported
export interface BridgePort {
  getStatus(bridgeId?: string, target?: BridgeTarget): Promise<Outcome<BridgeStatus>>;
  connect(target: BridgeTarget): Promise<Outcome<BridgeStatus>>;
  disconnect(bridgeId: string): Promise<Outcome<BridgeStatus>>;
  getStaticAddress(bridgeId: string): Promise<Outcome<{ bridgeId: string; staticAddress: string; provisioned: boolean }>>;
  getPhase1CacheStatus(bridgeId: string): Promise<Outcome<never>>; // bridge-cache-unsupported
}
// Refusals: bridge-target-invalid, bridge-target-unknown, bridge-id-unknown, bridge-state-refused,
// bridge-connect-failed, bridge-auth-failed, bridge-static-address-unavailable, bridge-cache-unsupported.
```

```ts
// Tool exposure metadata and operator admin route/panel registry (D-40 follow-up)
export function validateToolExposureMetadata(input: unknown): Outcome<ToolExposureMetadata>;
export function resolveToolExposureDefaults(input: unknown, toolName: string, moduleName?: string): Outcome<ToolExposureMetadata>; // mcpExposed:true/guiOnly:false/adminOnly:false defaults; tool-exposure-conflict
export function filterMcpExposedTools(tools: readonly ToolExposureMetadata[]): Outcome<ToolExposureMetadata[]>; // omits non-exposed from tools/list
export function resolveMcpDirectCall(tools: readonly ToolExposureMetadata[], toolName: string): Outcome<ToolExposureMetadata>; // any non-exposed/unknown tool -> tool-unknown
export function validateAdminRouteRegistration(input: unknown): Outcome<AdminRouteRegistration>;  // surface 'operator'; operator-origin HTTP only; not RPC census
export function validateAdminPanelRegistration(input: unknown): Outcome<AdminPanelRegistration>;
export function validateAdminRegistrationSet(routes: readonly AdminRouteRegistration[], panels: readonly AdminPanelRegistration[]): Outcome<{ routes: AdminRouteRegistration[]; panels: AdminPanelRegistration[] }>;
export interface AdminRoutePanelPort {
  registerRoute(route: AdminRouteRegistration): Promise<Outcome<{ registered: boolean; routeId: string }>>;
  unregisterRoute(routeId: string, moduleName: string): Promise<Outcome<{ unregistered: boolean }>>;
  registerPanel(panel: AdminPanelRegistration): Promise<Outcome<{ registered: boolean; panelId: string }>>;
  unregisterPanel(panelId: string, moduleName: string): Promise<Outcome<{ unregistered: boolean }>>;
  listRegistrations(): Promise<Outcome<{ routes: AdminRouteRegistration[]; panels: AdminPanelRegistration[] }>>;
  resolveRoute(path: string, method: string): Promise<Outcome<{ route: AdminRouteRegistration; panel?: AdminPanelRegistration }>>;
  renderPanel(panelId: string, context: AdminOriginSessionBinding): Promise<Outcome<{ panel: AdminPanelRegistration; content: SanitizedPanelContent }>>;
}
// Refusals: tool-metadata-malformed, tool-exposure-conflict, tool-unknown, admin-route-invalid, admin-route-collision,
// admin-route-unknown, admin-panel-invalid, admin-panel-unknown, panel-unreachable, admin-origin-required,
// admin-forbidden, admin-auth-required, admin-required, re-auth-required, csrf-refused.
```

- **Sanitizer/CSS grammar reuse:** `createPublicProjection` and `validatePublicStylesheet` reuse the existing shared render sanitizer/URL/CSS grammar rules (`RenderNodeDescriptor`/render refusals `render-content-refused`/`render-style-refused`/`render-url-refused`) and never accept raw HTML, inline handlers, unsafe URLs, `eval`/`new Function`, or external CSS; public projection adds the no-four-zone/no-operator-DOM/minimal-presentation constraints and public CSP/cache headers (`public-presentation-refused` on invalid presentation).
- **Extended provider ports:** `ModuleArtifactPersistencePort` gains bundle `stageBundle`/`commitBundle`/`readBundle`/`listBundles`/`disableBundle`/`quarantineBundle` operations (verified bundle path `module-artifacts/bundles/<appNamespace>/<bundleId>/`, `BundleInstallRecord`, assembly identity, quarantine); `ControlPolicyPersistencePort` kind union adds `bundle-trust` mapped to `provident-bundle-trust.json` (public keys only); `ReconstructionPort`/`FileAccessEventPort` consumers include `content-store`; no TLS provider port; `BridgePort` is implemented by `host-runtime` and injected into `mcp-surface` (D-10 composition-root note; consumers import only shared types; no source back-edge/cycle).
- **Factories and no-mutation invariant:** every validator/factory is pure; malformed input returns canonical `Outcome` refusal with no partial result, no input/prototype/table mutation, no throw/unhandled rejection. `createPublicViewerContext`/`createGuestReadOnlyAuthority` produce branded public-viewer values only from validated guest/authenticated-viewer inputs and never grant closed-union authority arms.

## 5. Error/refusal/logging contract

- **Validation order (pure, fail closed):** exact-key/required shape → type/range/bounds/depth → prototype/edge-value safety → semantic/cross-field/binding checks → canonical refusal construction. Validation never mutates input objects, prototypes, frozen tables, or caller state; outputs are new values.
- **Validation order for extension contracts (D-33…D-40):** exact-key/required shape → type/range/limits (`public.*`/`guest.*`/`tls.*`/`bundle.*`/`bridge.*`/`admin.*`/`contentStore.*`) → plain-JSON/prototype/secret-ref safety (never inline keys/certs/tokens/guest secrets in config/status/records) → semantic/cross-field checks (public host distinct from app/operator; reserved public route/slug; trusted-proxy peer allowlist + forwarded HTTPS proto; guest outside closed authority unions/in-memory only; bundle Ed25519 public-key-only/namespace/assembly; bridge no `schemaVersion` wire/no phase-1 cache/`offline-caching` refused; tool-exposure defaults/contradictions; admin operator-origin surface/collisions/limits) → canonical refusal construction. No mutation/throw on refusal.
- **Refusal shape:** always canonical `{status:'refused', reason, subject, message, details?}`. `subject` identifies the affected module/field/record/handle/root (logical, never raw host path); `message` is printable, bounded, redacted; `details` only allowlisted flat `JsonScalar` fields. Secret-like/unknown escape-arm fields are dropped. Extension refusals use only canonical names (`public-route-reserved`/`public-slug-refused`/`public-presentation-refused`/`public-surface-unavailable`, `render-content-refused`/`render-style-refused`/`render-url-refused`, `tls-required`/`tls-certificate-unavailable`/`tls-domain-conflict`/`tls-acme-failed`/`trusted-proxy-refused`/`host-origin-refused`/`host-origin-required`, `guest-session-invalid`/`guest-session-expired`/`guest-session-revoked`/`guest-session-refused`/`guest-authority-forbidden`, `content-store-malformed`/`content-store-unknown`/`content-store-unavailable`/`content-store-withdrawn`/`content-store-path-refused`/`content-store-body-refused`/`content-store-limit-refused`/`content-store-type-refused`/`content-store-failed`/`content-store-version-conflict`, `bundle-malformed`/`bundle-limit-refused`/`bundle-signature-invalid`/`bundle-publisher-untrusted`/`bundle-digest-mismatch`/`bundle-namespace-refused`/`bundle-assembly-mismatch`/`bundle-version-conflict`/`bundle-install-refused`, `bridge-target-invalid`/`bridge-target-unknown`/`bridge-id-unknown`/`bridge-state-refused`/`bridge-connect-failed`/`bridge-auth-failed`/`bridge-static-address-unavailable`/`bridge-cache-unsupported`, `tool-metadata-malformed`/`tool-exposure-conflict`/`tool-unknown`, `admin-route-invalid`/`admin-route-collision`/`admin-route-unknown`/`admin-panel-invalid`/`admin-panel-unknown`/`panel-unreachable`/`admin-origin-required`/`admin-forbidden`/`admin-auth-required`/`admin-required`/`re-auth-required`/`csrf-refused`).
- **Logging record contract:** `shared-contracts` performs no I/O and emits no sink logs; it defines `LogRecord` and pure `createRefusalLogRecord`. A refusal log record carries `level` (`warn` for boundary/client input refusals, `error` for malformed internal/config/schema inputs), `subsystem` (`shared-contracts` or the consuming subsystem fixture), `event`, `operation`, `refusal`, `correlationId`/`requestId`, `subject`, `field`, and a redacted allowlisted `detail`.
- **Redaction:** never include raw secrets, tokens, cookies, CSRF values, capability material, raw host paths, request bodies, or client stack traces in refusals/log records/messages/details. `formatRefusal` strips control/newline/ANSI characters, bounds length using shared `log.maxMessageBytes` / `log.maxLineBytes` conventions, and falls back to `unknown-refusal` for unknown shapes without echoing fields.
- **No uncaught errors:** validators return `Outcome` refusals; malformed input, missing/extra keys, wrong types, edge values, bounds overflow, wrong authority/binding/origin and wrong state never throw or produce unhandled rejections.

### Happy path vs malformed/invalid behavior and AV mapping

- **Happy path:** well-formed plain JSON/schema/canonical inputs produce `{status:'answered', value}` with frozen/immutable outputs, canonical names, and no logs emitted by shared code.
- **Malformed/invalid path:** any shape/type/missing/extra/edge/bound/authority/origin/state violation returns a canonical refusal before any state change; host-side callers log one structured refusal record and do not mutate state.
- **Relevant global vectors:** `AV-13`, `AV-14`, `AV-33`, `AV-42`, `AV-46`, `AV-48` (primary); supporting schema/authority boundaries `AV-04`, `AV-06`, `AV-07`, `AV-19`, `AV-21`, `AV-28`, `AV-29`, `AV-35`; extension surfaces additionally map to existing `AV-01`, `AV-02`, `AV-11`, `AV-12`, `AV-15`, `AV-16`, `AV-26`, `AV-43` (public origin/TLS/proxy, guest/cookie isolation, admin origin, MCP tool exposure, content/bundle path jail, public projection XSS/CSP, vault secret refs, guest logout/rotation invalidation). No new global `AV-xx` IDs are invented. Local vector rows and tests are in [`attack-surface.md`](./attack-surface.md) and [`unit-tests.md`](./unit-tests.md).

## 6. State transitions and invariants

- `shared-contracts` is stateless: no mutable module singletons, no clocks, no randomness, no filesystem/network access. The only mutable-looking operation is clone/merge/repair on an input value, which always returns a new value and never mutates inputs.
- `Outcome` invariant: answered values are plain JSON-safe or branded handles; refusals always use a canonical reason from `REFUSAL_REASONS`; `details` keys/values are allowlisted scalars.
- Canonical census invariant: refusal union is duplicate-free, aliases never emitted, non-refusal gate/error identifiers never emitted as `Refusal.reason`, retired tokens absent, cookie/limit/port/fault/profile-layout names match canonical JSON exactly (including Wave-0 `provident_guest_session`, new records/ports/ProfileLayout entries/fault points and `public.*`/`guest.*`/`tls.*`/`bundle.*`/`bridge.*`/`admin.*`/`contentStore.*` limits).
- Extension invariants: public surface host-owned/distinct host/listener and sanitized server-rendered projection without four-zone/operator DOM; `tls:true` without a real TLS listener refuses `tls-required`; trusted-proxy policy requires peer allowlist + forwarded HTTPS proto; guest sessions in-memory only, read-only public-projection scoped, outside closed `DoorAuthority`/`CallerClass`; `MainHalfCtx` exactly 11 keys by D-24 amendment (`content` door); `content-store` owns `content/` and `StoragePort` stays text-only; Ed25519 bundles with public-only trust store/operator-held private keys/namespace+assembly identity; bridge wire shapes have no `schemaVersion`, no phase-1 cache storage/limits/key lifecycle fields; tool-exposure defaults/contradiction/filtering; admin route/panel registry separate from RPC census and operator-origin only (cookie+CSRF+fresh re-auth+audit, never app-origin).
