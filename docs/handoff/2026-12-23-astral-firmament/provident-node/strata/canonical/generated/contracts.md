<!-- GENERATED FILE: run `node strata/tools/docs-generate.mjs`; do not edit by hand. -->
# Generated canonical contract census

Canonical source digest: `780a0e308adaa9fb`

## Cookies

| Cookie | Origin | Attributes |
|---|---|---|
| `provident_operator_admin` | operator | HttpOnly=true; SameSite=Strict; Secure=under TLS; Path=/; Domain=absent |
| `provident_app_session` | app | HttpOnly=true; SameSite=Lax; Secure=under TLS; Path=/; Domain=absent |
| `provident_bootstrap` | app | HttpOnly=true; SameSite=Lax; Secure=under TLS; Path=/; Domain=absent; MaxAge=floor(auth.bootstrapTokenTtlMs/1000) |
| `provident_auth_state` | app | HttpOnly=true; SameSite=Lax; Secure=under TLS; Path=/auth; Domain=absent; MaxAge=floor(auth.preAuthStateTtlMs/1000) |
| `provident_guest_session` | public | HttpOnly=true; SameSite=Lax; Secure=under TLS; Path=/; Domain=absent; MaxAge=floor(guest.sessionTtlMs/1000) |

## Core record field sets

| Record | Required fields | Optional fields |
|---|---|---|
| `FileAccessEvent` | `schemaVersion`, `eventId`, `phase`, `outcome`, `origin`, `ownerAuthorityId`, `source`, `operation`, `root` | `sequence`, `turnId`, `mutationId`, `moduleName`, `callerClass`, `contextProvenance`, `contextProvenanceDetail`, `tabGeneration`, `leaseGeneration`, `activationId`, `activationGeneration`, `moduleCapId`, `verifiedModuleHandle`, `ownerGeneration`, `routeStoreAuthority`, `principal`, `authority`, `requestId`, `adminAuthorityRef`, `relativePath`, `resourceRef`, `grantId`, `transferId`, `contentDigest`, `contentBytes`, `prevDigest`, `tempRef`, `refusalReason`, `at` |
| `HostSubsystemContext` | `schemaVersion`, `origin`, `contextProvenance`, `callerClass` | `principal`, `authority`, `requestId`, `idempotencyKey`, `abort`, `ownerGeneration`, `leaseGeneration`, `routeStoreAuthority`, `contextProvenanceDetail`, `allowedRoots`, `allowedScopes`, `tabGeneration` |
| `AuthPreAuthState` | `schemaVersion`, `stateId`, `publicStateHash`, `cookieSecretHash`, `verifierHash`, `codeChallenge`, `codeChallengeHash`, `browserSessionRef`, `browserSessionKey`, `returnPath`, `targetOrigin`, `createdAt`, `expiresAt`, `state`, `version` | `consumedAt`, `revokedAt` |
| `AuthHandoffCode` | `schemaVersion`, `codeId`, `codeHash`, `principal`, `browserSessionRef`, `stateId`, `publicStateHash`, `codeChallengeHash`, `targetOrigin`, `returnPath`, `expiry`, `issuedAt`, `singleUse`, `state`, `version` | `consumedAt`, `revokedAt` |
| `BootstrapJoinTicketRecord` | `schemaVersion`, `ticketId`, `ticketTokenHash`, `reservationId`, `requestId`, `principal`, `sessionId`, `browserSessionKey`, `target`, `template`, `issuedAt`, `expiresAt`, `state`, `version`, `allowedTabId` | `consumedAt`, `revokedAt` |
| `ReservationRecord` | `schemaVersion`, `reservationId`, `requestId`, `principal`, `sessionId`, `browserSessionKey`, `target`, `template`, `state`, `createdAt`, `updatedAt`, `expiresAt`, `version`, `allowedTabId` | `ticketId`, `tokenId`, `refusal`, `revokedAt` |
| `BootstrapSessionToken` | `schemaVersion`, `tokenId`, `tokenHash`, `principal`, `sessionId`, `reservationId`, `requestId`, `browserSessionKey`, `target`, `template`, `expiry`, `allowedTabId`, `issuedAt`, `singleUse`, `state`, `version` | `consumedAt`, `revokedAt` |
| `JoinAttempt` | `schemaVersion`, `attemptId`, `reservationId`, `requestId`, `tokenId`, `browserSessionKey`, `phase`, `deadlineAt`, `createdAt`, `updatedAt`, `version` | `tabId`, `refusal` |
| `ReservationOutcome` | `schemaVersion`, `reservationId`, `requestId`, `browserSessionKey`, `state`, `membershipState`, `expiresAt`, `updatedAt`, `version` | `tabId`, `tabGeneration`, `attachmentGeneration`, `capRefs`, `refusal` |
| `ResumeTicket` | `schemaVersion`, `ticketId`, `ticketTokenHash`, `principal`, `sessionId`, `browserSessionKey`, `tabId`, `tabGeneration`, `issuedAt`, `expiresAt`, `singleUse`, `state`, `version` | `attachmentGeneration`, `consumedAt`, `revokedAt` |
| `GuestSession` | `schemaVersion`, `guestSessionId`, `authorityClass`, `tokenHash`, `publicHost`, `createdAt`, `expiresAt`, `lastSeenAt`, `state`, `version` | `rotatedFromTokenHash`, `rotatedAt`, `revokedAt`, `ipHash`, `requestId` |
| `HostedUnitMetadata` | `schemaVersion`, `unitId`, `slug`, `title`, `state`, `revision`, `contentHash`, `sourceTool`, `updatedAt`, `version` | `presentationRef`, `publishedAt`, `deletedAt`, `publicHost`, `sourceModule` |
| `ContentAssetMetadata` | `schemaVersion`, `assetId`, `unitId`, `unitSlug`, `assetPath`, `contentType`, `sizeBytes`, `contentDigest`, `state`, `createdAt`, `updatedAt`, `version` | `visibility`, `cacheControl`, `sourceModule`, `ownerAuthorityId`, `unitRevision`, `requestId`, `quarantineRef` |
| `PublicPresentationConfig` | `schemaVersion`, `unitId`, `mode`, `version`, `updatedAt` | `themeTokens`, `layoutRef`, `allowedNodeKinds`, `sanitizerGrammarVersion`, `updatedBy` |
| `SignedBundleManifest` | `schemaVersion`, `bundleId`, `appNamespace`, `version`, `publisherKeyId`, `signatureAlgorithm`, `signature`, `manifestDigest`, `artifactDigests`, `ownedModules` | `issuedAt`, `description`, `assemblyDigest`, `minHostVersion`, `bundleFileCount` |
| `BundleTrustRecord` | `schemaVersion`, `publisherKeyId`, `algorithm`, `publicKey`, `publicKeyFormat`, `state`, `addedAt`, `addedBy`, `version` | `label`, `appNamespaces`, `notBefore`, `notAfter`, `revokedAt`, `revokedBy`, `reason` |
| `BundleInstallRecord` | `schemaVersion`, `bundleId`, `appNamespace`, `manifestDigest`, `artifactDigests`, `publisherKeyId`, `assemblyDigest`, `verifiedAt`, `state`, `version` | `installedAt`, `disabledAt`, `revokedAt`, `refusal`, `commitRef` |
| `BridgeTarget` | `targetId`, `kind` | `label` |
| `BridgeStatus` | `bridgeId`, `state`, `target`, `encryptedSession` | `staticAddress` |
| `BridgeConfigRecord` | `schemaVersion`, `bridgeId`, `target`, `remoteEndpoint`, `clientCertSecretRef`, `enabled`, `version` | `caCertificateSecretRef`, `label`, `updatedAt`, `updatedBy`, `encryptedSessionDisabled` |
| `ToolExposureMetadata` | `schemaVersion`, `toolName`, `mcpExposed`, `guiOnly`, `adminOnly` | `moduleName`, `group`, `scope`, `description`, `inputSchemaRef`, `invocationSource` |
| `AdminRouteRegistration` | `schemaVersion`, `routeId`, `moduleName`, `path`, `methods`, `surface`, `reauthRequired`, `version` | `panelId`, `label`, `requiredRoles`, `requiredScopes`, `auditCategory`, `description`, `enabled` |
| `AdminPanelRegistration` | `schemaVersion`, `panelId`, `routeId`, `moduleName`, `title`, `surface`, `reauthRequired`, `version` | `order`, `description`, `requiredRoles`, `requiredScopes`, `entryRef`, `refreshMs` |

## Provider-port catalog

| Port | Implementer | Consumers |
|---|---|---|
| `StorePort` | `profile-store` | `module-channel`, `realm-store-records`, `mcp-surface` |
| `AuthPort` | `security-auth` | `browser-shell-ui`, `mcp-surface`, `realm-channel`, `module-system`, `module-channel`, `event-journal`, `module-dialogues`, `module-services` |
| `AuthDeliveryPort` | `security-auth` | `realm-channel`, `browser-shell-ui`, `module-system`, `module-dialogues` |
| `SecurityAuthPort` | `security-auth` | `event-journal`, `realm-channel`, `mcp-surface`, `module-dialogues`, `module-services`, `host-runtime`, `module-system`, `module-channel`, `browser-shell-ui` |
| `JournalPort` | `event-journal` | `realm-channel`, `mcp-surface`, `module-channel` |
| `ChannelPort` | `realm-channel` | `event-journal`, `module-channel`, `mcp-surface`, `browser-shell-ui`, `realm-store-records` |
| `ModulePort` | `module-system` | `realm-channel`, `module-channel`, `mcp-surface`, `module-services`, `module-dialogues` |
| `StoragePort` | `module-storage` | `module-channel`, `module-system` |
| `DialoguesPort` | `module-dialogues` | `module-channel`, `realm-channel`, `host-runtime` |
| `BrowserDialogueAdapterPort` | `browser-shell-ui` | `realm-runtime` |
| `ServicePort` | `module-services` | `module-system`, `browser-shell-ui` |
| `McpPort` | `mcp-surface` | `host-runtime`, `oracle-harness` |
| `RealmPersistencePort` | `realm-store-records` | `realm-channel`, `realm-runtime` |
| `RealmPersistenceHostAdapter` | `profile-store` | `realm-store-records` |
| `ReconstructionPort` | `profile-store` | `host-runtime`, `event-journal`, `module-system`, `content-store` |
| `FileAccessEventPort` | `profile-store` | `security-auth`, `operator-settings`, `vault`, `audit`, `module-storage`, `module-dialogues`, `file-adapter`, `realm-persistence`, `host-subsystem`, `content-store` |
| `ControlPolicyPersistencePort` | `profile-store` | `module-dialogues`, `module-services`, `security-auth` |
| `ShellAdapterPort` | `browser-shell-ui` | `realm-runtime` |
| `BaselineConsumerPort` | `oracle-harness` | `packaging` |
| `ModuleArtifactPersistencePort` | `profile-store` | `module-system` |
| `ModuleStateProviderPort` | `profile-store` | `security-auth` |
| `BootstrapAuthorityPort` | `security-auth` | `realm-channel`, `host-runtime` |
| `BootstrapStatePersistencePort` | `profile-store` | `security-auth` |
| `RealmRuntimeDeliveryPort` | `realm-runtime` | `module-channel` |
| `PublicContentProviderPort` | `module-system` | `host-runtime` |
| `ContentAssetStorePort` | `content-store` | `host-runtime`, `module-system` |
| `BridgePort` | `host-runtime` | `mcp-surface` |
| `AdminRoutePanelPort` | `security-auth` | `module-system`, `browser-shell-ui`, `host-runtime` |
| `BundleTrustPort` | `security-auth` | `module-system` |

## Profile layout

- `profileRoot`: profile root; userDataRoot is canonical alias
- `provident-profile.json`
- `provident-profile.lock`
- `provident-profile.lock.steal`
- `provident-profile.lock.corrupt.<timestamp>`
- `provident-security.json`
- `provident-limits.json`
- `provident-dialogues.json`
- `provident-services.json`
- `provident-service-supervisor.json`
- `provident-module-state.json`
- `auth/`
- `operator/`
- `journal/`
- `store/`
- `store/wal/`
- `store/checkpoints/`
- `store/file-access/`
- `store/quarantine/`
- `realm/tabs/`
- `realm/view/`
- `realm/tiles/`
- `realm/code/`
- `module-artifacts/`
- `modules/<module>/<name>/`
- `.tmp/dialogues/<activationId>/<grantId>/`
- `bootstrap/`
- `bootstrap/tickets/`
- `bootstrap/reservations/`
- `bootstrap/tokens/`
- `bootstrap/join-attempts/`
- `bootstrap/outcomes/`
- `bootstrap/auth-pre-auth/`
- `bootstrap/auth-handoff/`
- `bootstrap/resume-tickets/`
- `bootstrap/expiry-index/`
- `bootstrap/quarantine/`
- `content/`
- `content/units/`
- `content/assets/`
- `content/presentation/`
- `content/quarantine/`
- `module-artifacts/bundles/`
- `module-artifacts/bundles/<appNamespace>/<bundleId>/`
- `module-artifacts/quarantine/`
- `provident-tls.json`
- `provident-bundle-trust.json`
- `tls/`
- `tls/domains/`
- `tls/acme/`
- `tls/quarantine/`

## FaultPointId enum

`admin.before-panel-register`, `admin.before-panel-render`, `admin.before-route-dispatch`, `admin.before-route-register`, `auth.before-bootstrap-cleanup`, `auth.before-bootstrap-ticket-consume`, `auth.before-bootstrap-token-consume`, `auth.before-bootstrap-token-issue`, `auth.before-guest-session-issue`, `auth.before-guest-session-revoke`, `auth.before-guest-session-rotate`, `auth.before-join-attempt-commit`, `auth.before-reservation-outcome`, `bridge.after-connect`, `bridge.after-disconnect`, `bridge.after-state-transition`, `bridge.before-connect`, `bridge.before-disconnect`, `bridge.before-state-transition`, `bundle.after-artifact-write`, `bundle.after-verify-before-commit`, `bundle.before-artifact-write`, `bundle.before-verify`, `channel.after-handshake-before-attach`, `channel.after-lease-record`, `channel.after-page-turn-started`, `channel.before-handshake`, `channel.before-membership-op`, `channel.before-page-turn-dispatch`, `channel.before-tab-ack`, `content.after-asset-commit`, `content.before-asset-commit`, `content.before-quarantine-rename`, `dialogue.before-committed`, `dialogue.before-fsync`, `dialogue.before-rename`, `dialogue.before-serve`, `host.before-ready`, `host.before-shutdown-hook:auth`, `host.before-shutdown-hook:bridge`, `host.before-shutdown-hook:drain`, `host.before-shutdown-hook:journal`, `host.before-shutdown-hook:lock`, `host.before-shutdown-hook:services`, `host.before-shutdown-hook:store`, `host.before-shutdown-hook:tls`, `host.before-shutdown-hook:transport`, `hosting.before-response`, `journal.after-candidate-write`, `journal.after-floor-commit-before-gc`, `journal.after-fsync-before-ack`, `journal.before-candidate-write`, `journal.before-commit-record`, `journal.before-floor-commit`, `journal.during-gc`, `journal.mid-segment-rotation`, `module.after-artifact-write`, `module.after-commit-pointer`, `module.after-frame-emit`, `module.after-gc`, `module.after-intent-write`, `module.before-artifact-write`, `module.before-commit-pointer`, `module.before-frame-emit`, `module.before-gc`, `module.before-intent-write`, `module.during-artifact-write`, `module.during-commit-pointer`, `module.during-frame-emit`, `module.during-gc`, `module.during-intent-write`, `profile.after-checkpoint-rename-before-wal-gc`, `profile.after-wal-fsync-before-apply`, `profile.before-checkpoint-rename`, `profile.before-quarantine-rename`, `profile.before-wal-fsync`, `public.after-projection-render`, `public.before-asset-serve`, `public.before-projection-render`, `service.before-spawn`, `storage.after-commit-mark`, `storage.after-dir-fsync`, `storage.after-open`, `storage.after-parent-symlink-swap`, `storage.after-rename`, `storage.after-reparent-check`, `storage.after-temp-close`, `storage.after-temp-create`, `storage.after-temp-fsync`, `storage.after-temp-write`, `storage.before-commit-mark`, `storage.before-dir-fsync`, `storage.before-parent-symlink-swap`, `storage.before-rename`, `storage.before-reparent-check`, `storage.before-temp-close`, `storage.before-temp-create`, `storage.before-temp-fsync`, `storage.before-temp-write`, `tls.after-acme-order`, `tls.before-acme-order`, `tls.before-cert-activate`, `tls.before-sni-swap`

## Retired tokens (not canonical; only permitted in explicit negative lint contexts)

- `provident_bootstrap_session` → provident_bootstrap
- `AuthPreAuthPersistencePort` → BootstrapStatePersistencePort
- `DeliveryRepaintPort` → RealmRuntimeDeliveryPort
- `consumeAuthHandoffAndPreAuthState` → commitAuthHandoffConsume
- `stateVerifierHash` → codeChallengeHash/cookieSecretHash binding
- `candidate-abandoned` → journal-resync-required
- `idempotency-evoked` → idempotency-evicted
- `dialogue.listingMaxEntries` → dialogue.maxListingEntries
- `pluginAssets` → removed from BrowserAssetManifest
- `open({mode?})` → module open() takes no mode

## Canonical refusals

Count: 408

`activation-not-committed`, `admin-auth-required`, `admin-forbidden`, `admin-origin-required`, `admin-panel-invalid`, `admin-panel-unknown`, `admin-required`, `admin-route-collision`, `admin-route-invalid`, `admin-route-unknown`, `app-modules-malformed`, `app-version-refused`, `asset-root-missing`, `auth-required`, `authority-required`, `boot-auth-required`, `boot-runtime-unavailable`, `bridge-auth-failed`, `bridge-cache-unsupported`, `bridge-connect-failed`, `bridge-id-unknown`, `bridge-state-refused`, `bridge-static-address-unavailable`, `bridge-target-invalid`, `bridge-target-unknown`, `browser-branding-metadata-refused`, `browser-branding-url-refused`, `bundle-assembly-mismatch`, `bundle-digest-mismatch`, `bundle-install-refused`, `bundle-limit-refused`, `bundle-malformed`, `bundle-namespace-refused`, `bundle-publisher-untrusted`, `bundle-signature-invalid`, `bundle-version-conflict`, `call-foreign`, `call-unknown`, `capabilities-malformed`, `capability-denied`, `capability-gesture-required`, `capability-output-refused`, `capability-unsupported`, `channel-backpressure`, `channel-bootstrap-ticket-expired`, `channel-bootstrap-ticket-invalid`, `channel-bootstrap-ticket-replayed`, `channel-bootstrap-token-expired`, `channel-bootstrap-token-invalid`, `channel-bootstrap-token-replayed`, `channel-busy`, `channel-caller-forbidden`, `channel-cancelled`, `channel-capability-cross-tab`, `channel-capability-invalid`, `channel-capability-mismatch`, `channel-capability-replayed`, `channel-capability-required`, `channel-csrf-refused`, `channel-dialogue-transfer-conflict`, `channel-draining`, `channel-fenced`, `channel-fenced-stale-generation`, `channel-floor-digest-mismatch`, `channel-floor-sync-failed`, `channel-floor-version-unsupported`, `channel-forbidden`, `channel-idempotency-conflict`, `channel-lease-expired`, `channel-method-forbidden`, `channel-method-unknown`, `channel-module-limit-refused`, `channel-module-rate-limited`, `channel-origin-refused`, `channel-outcome-unknown`, `channel-payload-invalid`, `channel-payload-oversize`, `channel-pending-limit`, `channel-pending-sync`, `channel-prompt-busy`, `channel-prompt-timeout`, `channel-protocol-version`, `channel-rate-limited`, `channel-reload-ticket-expired`, `channel-reload-ticket-invalid`, `channel-reload-ticket-replayed`, `channel-replay-limit`, `channel-resync-required`, `channel-session-forbidden`, `channel-session-unknown`, `channel-status-forbidden`, `channel-stream-limit`, `channel-sync-failed`, `channel-tab-cap-in-use`, `channel-tab-cap-invalid`, `channel-tab-cap-mismatch`, `channel-tab-cap-replayed`, `channel-tab-detached`, `channel-tab-removed`, `channel-tab-unknown`, `channel-takeover-refused`, `channel-tenant-mismatch`, `channel-timeout`, `channel-transport-lost`, `channel-unauthorized`, `channel-waiter-limit`, `channel-ws-nonce-invalid`, `channel-ws-nonce-replayed`, `checkpoint-failed`, `client-action-collision`, `client-action-foreign`, `client-action-unknown`, `client-origin-forbidden`, `client-registration-refused`, `clipboard-once-unavailable`, `config-invalid`, `constraint-foreign`, `constraint-id-refused`, `content-store-body-refused`, `content-store-failed`, `content-store-limit-refused`, `content-store-malformed`, `content-store-path-refused`, `content-store-type-refused`, `content-store-unavailable`, `content-store-unknown`, `content-store-version-conflict`, `content-store-withdrawn`, `contract-version-refused`, `csrf-refused`, `data-host-unknown`, `declaration-overstated`, `declaration-undeclared`, `declared-tier`, `dependency-cycle`, `dependency-unsatisfied`, `descriptor-expired`, `descriptor-invalid`, `descriptor-unauthorized`, `dialogue-body-refused`, `dialogue-failed`, `dialogue-grant-expired`, `dialogue-grant-invalid`, `dialogue-kind-refused`, `dialogue-limit-refused`, `dialogue-malformed`, `dialogue-mode-refused`, `dialogue-path-refused`, `dialogue-pick-busy`, `dialogue-pick-invalid`, `dialogue-pick-stale`, `dialogue-pick-unauthorized`, `dialogue-transfer-refused`, `dialogue-unavailable`, `dialogue-unknown`, `dialogue-withdrawn`, `dispatch-retry-exhausted`, `dispatch-target-missing`, `event-payload-refused`, `event-reserved-name`, `event-source-forbidden`, `event-subscription-undeclared`, `eviction-refused`, `file-access-limit-refused`, `file-access-source-forbidden`, `floor-required`, `floor-sync-pending`, `follower-read-only`, `forbidden`, `foreign-address`, `foreign-namespace`, `foundation-tool`, `guest-authority-forbidden`, `guest-session-expired`, `guest-session-invalid`, `guest-session-refused`, `guest-session-revoked`, `handler-threw`, `hook-timeout`, `host-api-token`, `host-invocation-invalid`, `host-invocation-missing`, `host-origin-refused`, `host-origin-required`, `idempotency-evicted`, `idempotency-expired`, `invalid-credentials`, `journal-ack-capability-invalid`, `journal-ack-generation-mismatch`, `journal-ack-stale`, `journal-ack-unknown-participant`, `journal-authority-forbidden`, `journal-candidate-exists`, `journal-candidate-not-found`, `journal-closed`, `journal-commit-in-progress`, `journal-commit-not-authorized`, `journal-control-state-invalid`, `journal-cursor-invalid`, `journal-cut-unsafe-pending`, `journal-entry-oversize`, `journal-file-access-foreign`, `journal-floor-digest-mismatch`, `journal-floor-oversize`, `journal-floor-required`, `journal-floor-unknown`, `journal-floor-version-unsupported`, `journal-idempotency-conflict`, `journal-invalid-event`, `journal-outcome-unknown`, `journal-recovery-conflict`, `journal-replay-limit`, `journal-resync-required`, `journal-secret-refused`, `journal-session-id-invalid`, `journal-status-forbidden`, `journal-storage-failed`, `journal-stream-limit`, `journal-waiter-limit`, `listeners-malformed`, `manifest-malformed`, `mcp-browser-origin-refused`, `menu-item-refused`, `menu-role-refused`, `menu-role-unknown`, `module-activation-stale`, `module-cap-cross-tab`, `module-cap-expired`, `module-cap-invalid`, `module-cap-mismatch`, `module-cap-missing`, `module-cap-replayed`, `module-cap-revoked`, `module-channel-limit-refused`, `module-channel-rate-limited`, `module-compile-failed`, `module-compile-unavailable`, `module-not-found`, `oidc-claim-refused`, `oidc-state-mismatch`, `origin-spoof-forbidden`, `owner-unavailable`, `panel-unreachable`, `path-refused`, `pending-control-limit-refused`, `pending-result-expired`, `pending-result-refused`, `persistence-caller-forbidden`, `persistence-corrupt`, `persistence-fenced`, `persistence-foreign-root`, `persistence-mutation-forbidden`, `persistence-path-refused`, `persistence-read-failed`, `persistence-request-id-conflict`, `persistence-schema-invalid`, `persistence-unavailable`, `persistence-version-conflict`, `persistence-write-failed`, `platform-unsupported`, `port-in-use`, `profile-corrupt`, `profile-locked`, `profile-unreadable`, `public-presentation-refused`, `public-route-reserved`, `public-slug-refused`, `public-surface-unavailable`, `re-auth-required`, `reconstruction-rule-invalid`, `reconstruction-unavailable`, `reentrant-call`, `render-content-refused`, `render-foreign`, `render-handle-foreign`, `render-handle-stale`, `render-node-unaddressable`, `render-page-mismatch`, `render-style-refused`, `render-target-unknown`, `render-threw`, `render-unavailable`, `render-url-refused`, `requires-malformed`, `reserved-name-refused`, `reserved-root-refused`, `role-collision`, `role-reserved`, `role-unknown`, `rollback-conflict`, `rollback-out-of-scope`, `rollback-target-refused`, `root-not-writable`, `runtime-authority-required`, `runtime-cap-cross-session`, `runtime-cap-cross-tab`, `runtime-cap-expired`, `runtime-cap-invalid`, `runtime-cap-mismatch`, `runtime-cap-missing`, `runtime-cap-replayed`, `runtime-cap-revoked`, `scope-insufficient`, `scope-invalid`, `secret-not-found`, `secret-ref-invalid`, `secret-ref-refused`, `secret-unavailable`, `secret-value-refused`, `security-malformed`, `service-aborted`, `service-approval-required`, `service-auth-unavailable`, `service-body-refused`, `service-check-failed`, `service-disabled`, `service-endpoint-refused`, `service-idempotency-conflict`, `service-lifecycle-malformed`, `service-malformed`, `service-not-ready`, `service-override-malformed`, `service-refused`, `service-timeout`, `service-unknown`, `service-unreachable`, `service-withdrawn`, `settings-frame-invalid`, `settings-handler-ambiguous`, `settings-handler-unknown`, `setup-refused`, `shell-cap-cross-tab`, `shell-cap-invalid`, `shell-cap-mismatch`, `shell-cap-missing`, `shell-cap-replayed`, `shutdown-cancelled`, `shutdown-in-progress`, `sso-refused`, `stale-lock-conflict`, `stale-owner-generation`, `storage-body-refused`, `storage-failed`, `storage-limit-refused`, `storage-malformed`, `storage-path-refused`, `storage-unavailable`, `storage-unknown`, `storage-withdrawn`, `store-closed`, `store-foreign`, `store-scope-refused`, `store-unavailable`, `subsystem-start-failed`, `tab-map-refused`, `tabs-cancelled`, `tabs-commit-refused`, `tabs-commit-stale`, `tabs-id-invalid`, `tabs-invalid-row`, `tabs-join-failed`, `tabs-open-failed`, `tabs-open-invalid`, `tabs-open-stale`, `tabs-popup-blocked`, `tabs-prompt-busy`, `tabs-reservation-expired`, `tabs-reservation-invalid`, `tabs-row-foreign`, `tabs-row-unknown`, `tabs-stage-refused`, `tabs-target-refused`, `tabs-template-foreign`, `tabs-template-unknown`, `tabs-untrusted-gesture`, `tabs-update-refused`, `tabs-witness-stale`, `test-seam-refused`, `tiles-declaration-refused`, `tls-acme-failed`, `tls-certificate-unavailable`, `tls-domain-conflict`, `tls-required`, `token-expiry-invalid`, `token-lifetime-refused`, `token-role-unknown`, `token-scope-invalid`, `token-unknown`, `tool-args-invalid`, `tool-exposure-conflict`, `tool-metadata-malformed`, `tool-unknown`, `trusted-proxy-refused`, `turn-cancelled-shutdown`, `unknown-credential`, `value-not-admitted`, `value-polluted`, `vault-locked`, `vault-unavailable`, `view-commit-refused`, `view-commit-stale`, `view-drag-refused`, `view-pane-unknown`, `view-theme-refused`, `view-zone-unknown`, `volatile-path-refused`, `wal-limit-refused`, `workspace-action-refused`

### Input-only refusal aliases

- `browser-capability-unknown` → `capability-unsupported`
- `browser-capability-unsupported` → `capability-unsupported`
- `browser-clipboard-read-refused` → `capability-unsupported`
- `browser-permission-denied` → `capability-denied`
- `channel-dialogue-grant-expired` → `dialogue-grant-expired`
- `channel-dialogue-grant-invalid` → `dialogue-grant-invalid`
- `channel-idempotency-expired` → `idempotency-expired`
- `channel-persistence-caller-forbidden` → `persistence-caller-forbidden`
- `channel-persistence-fenced` → `persistence-fenced`
- `channel-persistence-foreign-root` → `persistence-foreign-root`
- `channel-persistence-schema-invalid` → `persistence-schema-invalid`
- `channel-persistence-version-conflict` → `persistence-version-conflict`
- `event-reserved-name-refused` → `event-reserved-name`
- `event-subscription-refused` → `event-subscription-undeclared`
- `native-tab-open-busy` → `tabs-prompt-busy`
- `native-tab-open-cancelled` → `tabs-cancelled`
- `native-tab-open-failed` → `tabs-open-failed`
- `native-tab-open-invalid` → `tabs-open-invalid`
- `native-tab-open-join-failed` → `tabs-join-failed`
- `native-tab-open-popup-blocked` → `tabs-popup-blocked`
- `native-tab-open-refused` → `tabs-open-failed`
- `native-tab-open-stale` → `tabs-open-stale`
- `native-tab-open-untrusted` → `tabs-untrusted-gesture`
- `pending-work-lost` → `pending-result-expired`
- `pending-work-oversize` → `pending-result-refused`
- `persistence-corrupt-refused` → `persistence-corrupt`
- `persistence-root-forbidden` → `persistence-foreign-root`
- `realm-persistence-refused` → `persistence-unavailable`
- `realm-persistence-stale-generation` → `persistence-fenced`
- `service-secret-unavailable` → `service-auth-unavailable`
- `tabs-foreign-template` → `tabs-template-foreign`
- `tabs-undeclared-template` → `tabs-template-foreign`
- `tabs-unknown-template` → `tabs-template-unknown`

### Context-mapped input aliases

- `origin-refused` (httpHostOrigin → `host-origin-refused`; wsRestUpgrade → `channel-origin-refused`)

### Non-Refusal identifiers

`audit-truncated-line`, `census-divergence`, `forbidden-artifact-present`, `oracle-artifact-mismatch`, `oracle-artifact-missing`, `required-artifact-missing`, `unknown-refusal`

## Canonical LIMITS

Count: 441

| Key | Default | Unit | Overflow policy |
|---|---:|---|---|
| `journal.maxEntries` | 20000 | entries | compact; hard-cap `refuse:journal-storage-failed` |
| `journal.maxBytes` | 33554432 | bytes | compact; hard-cap `refuse:journal-storage-failed` |
| `journal.replayPageEntries` | 500 | entries | page truncation with `floor-required`/continuation per replay contract |
| `journal.replayPageBytes` | 2097152 | bytes | page truncation |
| `journal.floorMaxBytes` | 8388608 | bytes | `refuse:journal-storage-failed` / candidate abort |
| `journal.floorMaxPendingRecords` | 4096 | records | `refuse:pending-control-limit-refused` |
| `journal.maxControlStateBytes` | 1048576 | bytes | `refuse:journal-storage-failed` |
| `journal.compaction.thresholdEntries` | 5000 | entries | triggers candidate build |
| `journal.compaction.thresholdBytes` | 8388608 | bytes | triggers candidate build |
| `journal.compaction.minAgeMs` | 600000 | ms | hysteresis; tests override via testSeams |
| `journal.retainedFloorsMax` | 3 | floors | old + current + candidate only; barrier prevents early GC |
| `journal.entryMaxBytes` | 262144 | bytes | `refuse:journal-entry-oversize`/`journal-invalid-event` |
| `journal.entryMaxDepth` | 16 | depth | `refuse:journal-entry-oversize`/`journal-invalid-event` |
| `journal.frameMaxBytes` | 1048576 | bytes | bounded framing/chunking |
| `journal.floorChunkBytes` | 262144 | bytes | bounded framing/chunking |
| `journal.replayWaitersPerSession` | 32 | waiters | `refuse:journal-waiter-limit`/timeout |
| `journal.replayWaitMaxMs` | 25000 | ms | `refuse:journal-waiter-limit`/timeout |
| `journal.streamsMaxConcurrentPerSession` | 16 | streams | `refuse:journal-stream-limit` |
| `journal.idempotencyRetentionMs` | 604800000 | ms | durable dedup window; evicted/expired named outcome |
| `journal.idempotencyMaxKeysPerSession` | 10000 | keys | durable dedup window; evicted/expired named outcome |
| `journal.idempotencyShardMaxBytes` | 4194304 | bytes | rotate/compact shard and evict expired keys; hard-cap `refuse:journal-storage-failed` |
| `journal.segmentRotateBytes` | 4194304 | bytes | rotate segment |
| `journal.segmentRotateEntries` | 5000 | entries | rotate segment |
| `journal.barrierStallAlertMs` | 30000 | ms | stalled-barrier alert metric (never auto-discard) |
| `journal.subscribersMax` | 256 | subs | slow subscriber detach/coalesce |
| `journal.subscriberQueueItems` | 256 | items | slow subscriber detach/coalesce |
| `journal.subscriberQueueBytes` | 1048576 | bytes | slow subscriber detach/coalesce |
| `journal.statusMaxActiveLabels` | 256 | labels | prune on removal |
| `journal.retiredEpochRetentionMs` | 604800000 | ms | epoch retention from table; bounded global floor-body cache LRU (canonical; old `journal.floorBodyCacheGlobalMaxBytes` aliases here) |
| `journal.floorCacheMaxBytes` | 67108864 | bytes | epoch retention from table; bounded global floor-body cache LRU (canonical; old `journal.floorBodyCacheGlobalMaxBytes` aliases here) |
| `pending.resultCacheMaxEntries` | 64 | entries | `purge` TTL expiry/oldest only (D-19 retains settled result short TTL for idempotent replay); new result `refuse:pending-result-refused` |
| `pending.resultCacheMaxBytes` | 2097152 | bytes | `purge`/`refuse:pending-result-refused` |
| `pending.resultCacheMaxEntryBytes` | 262144 | bytes | `refuse:pending-result-refused` (no full payload in floor/journal) |
| `pending.resultCacheTtlMs` | 300000 | ms | `purge` on TTL expiry/timeout/revocation/compaction/tab removal (D-19 retains settled result for short TTL idempotent replay; not purged upon settle) |
| `pending.resultRefMaxBytes` | 256 | bytes | opaque bounded reference only; oversize `refuse:pending-result-refused` |
| `ws.maxConnectionsPerSession` | 32 | connections | `deny`/`close` with `channel-rate-limited` |
| `ws.maxConnectionsPerHost` | 256 | connections | `deny`/`close` with `channel-rate-limited` |
| `ws.maxFrameBytes` | 524288 | bytes | close/`refuse:channel-payload-oversize` |
| `ws.maxMessageBytes` | 524288 | bytes | close/`refuse:channel-payload-oversize` |
| `ws.maxQueuedMessagesPerConnection` | 256 | messages | coalesce dirty signals; `close` slow consumer `channel-busy` |
| `channel.envelopeMaxDepth` | 32 | depth | `refuse:channel-payload-invalid` |
| `channel.sessionsMaxPerHost` | 64 | sessions | `refuse:channel-busy` |
| `channel.pendingSyncMaxParticipantsPerSession` | 8 | members | `refuse:channel-pending-limit` (explicit membership only) |
| `channel.pendingSyncJoinRatePerMinute` | 10 | joins | `refuse:channel-rate-limited` |
| `channel.rpcResultCacheMaxEntries` | 128 | entries | evict/expire; `idempotency-evicted`/`idempotency-expired` |
| `channel.rpcResultCacheMaxBytes` | 1048576 | bytes | evict/expire; `idempotency-evicted`/`idempotency-expired` |
| `channel.pollMaxWaitMs` | 25000 | ms | `channel-waiter-limit` |
| `channel.pollMaxWaitersPerSession` | 32 | waiters | `channel-waiter-limit` |
| `channel.floorStreamMaxConcurrentPerSession` | 16 | streams | `channel-stream-limit` |
| `channel.idempotencyCacheMaxEntries` | 256 | entries | optimization only; journal authoritative |
| `channel.leaseRenewIntervalMs` | 15000 | ms | `channel-lease-expired` |
| `channel.leaseExpiryMs` | 45000 | ms | `channel-lease-expired` |
| `channel.leaseGraceMs` | 15000 | ms | `channel-lease-expired` |
| `channel.rateRequestsPerSecPerPrincipal` | 50 | requests | `refuse:channel-rate-limited`; per-module attribution keys below |
| `channel.rateBurst` | 100 | requests | `refuse:channel-rate-limited`; per-module attribution keys below |
| `channel.statusMaxLabelsPerSection` | 256 | labels | prune on removal |
| `channel.requestIdMaxBytes` | 128 | bytes | `refuse:channel-payload-invalid` |
| `channel.idempotencyKeyMaxBytes` | 128 | bytes | `refuse:channel-payload-invalid` |
| `channel.rateRequestsPerSecPerModule` | 50 | requests | `refuse:channel-module-rate-limited` per module |
| `channel.rateBurstPerModule` | 100 | requests | `refuse:channel-module-rate-limited` per module |
| `channel.rateRequestsPerSecPerTab` | 25 | requests | per-tab fairness refusal |
| `channel.rateBurstPerTab` | 50 | requests | per-tab fairness refusal |
| `ws.upgradeNonceTtlMs` | 30000 | ms | single-use upgrade nonce; `refuse:channel-rate-limited` (`channel.wsNonceMaxAgeMs` aliases `ws.upgradeNonceTtlMs`) |
| `ws.maxUpgradeAttemptsPerMinute` | 60 | attempts | single-use upgrade nonce; `refuse:channel-rate-limited` (`channel.wsNonceMaxAgeMs` aliases `ws.upgradeNonceTtlMs`) |
| `channel.wsNonceMaxPerSession` | 8 | nonces | `refuse:channel-rate-limited` |
| `channel.promptTimeoutMs` | 120000 | ms | prompt timeout `refuse:tabs-cancelled`; concurrency `refuse:tabs-prompt-busy` |
| `channel.promptMaxConcurrentReservations` | 8 | reservations | prompt timeout `refuse:tabs-cancelled`; concurrency `refuse:tabs-prompt-busy` |
| `channel.ownerReadBatchMax` | 128 | entries | follower owner-read page truncation/backpressure |
| `channel.ownerReadCoalesceWindowMs` | 16 | ms | coalesce read-only owner-queue re-reads |
| `channel.followerReadCacheMaxEntries` | 256 | entries | bounded LRU eviction |
| `channel.followerReadCacheMaxBytes` | 1048576 | bytes | bounded LRU eviction |
| `channel.followerReadQueueMax` | 128 | requests | `refuse:channel-backpressure` |
| `ws.maxQueuedBytesPerConnection` | 1048576 | bytes | `close` slow consumer `channel-busy` |
| `ws.heartbeatIntervalMs` | 15000 | ms | liveness check; disconnect does not remove membership (D-07) |
| `ws.heartbeatTimeoutMs` | 45000 | ms | detach socket; membership retained until explicit end/eviction |
| `channel.rpcTimeoutMs` | 30000 | ms | `refuse:channel-timeout` |
| `channel.rpcMaxTimeoutMs` | 120000 | ms | `refuse:channel-timeout` |
| `channel.maxRpcInFlightPerTab` | 32 | requests | `refuse:channel-busy`/`channel-backpressure` |
| `channel.rpcMaxInFlightPerSession` | 256 | requests | `refuse:channel-busy`/`channel-backpressure` |
| `channel.maxSubscriptionsPerTab` | 256 | subscriptions | `refuse:channel-busy` |
| `channel.deliveryCoalesceWindowMs` | 50 | ms | coalesce repaint/dirty signals only |
| `channel.maxTabsPerSession` | 32 | tabs | `refuse:channel-rate-limited` / new-tab refusal |
| `channel.reconnectBackoffMinMs` | 250 | ms | backoff floor |
| `channel.reconnectBackoffMaxMs` | 30000 | ms | backoff ceiling |
| `channel.reconnectJitterRatio` | 0.2 | ratio | jitter |
| `rest.maxRequestBytes` | 1048576 | bytes | `refuse:channel-payload-invalid` |
| `rest.maxResponseBytes` | 4194304 | bytes | bounded error/refusal |
| `rest.maxConcurrentRequests` | 64 | requests | `refuse:channel-busy` |
| `rest.longPollMaxWaitMs` | 25000 | ms | poll timeout response |
| `rest.longPollMaxConnections` | 64 | connections | `deny`/`refuse:channel-busy` |
| `rest.maxPollPageEntries` | 500 | entries | page continuation |
| `rest.maxPollPageBytes` | 2097152 | bytes | page continuation |
| `mcp.maxRequestBytes` | 1048576 | bytes | `refuse:channel-payload-invalid` |
| `mcp.maxResponseBytes` | 4194304 | bytes | bounded refusal/truncation by contract |
| `mcp.maxConcurrentRequestsPerConnection` | 16 | requests | `refuse:channel-busy` |
| `mcp.maxSessions` | 128 | sessions | `deny`/`refuse:channel-rate-limited` |
| `mcp.maxSessionsPerPrincipal` | 16 | sessions | `deny`/`refuse:channel-rate-limited` |
| `mcp.sessionIdleTtlMs` | 900000 | ms | reap idle session |
| `mcp.maxSseStreams` | 32 | streams | `deny`/`refuse:channel-rate-limited` |
| `mcp.maxSseStreamsPerConnection` | 4 | streams | `deny` |
| `mcp.requestsPerWindow` | 600 | requests | `refuse:channel-rate-limited` |
| `mcp.rateWindowMs` | 60000 | ms | rate window |
| `mcp.rateBurst` | 60 | requests | burst allowance |
| `mcp.initializePerMinutePerIp` | 60 | requests | `refuse:channel-rate-limited` |
| `mcp.idempotencyCacheEntries` | 2048 | entries | bounded MCP host-global in-memory result cache; canonical full key `(origin:'host', principalRef keyed hash/opaque ref never raw agent token, transportSessionId, callerClass:'agent', moduleName?, activationId?, activationGeneration?, verifiedModuleHandle?, toolName, canonicalArgsDigest, idempotencyKey)`; no cross-module/activation/handle reuse; never session/tab pending-cache or journal payload fallthrough |
| `mcp.idempotencyTtlMs` | 600000 | ms | MCP host-global in-memory result-cache TTL; canonical full key above; local miss/expiry/eviction within journal retention returns `idempotency-expired`/`pending-result-expired`; consults journal/channel metadata only, never recorded result/re-execute |
| `mcp.idempotencyMaxEntryBytes` | 65536 | bytes | max serialized full result payload entry size in MCP in-memory cache; result exceeding cap is NOT cached and never truncated; caller still receives full response up to `mcp.maxResponseBytes`; retry cannot replay and returns `idempotency-expired` (read-only/idempotent may safely re-derive/re-read) |
| `mcp.idempotencyCacheMaxBytes` | 4194304 | bytes | MCP host-global bounded in-memory result-cache aggregate cap; enforced before insert with per-principal/session fair accounting (LRU/expire); never durable; miss returns named expiry refusal; no journal payload fallback |
| `mcp.writeBufferHighWaterBytes` | 4194304 | bytes | `close` slow consumer with named timeout |
| `mcp.maxQueuedNotificationsPerConnection` | 256 | notifications | coalesce/drop coalescible notifications only; never replies |
| `mcp.notificationCoalesceWindowMs` | 100 | ms | coalesce dirty graph/module notifications |
| `service.maxInFlightPerService` | 16 | requests | `refuse:service-timeout` detail reason `queue-full` |
| `service.maxInFlightPerModule` | 32 | requests | `refuse:service-timeout` detail reason `queue-full` |
| `service.maxConcurrentSpawns` | 8 | processes | queue below |
| `service.spawnQueueMax` | 16 | spawns | `refuse:service-refused` (spawn-queue overflow) |
| `service.requestQueueMax` | 64 | requests | `refuse:service-timeout` detail reason `queue-full` |
| `service.requestHeaderMaxBytes` | 16384 | bytes | `refuse:service-body-refused` |
| `service.responseHeaderMaxBytes` | 16384 | bytes | refusal |
| `service.requestBodyMaxBytes` | 1048576 | bytes | `refuse:service-body-refused` |
| `service.responseBodyMaxBytes` | 4194304 | bytes | `refuse:service-body-refused` |
| `service.requestTimeoutMs` | 15000 | ms | `refuse:service-timeout` |
| `service.readyTimeoutMs` | 30000 | ms | readiness failure `service-refused`/`service-not-ready` |
| `service.stopGraceMs` | 5000 | ms | SIGTERM grace then escalation |
| `service.killEscalationMs` | 2000 | ms | SIGKILL/process-group escalation |
| `service.restartMax` | 5 | restarts | stop/refused state |
| `service.restartBackoffBaseMs` | 500 | ms | bounded backoff |
| `service.restartBackoffMaxMs` | 30000 | ms | backoff ceiling |
| `service.logRingLines` | 500 | lines | ring rotate |
| `service.logRingBytes` | 262144 | bytes | ring rotate (`rotate`) |
| `service.globalLogMemoryBytes` | 4194304 | bytes | global budget; oldest ring evicted/rotate |
| `service.checksMaxCount` | 16 | count | `service-check-failed`/`service-override-malformed` |
| `service.checkMaxBytes` | 4096 | bytes | `service-check-failed`/`service-override-malformed` |
| `service.checkTimeoutMs` | 10000 | ms | `service-check-failed`/`service-override-malformed` |
| `service.lifecycleArgsMaxCount` | 64 | count | `service-lifecycle-malformed` (aliases: singular `lifecycleArgMaxBytes`, `envMaxCount`, `envMaxBytes`) |
| `service.lifecycleArgsMaxBytes` | 4096 | bytes | `service-lifecycle-malformed` (aliases: singular `lifecycleArgMaxBytes`, `envMaxCount`, `envMaxBytes`) |
| `service.lifecycleEnvMaxCount` | 64 | count | `service-lifecycle-malformed` (aliases: singular `lifecycleArgMaxBytes`, `envMaxCount`, `envMaxBytes`) |
| `service.lifecycleEnvMaxBytes` | 16384 | bytes | `service-lifecycle-malformed` (aliases: singular `lifecycleArgMaxBytes`, `envMaxCount`, `envMaxBytes`) |
| `service.servicesPerModule` | 32 | services | `service-refused` |
| `service.perModuleRatePerSec` | 50 | requests | `refuse:service-refused` per-module rate limit (aliases: `service.perModuleRequestRatePerSec`/`service.perModuleRequestRateBurst`) |
| `service.perModuleRateBurst` | 100 | requests | `refuse:service-refused` per-module rate limit (aliases: `service.perModuleRequestRatePerSec`/`service.perModuleRequestRateBurst`) |
| `service.perModuleRequestQuota` | 32 | requests | bounded per-module request concurrency quota (same bound as `service.maxInFlightPerModule`); `refuse:service-timeout` detail `queue-full` |
| `service.secretHeadersMaxCount` | 8 | entries | `service-override-malformed` |
| `service.secretHeaderValueRefMaxBytes` | 512 | bytes | `service-override-malformed` |
| `service.captureTextMaxChars` | 200 | characters | `capture.prefix`/`capture.expect` max UTF-16 length; `prefix` trimmed non-empty, both reject U+0000-U+001F; overflow/invalid refused `service-lifecycle-malformed` subject `<name>:capture.prefix`/`<name>:capture.expect` |
| `service.captureHeaderMaxChars` | 64 | characters | `capture.header` max RFC-token length; missing/empty/invalid/over refused `service-lifecycle-malformed` subject `<name>:capture.header` |
| `service.captureSchemeMaxChars` | 32 | characters | `capture.scheme` max RFC-token length; invalid/over refused `service-lifecycle-malformed` subject `<name>:capture.scheme` |
| `service.captureMaxChars` | 4096 | characters | `capture.maxChars` default; integer range 16-65536; out-of-range refused `service-lifecycle-malformed` subject `<name>:capture.maxChars`; captured value over bound is ignored (door `service-auth-unavailable` if no token) |
| `service.captureLineMaxChars` | 65536 | characters | stdout line bound; a longer line is dropped whole with log marker and the rest discarded to newline (no capture/readiness); never fails start |
| `storage.maxBodyBytes` | 1048576 | bytes | `refuse:storage-body-refused` |
| `storage.maxListingEntries` | 10000 | entries | `refuse:storage-limit-refused` |
| `storage.maxListingBytes` | 1048576 | bytes | `refuse:storage-limit-refused` |
| `storage.maxPathDepth` | 16 | segments | `refuse:storage-path-refused` |
| `storage.maxSegmentBytes` | 255 | bytes | `refuse:storage-path-refused` |
| `storage.maxPathBytes` | 1024 | bytes | `refuse:storage-path-refused` |
| `storage.quotaPolicy` | none-monitored | policy | no per-root quota; disk policy + monitoring (`storage.usageReportIntervalMs`) |
| `storage.usageReportIntervalMs` | 300000 | ms | status/metrics usage sample |
| `storage.usageAlertBytes` | 1073741824 | bytes | alert/status metric (no per-root hard quota) |
| `storage.freeSpaceReserveBytes` | 268435456 | bytes | reserve; ENOSPC mapped named refusal/alert |
| `storage.optionalQuotaBytes` | 0 | bytes | 0 = disabled default; deployment opt-in quota |
| `storage.globalTempMaxBytes` | 16777216 | bytes | `refuse:storage-limit-refused`; cleanup on failure |
| `storage.moduleTempMaxBytes` | 4194304 | bytes | `refuse:storage-limit-refused`; cleanup on failure |
| `storage.moduleWriteRatePerSec` | 50 | writes | `refuse:storage-limit-refused` per module |
| `storage.moduleWriteBurst` | 100 | writes | `refuse:storage-limit-refused` per module |
| `dialogue.maxTransferBytes` | 1048576 | bytes | `refuse:dialogue-limit-refused` (v1 text-only; binary/oversize refused by name) |
| `dialogue.chunkBytes` | 65536 | bytes | bounded streaming chunks |
| `dialogue.maxOpenTransfersPerSession` | 4 | transfers | `refuse:dialogue-limit-refused` |
| `dialogue.maxListingEntries` | 10000 | entries | `refuse:dialogue-limit-refused` |
| `dialogue.listingMaxBytes` | 1048576 | bytes | max cumulative directory-listing response bytes; overflow `dialogue-limit-refused` |
| `dialogue.listingMaxDepth` | 16 | segments | max dialogue logical listing/path depth; overflow `dialogue-limit-refused` |
| `dialogue.transferTimeoutMs` | 60000 | ms | transfer timer/stalled/pre-stream timeout before `responseServed`; overflow refuses `dialogue-failed` (never `dialogue-limit-refused`) |
| `dialogue.grantTtlMs` | 300000 | ms | grant expires/withdraws with activation; named refusal |
| `dialogue.globalStagingMaxBytes` | 16777216 | bytes | `refuse:dialogue-limit-refused` / cleanup |
| `dialogue.globalQueueMax` | 32 | transfers | `refuse:dialogue-limit-refused` |
| `dialogue.maxConcurrentTransfersGlobal` | 16 | transfers | `refuse:dialogue-limit-refused` |
| `dialogue.pickRequestTtlMs` | 120000 | ms | `dialogue-pick-stale` |
| `dialogue.perModuleStagingMaxBytes` | 4194304 | bytes | `refuse:dialogue-limit-refused` |
| `dialogue.perModuleOpenTransfersMax` | 4 | transfers | `refuse:dialogue-limit-refused` |
| `dialogue.perModuleQueueMax` | 8 | transfers | `refuse:dialogue-limit-refused` |
| `dialogue.perModuleRatePerSec` | 50 | ops | `refuse:dialogue-limit-refused` |
| `dialogue.perModuleRateBurst` | 100 | ops | `refuse:dialogue-limit-refused` |
| `audit.maxFileBytes` | 8388608 | bytes | rotate with append-only marker (`0600`) |
| `audit.rotationMaxFiles` | 10 | files | rotate/retain |
| `audit.totalRetentionBytes` | 83886080 | bytes | delete oldest rotated files only after rotation marker |
| `audit.maxRowBytes` | 16384 | bytes | bounded row/truncated marker; no secrets |
| `log.maxMessageBytes` | 8192 | bytes | `truncate-marker` |
| `log.maxLineBytes` | 16384 | bytes | `truncate-marker` |
| `log.memoryRingBytes` | 1048576 | bytes | ring rotation/evict oldest |
| `log.rotationMaxFiles` | 5 | files | rotate/retain |
| `log.totalRetentionBytes` | 16777216 | bytes | delete oldest rotated files |
| `host.httpRequestTimeoutMs` | 30000 | ms | response refusal/close |
| `host.httpHeadersTimeoutMs` | 15000 | ms | close connection |
| `host.httpKeepAliveTimeoutMs` | 5000 | ms | close idle connection |
| `host.readinessTimeoutMs` | 30000 | ms | preflight readiness failure |
| `host.shutdownHookTimeoutMs` | 5000 | ms | per-hook timeout → escalation (`hook-timeout`) |
| `host.shutdownTotalTimeoutMs` | 15000 | ms | forced exit degraded if exceeded |
| `host.shutdownEscalationMs` | 5000 | ms | repeated signal shortens to this bound |
| `profile.walSegmentMaxBytes` | 4194304 | bytes | rotate WAL segment |
| `profile.walMaxBytes` | 33554432 | bytes | `checkpoint`; if blocked `refuse:wal-limit-refused` |
| `profile.groupCommitMaxTurns` | 64 | turns | flush group commit |
| `profile.groupCommitMaxDelayMs` | 10 | ms | flush group commit |
| `profile.commitLatencyP95MaxMs` | 250 | ms | benchmark/soak gate threshold (D-06/D-11); no correctness refusal |
| `profile.checkpointIntervalTurns` | 1000 | turns | `checkpoint` |
| `profile.checkpointIntervalMs` | 60000 | ms | `checkpoint` |
| `profile.journalRetentionTurns` | 1000 | turns | truncate below retention after checkpoint |
| `profile.journalRetentionBytes` | 8388608 | bytes | truncate below retention after checkpoint |
| `profile.maxValueBytes` | 1048576 | bytes | `refuse:value-not-admitted` |
| `profile.maxKeyBytes` | 1024 | bytes | `refuse:path-refused` |
| `profile.maxDepth` | 16 | segments | `refuse:path-refused` |
| `fileAccess.maxEventBytes` | 4096 | bytes | `refuse:file-access-limit-refused` |
| `fileAccess.logMaxEntries` | 10000 | events | `checkpoint`; if blocked `refuse:file-access-limit-refused` |
| `fileAccess.logMaxBytes` | 8388608 | bytes | `checkpoint`; if blocked `refuse:file-access-limit-refused` |
| `fileAccess.checkpointIntervalEvents` | 1000 | events | `checkpoint` |
| `fileAccess.reconstructionPageEntries` | 500 | entries | paged reconstruction read |
| `fileAccess.maxEventsPerModulePerSec` | 100 | events | `refuse:file-access-limit-refused` |
| `fileAccess.maxEventsPerModuleBurst` | 200 | events | `refuse:file-access-limit-refused` |
| `profile.maxWritesPerModulePerSec` | 50 | turns | `refuse:channel-rate-limited`/store guard |
| `profile.maxWritesPerModuleBurst` | 100 | turns | `refuse:channel-rate-limited`/store guard |
| `realmPersistence.maxBodyBytes` | 1048576 | bytes | `persistence-unavailable` / mapped limit |
| `realmPersistence.maxListingEntries` | 10000 | entries | `persistence-unavailable` / mapped limit |
| `realmPersistence.maxKeyBytes` | 1024 | bytes | `persistence-schema-invalid`/`path-refused` |
| `realmPersistence.maxDepth` | 16 | segments | `persistence-schema-invalid`/`path-refused` |
| `moduleSystem.manifestMaxBytes` | 1048576 | bytes | `manifest-malformed`/`module-compile-failed` |
| `moduleSystem.sourceMaxBytes` | 1048576 | bytes | `manifest-malformed`/`module-compile-failed` |
| `moduleSystem.maxFrameBytes` | 1048576 | bytes | `manifest-malformed`/`module-compile-failed` |
| `moduleSystem.maxCapabilities` | 64 | count | admission refusal by name |
| `moduleSystem.maxArtifactBytes` | 4194304 | bytes | admission refusal by name |
| `moduleSystem.maxModules` | 128 | count | admission refusal by name |
| `moduleSystem.onChangeDebounceMs` | 100 | ms | coalesce on-change artifact reload; partial/torn replace rejected fail-closed |
| `menu.contributionsMaxPerModule` | 64 | contributions | `declaration-overstated`/`menu-item-refused` |
| `menu.slotItemsMax` | 256 | items | `declaration-overstated`/`menu-item-refused` |
| `render.contributionMaxBytes` | 262144 | bytes | `render-content-refused` (canonical; old `workspace.contributionMaxBytes` aliases here) |
| `workspace.pointerCoalesceMaxUpdatesPerSec` | 60 | updates | coalesced temp updates; `view-commit-refused` |
| `workspace.pointerCommitMaxBytes` | 65536 | bytes | coalesced temp updates; `view-commit-refused` |
| `packaging.preflightTimeoutMs` | 30000 | ms | preflight timeout/failure exit |
| `packaging.preflightTerminationGraceMs` | 5000 | ms | preflight timeout/failure exit |
| `packaging.buildConcurrency` | 1 | count | bounded build/temp/logs; deterministic refusal |
| `packaging.batteryWaitMaxMs` | 30000 | ms | bounded build/temp/logs; deterministic refusal |
| `packaging.buildTempMaxBytes` | 1073741824 | bytes | bounded build/temp/logs; deterministic refusal |
| `packaging.releaseLogMaxBytes` | 8388608 | bytes | bounded build/temp/logs; deterministic refusal |
| `realmRuntime.wasmBootTimeoutMs` | 30000 | ms | boot refusal/fallback |
| `realmRuntime.wasmBootMaxBytes` | 33554432 | bytes | boot refusal/fallback |
| `realmRuntime.renderReadTimeoutMs` | 30000 | ms | bounded rendered reads/refusal |
| `realmRuntime.renderedReadMaxBytes` | 4194304 | bytes | bounded rendered reads/refusal |
| `realmRuntime.markdownMaxBytes` | 4194304 | bytes | bounded rendered reads/refusal |
| `realmRuntime.nodeStateMaxBytes` | 1048576 | bytes | bounded rendered reads/refusal |
| `realmRuntime.targetsMaxEntries` | 10000 | entries | bounded rendered reads/refusal |
| `realmRuntime.ssrTwinMaxBytes` | 8388608 | bytes | bounded snapshot/dispatch; named refusal |
| `realmRuntime.snapshotMaxBytes` | 8388608 | bytes | bounded snapshot/dispatch; named refusal |
| `realmRuntime.dispatchPayloadMaxBytes` | 1048576 | bytes | bounded snapshot/dispatch; named refusal |
| `realmRuntime.dispatchRetryMax` | 3 | count | bounded snapshot/dispatch; named refusal |
| `realmRuntime.pointerCoalesceMs` | 16 | ms | coalescing/backpressure; prompt timeout/refusal |
| `realmRuntime.keystrokeCoalesceMs` | 16 | ms | coalescing/backpressure; prompt timeout/refusal |
| `realmRuntime.promptQueueMaxEntries` | 8 | entries | coalescing/backpressure; prompt timeout/refusal |
| `realmRuntime.promptWaitMs` | 300000 | ms | coalescing/backpressure; prompt timeout/refusal |
| `records.storePayloadMaxBytes` | 1048576 | bytes | bounds refusal |
| `records.recordMaxBytes` | 1048576 | bytes | bounds refusal |
| `records.listingMaxEntries` | 10000 | entries | bounds refusal |
| `records.listingMaxBytes` | 2097152 | bytes | bounds refusal |
| `records.deliveryMaxPending` | 256 | count | bounded records/deliveries |
| `records.deliveryMaxBytes` | 1048576 | bytes | bounded records/deliveries |
| `records.tabsMaxRows` | 512 | count | bounded records/deliveries |
| `records.viewMaxPanes` | 256 | count | bounded records/deliveries |
| `records.viewMaxZones` | 64 | count | bounded records/deliveries |
| `records.tilesMaxNodes` | 2048 | count | bounded records/deliveries |
| `branding.nameMaxBytes` | 128 | bytes | metadata refusal `browser-branding-metadata-refused` |
| `branding.titleMaxBytes` | 256 | bytes | metadata refusal `browser-branding-metadata-refused` |
| `branding.descriptionMaxBytes` | 512 | bytes | metadata refusal `browser-branding-metadata-refused` |
| `branding.iconMaxBytes` | 524288 | bytes | metadata refusal `browser-branding-metadata-refused` |
| `branding.manifestMaxBytes` | 65536 | bytes | metadata refusal `browser-branding-metadata-refused` |
| `moduleChannel.eventMaxPayloadBytes` | 16384 | bytes | `refuse:event-payload-refused` |
| `moduleChannel.eventMaxDepth` | 16 | depth | `refuse:event-payload-refused` |
| `moduleChannel.eventMaxStringBytes` | 4096 | bytes | `refuse:event-payload-refused` |
| `moduleChannel.subscribersPerModule` | 128 | subscribers | `refuse:event-subscription-undeclared` |
| `moduleChannel.listenersPerModule` | 128 | listeners | `refuse:channel-rate-limited` |
| `moduleChannel.listenersPerEvent` | 64 | listeners | `refuse:channel-rate-limited` |
| `moduleChannel.subscriptionsPerModule` | 128 | subscriptions | `refuse:event-subscription-undeclared` |
| `moduleChannel.onDeliveryRingEntries` | 256 | entries | ring rotate/coalesce; required replies preserved |
| `moduleChannel.onDeliveryPendingMax` | 128 | deliveries | `refuse:channel-busy` |
| `moduleChannel.onDeliveryPendingMaxBytes` | 1048576 | bytes | `refuse:channel-busy`; canonical bytes cap for pending onDelivery payloads |
| `moduleChannel.brokerJournalMaxRows` | 1000 | rows | bounded ring/over-cap named refusal |
| `moduleChannel.brokerJournalMaxBytes` | 2097152 | bytes | bounded ring/over-cap named refusal |
| `moduleChannel.moduleEventRatePerSec` | 50 | events | `refuse:channel-rate-limited` per module |
| `moduleChannel.moduleEventBurst` | 100 | events | `refuse:channel-rate-limited` per module |
| `moduleChannel.moduleDeliveryRatePerSec` | 200 | deliveries | coalesce/refuse per module |
| `moduleChannel.moduleDeliveryBurst` | 400 | deliveries | coalesce/refuse per module |
| `moduleChannel.moduleStoreTurnsPerSec` | 50 | turns | `refuse:channel-rate-limited` per module |
| `moduleChannel.moduleStoreTurnBurst` | 100 | turns | `refuse:channel-rate-limited` per module |
| `moduleChannel.storeTurnMaxActs` | 64 | acts | `refuse:channel-payload-invalid` |
| `moduleChannel.storeTurnMaxBytes` | 1048576 | bytes | `refuse:channel-payload-invalid` |
| `moduleChannel.idempotencyCacheEntries` | 1024 | entries | expire; `idempotency-evicted`/`idempotency-expired` |
| `moduleChannel.idempotencyTtlMs` | 600000 | ms | expire; `idempotency-evicted`/`idempotency-expired` |
| `moduleChannel.perSubscriberTimeoutMs` | 1000 | ms | slow subscriber detached/coalesced |
| `moduleChannel.perSubscriberCooldownMs` | 50 | ms | slow subscriber detached/coalesced |
| `moduleChannel.eventQueueMaxPerSubscriber` | 128 | events | coalesce/detach with named outcome |
| `moduleChannel.storeChangedCoalesceWindowMs` | 50 | ms | coalesce dirty store-changed only |
| `auth.verifyMaxConcurrent` | 16 | requests | `refuse:channel-rate-limited`/busy |
| `auth.verificationQueueMax` | 64 | requests | `refuse:channel-rate-limited`/busy |
| `auth.passwordKdfMaxConcurrent` | 4 | requests | queue/rate refuse |
| `auth.tokenRowCap` | 1024 | rows | `refuse:token-lifetime-refused`/issue refused |
| `auth.tokenIssueRatePerMinute` | 60 | tokens | `refuse:channel-rate-limited` |
| `auth.loginMaxAttemptsPerWindow` | 10 | attempts | lockout named refusal |
| `auth.loginWindowMs` | 300000 | ms | lockout named refusal |
| `auth.loginLockoutMs` | 60000 | ms | lockout named refusal |
| `auth.setupMaxAttemptsPerBoot` | 5 | attempts | `setup-refused` |
| `auth.sessionMaxActive` | 256 | sessions | `refuse:auth-required`/limit |
| `auth.sessionMaxPerPrincipal` | 16 | sessions | `refuse:auth-required`/limit |
| `auth.agentTokenMaxLifetimeMs` | 2592000000 | ms | issue refusal above max lifetime |
| `auth.sessionIdleTtlMs` | 1800000 | ms | session expiry/re-auth required |
| `auth.sessionAbsoluteTtlMs` | 86400000 | ms | session expiry/re-auth required |
| `auth.reauthFreshnessMs` | 300000 | ms | sensitive admin writes require fresh re-auth |
| `auth.setupCodeTtlMs` | 600000 | ms | single-use expiring setup code (`setup-refused`) |
| `auth.oidcStateTtlMs` | 600000 | ms | single-use OIDC state/nonce expiry |
| `auth.oidcNonceTtlMs` | 600000 | ms | single-use OIDC state/nonce expiry |
| `auth.bootstrapTicketTtlMs` | 300000 | ms | join ticket expiry; `channel-bootstrap-ticket-expired`; override via shared table |
| `auth.bootstrapTokenTtlMs` | 120000 | ms | bootstrap token expiry + `provident_bootstrap` cookie `Max-Age=floor(value/1000)`/Expires; `channel-bootstrap-token-expired` |
| `auth.bootstrapOutstandingMax` | 1 | outstanding bootstraps per browser session/cookie jar | concurrent second `/bootstrap/join/consume` `tabs-prompt-busy`; no overwrite/clear |
| `auth.bootstrapOrphanCleanupMs` | 600000 | ms | pending JoinAttempt/outbox/orphan reservation cleanup deadline; sweep on request/boot/interval; revoke/compensate/`tabs-join-failed` |
| `auth.handoffCodeTtlMs` | 120000 | ms | D-17 `AuthHandoffCode` expiry |
| `auth.preAuthStateTtlMs` | 600000 | ms | `AuthPreAuthState`/`provident_auth_state` expiry + cookie `Max-Age=floor(value/1000)`/Expires |
| `auth.preAuthPendingMax` | 8 | pending `AuthPreAuthState` records (global server cap across sessions/browsers) | enforced on persisted pending AuthPreAuthState; one outstanding `provident_auth_state` flow per browser session/cookie jar (new `/auth/redirect` revokes/replaces prior pending state/cookie; old tab fails `unknown-credential`/`auth-required`); cap overflow evicts expired/refuses new `auth-required` |
| `auth.preAuthPendingTotalMax` | 4096 | durable `AuthPreAuthState` rows retained (active + terminal history pending sweep) | bounded global anonymous-state storage; evict expired/terminal rows; refuse new `auth-required` |
| `auth.bootstrapReservationTotalMax` | 4096 | reservations total (reserved/ticket-consumed/token-active) | sweep expired; refuse new reservation `tabs-prompt-busy` |
| `auth.bootstrapStateStoreMaxBytes` | 16777216 | bytes | sweep/compact durable bootstrap/auth-pre-auth state; fail closed `tabs-join-failed`/`auth-required` |
| `auth.bootstrapStateRecordMaxBytes` | 65536 | bytes | per-record/field cap for any `bootstrap/` durable ticket/reservation/token/JoinAttempt/outcome/AuthPreAuthState/AuthHandoffCode/ResumeTicket record; overflow refused `tabs-join-failed`/`auth-required` |
| `auth.bootstrapSweepIntervalMs` | 60000 | ms | periodic orphan-sweep cadence; boot/request/interval sweep uses expiry index; bounded `O(limit)` |
| `auth.bootstrapSweepLimitMax` | 256 | records | max expiry-index records processed per sweep call; nextCursor returned for continuation; bounded work per request/boot/interval |
| `auth.authHandoffIssueRatePerMinutePerIp` | 60 | requests | apply to `/auth/redirect`, `/bootstrap/join/consume`, `/auth/handoff/exchange`; overflow `channel-rate-limited` |
| `auth.authHandoffIssueBurst` | 120 | burst | apply to `/auth/redirect`, `/bootstrap/join/consume`, `/auth/handoff/exchange`; overflow `channel-rate-limited` |
| `tabs.resumeTicketTtlMs` | 120000 | ms | single-use `ResumeTicket` expiry; `channel-reload-ticket-expired` |
| `auth.jwksFetchTimeoutMs` | 5000 | ms | bounded JWKS fetch/kid flood (`oidc-claim-refused`) |
| `auth.jwksMaxBytes` | 524288 | bytes | bounded JWKS fetch/kid flood (`oidc-claim-refused`) |
| `auth.jwksMaxKeys` | 64 | keys | bounded JWKS fetch/kid flood (`oidc-claim-refused`) |
| `auth.clockSkewMaxMs` | 60000 | ms | bounded clock skew |
| `auth.sessionsStoreMaxBytes` | 1048576 | bytes | file-size caps/rotation refusal |
| `auth.agentsStoreMaxBytes` | 1048576 | bytes | file-size caps/rotation refusal |
| `auth.auditStoreMaxBytes` | 8388608 | bytes | file-size caps/rotation refusal |
| `auth.securityRecordStoreMaxBytes` | 1048576 | bytes | file-size caps; `security-malformed`/`config-invalid` |
| `auth.operatorSettingsStoreMaxBytes` | 1048576 | bytes | file-size caps; `security-malformed`/`config-invalid` |
| `auth.vaultStoreMaxBytes` | 16777216 | bytes | file-size caps; `vault-unavailable`/`security-malformed`/`config-invalid` |
| `auth.securitySeedMaxBytes` | 65536 | bytes | file-size caps; `vault-unavailable`/`security-malformed`/`config-invalid` |
| `public.maxRequestBytes` | 1048576 | bytes | `refuse:channel-payload-invalid` |
| `public.maxResponseBytes` | 4194304 | bytes | bounded refusal/close |
| `public.maxSlugBytes` | 128 | bytes | `refuse:public-slug-refused` |
| `public.maxPathBytes` | 1024 | bytes | `refuse:path-refused` |
| `public.maxPathDepth` | 16 | segments | `refuse:path-refused` |
| `public.maxAssetBytes` | 4194304 | bytes | `refuse:content-store-body-refused` |
| `public.maxUnitBytes` | 67108864 | bytes | `refuse:content-store-limit-refused` |
| `public.maxAssetsPerUnit` | 512 | assets | `refuse:content-store-limit-refused` |
| `public.maxContentTypeBytes` | 128 | bytes | `refuse:content-store-type-refused` |
| `public.maxRenderBytes` | 4194304 | bytes | `refuse:public-presentation-refused` |
| `public.renderTimeoutMs` | 10000 | ms | `refuse:public-presentation-refused` |
| `public.maxPresentationBytes` | 65536 | bytes | `refuse:public-presentation-refused` |
| `public.allowedHostsMax` | 64 | hosts | `refuse:host-origin-refused` |
| `public.maxConcurrentRequests` | 128 | requests | `refuse:channel-busy` |
| `public.requestsPerSecPerIp` | 100 | requests | `refuse:channel-rate-limited` |
| `public.rateBurst` | 200 | requests | `refuse:channel-rate-limited` |
| `public.assetCacheMaxAgeSec` | 86400 | s | policy: content-hashed assets immutable; HTML/projection no-store |
| `guest.sessionTtlMs` | 3600000 | ms | `guest-session-expired`; guest cookie Max-Age=floor(guest.sessionTtlMs/1000) |
| `guest.sessionIdleTtlMs` | 900000 | ms | `guest-session-expired` |
| `guest.sessionRotationIntervalMs` | 900000 | ms | rotate token; old token `guest-session-invalid` |
| `guest.sessionMaxActive` | 1024 | sessions | `refuse:guest-session-refused` |
| `guest.sessionMaxPerIp` | 64 | sessions | `refuse:guest-session-refused` |
| `guest.sessionOutstandingMax` | 1 | session per cookie jar | serialize; `refuse:guest-session-refused` |
| `guest.sessionIssueRatePerMinutePerIp` | 60 | requests/min | `refuse:channel-rate-limited` |
| `guest.sessionIssueBurst` | 120 | requests | `refuse:channel-rate-limited` |
| `guest.requestsPerSecPerSession` | 50 | requests | `refuse:channel-rate-limited` |
| `guest.rateBurst` | 100 | requests | `refuse:channel-rate-limited` |
| `guest.sessionStoreMaxBytes` | 4194304 | bytes | `refuse:guest-session-refused` / `storage-failed` |
| `guest.sessionRecordMaxBytes` | 16384 | bytes | `refuse:guest-session-invalid` |
| `guest.sweepIntervalMs` | 60000 | ms | sweep expired/revoked guest sessions |
| `guest.sweepLimitMax` | 256 | records | bounded sweep continuation |
| `tls.handshakeTimeoutMs` | 10000 | ms | close connection; `tls-certificate-unavailable` |
| `tls.acmeOrderTimeoutMs` | 30000 | ms | `refuse:tls-acme-failed` |
| `tls.acmeRenewBeforeDays` | 30 | days | trigger renewal; failure `tls-acme-failed` |
| `tls.acmeOrdersPerHour` | 12 | orders | `refuse:tls-acme-failed` |
| `tls.maxDomains` | 64 | domains | `refuse:tls-domain-conflict` |
| `tls.maxCertificateBytes` | 65536 | bytes | `refuse:tls-certificate-unavailable` |
| `tls.maxPrivateKeyBytes` | 16384 | bytes | `refuse:tls-certificate-unavailable` |
| `tls.hstsMaxAgeSec` | 31536000 | s | policy: HSTS max-age when TLS active |
| `tls.trustedProxyMaxCidrs` | 64 | entries | `refuse:config-invalid` |
| `tls.trustedProxyMaxHops` | 8 | hops | `refuse:trusted-proxy-refused` |
| `tls.forwardedProtoHeaderMaxBytes` | 64 | bytes | `refuse:trusted-proxy-refused` |
| `tls.configStoreMaxBytes` | 1048576 | bytes | `refuse:config-invalid` |
| `tls.acmeAccountStoreMaxBytes` | 65536 | bytes | `refuse:config-invalid` |
| `bundle.maxBundleBytes` | 67108864 | bytes | `refuse:bundle-limit-refused` |
| `bundle.maxManifestBytes` | 1048576 | bytes | `refuse:bundle-malformed` |
| `bundle.maxSignatureBytes` | 65536 | bytes | `refuse:bundle-malformed` |
| `bundle.maxArtifacts` | 256 | artifacts | `refuse:bundle-limit-refused` |
| `bundle.maxFiles` | 4096 | files | `refuse:bundle-limit-refused` |
| `bundle.maxPathBytes` | 1024 | bytes | `refuse:path-refused` |
| `bundle.maxPathDepth` | 16 | segments | `refuse:path-refused` |
| `bundle.maxAppNamespaceBytes` | 128 | bytes | `refuse:bundle-namespace-refused` |
| `bundle.maxPublisherKeys` | 256 | keys | `refuse:config-invalid` / `bundle-publisher-untrusted` |
| `bundle.maxTrustRecords` | 256 | records | `refuse:config-invalid` |
| `bundle.trustStoreMaxBytes` | 1048576 | bytes | `refuse:config-invalid` |
| `bundle.verifyTimeoutMs` | 30000 | ms | `refuse:bundle-install-refused` |
| `bundle.installRatePerMinute` | 10 | installs | `refuse:bundle-install-refused` |
| `bridge.connectTimeoutMs` | 15000 | ms | `refuse:bridge-connect-failed` |
| `bridge.handshakeTimeoutMs` | 10000 | ms | `refuse:bridge-auth-failed` |
| `bridge.keepaliveIntervalMs` | 30000 | ms | missed keepalive -> `bridge-connect-failed` |
| `bridge.keepaliveTimeoutMs` | 90000 | ms | `refuse:bridge-connect-failed` |
| `bridge.reconnectBackoffMinMs` | 1000 | ms | backoff floor |
| `bridge.reconnectBackoffMaxMs` | 60000 | ms | backoff ceiling |
| `bridge.reconnectJitterRatio` | 0.2 | ratio | jitter |
| `bridge.reconnectMaxAttempts` | 10 | attempts | state `failed` |
| `bridge.maxTargets` | 16 | targets | `refuse:bridge-target-invalid` |
| `bridge.maxMessageBytes` | 1048576 | bytes | `refuse:bridge-connect-failed` / close |
| `bridge.maxQueuedFrames` | 256 | frames | close/backpressure |
| `bridge.maxStaticAddressBytes` | 512 | bytes | `refuse:bridge-static-address-unavailable` |
| `bridge.certRefreshIntervalMs` | 300000 | ms | reload vault cert refs; failure `bridge-auth-failed` |
| `admin.maxRoutes` | 64 | routes | `refuse:admin-route-collision` |
| `admin.maxPanels` | 64 | panels | `refuse:admin-panel-invalid` |
| `admin.maxRoutesPerModule` | 16 | routes | `refuse:admin-route-collision` |
| `admin.maxPanelsPerModule` | 8 | panels | `refuse:admin-panel-invalid` |
| `admin.routeMaxPathBytes` | 256 | bytes | `refuse:admin-route-invalid` / `path-refused` |
| `admin.routeMaxMethods` | 8 | methods | `refuse:admin-route-invalid` |
| `admin.panelMaxBytes` | 262144 | bytes | `refuse:admin-panel-invalid` |
| `admin.panelRegistrationMaxBytes` | 65536 | bytes | `refuse:admin-panel-invalid` |
| `admin.panelRenderTimeoutMs` | 5000 | ms | `refuse:panel-unreachable` / `admin-panel-invalid` |
| `admin.routeRatePerMinute` | 120 | requests | `refuse:channel-rate-limited` |
| `admin.panelMaxSections` | 64 | sections | `refuse:admin-panel-invalid` |
| `contentStore.maxAssetBytes` | 4194304 | bytes | `refuse:content-store-body-refused` |
| `contentStore.maxUnitBytes` | 67108864 | bytes | `refuse:content-store-limit-refused` |
| `contentStore.maxAssetsPerUnit` | 512 | assets | `refuse:content-store-limit-refused` |
| `contentStore.maxHostedUnits` | 10000 | units | `refuse:content-store-limit-refused` |
| `contentStore.maxPathBytes` | 1024 | bytes | `refuse:content-store-path-refused` |
| `contentStore.maxPathDepth` | 16 | segments | `refuse:content-store-path-refused` |
| `contentStore.maxSegmentBytes` | 255 | bytes | `refuse:content-store-path-refused` |
| `contentStore.maxListingEntries` | 10000 | entries | `refuse:content-store-limit-refused` |
| `contentStore.maxListingBytes` | 2097152 | bytes | `refuse:content-store-limit-refused` |
| `contentStore.maxContentTypeBytes` | 128 | bytes | `refuse:content-store-type-refused` |
| `contentStore.maxUnitMetadataBytes` | 1048576 | bytes | `refuse:content-store-limit-refused` |
| `contentStore.writeRatePerSec` | 50 | writes | `refuse:content-store-limit-refused` |
| `contentStore.writeBurst` | 100 | writes | `refuse:content-store-limit-refused` |
| `contentStore.globalTempMaxBytes` | 16777216 | bytes | `refuse:content-store-limit-refused` |
| `contentStore.perUnitTempMaxBytes` | 8388608 | bytes | `refuse:content-store-limit-refused` |
| `contentStore.quotaPolicy` | none-monitored | policy | policy: no per-root quota; disk policy + monitoring |
| `contentStore.usageReportIntervalMs` | 300000 | ms | status/metrics usage sample |
| `contentStore.usageAlertBytes` | 1073741824 | bytes | alert/status metric |
| `contentStore.freeSpaceReserveBytes` | 268435456 | bytes | reserve; ENOSPC mapped named refusal/alert |
| `contentStore.optionalQuotaBytes` | 0 | bytes | 0 = disabled default; deployment opt-in |

### Input-only LIMITS aliases

`channel.dialogue.maxTransferBytes`, `channel.dialogueGrantTtlMs`, `channel.dialogueTransferChunkBytes`, `channel.floorStreamsMaxConcurrent`, `channel.idempotencyCacheEntries`, `channel.maxPendingSyncParticipantsPerSession`, `channel.persistenceMaxBodyBytes`, `channel.persistenceMaxListingEntries`, `channel.pollWaitersMaxPerSession`, `channel.queue.maxBytesPerTab`, `channel.queue.maxItemsPerTab`, `channel.rateBurstPerPrincipal`, `channel.replayMaxBytes`, `channel.replayMaxEntries`, `channel.rest.maxBodyBytes`, `channel.rpcDefaultTimeoutMs`, `channel.rpcResultCacheBytesSession`, `channel.rpcResultCacheEntries`, `channel.ws.maxFrameBytes`, `channel.ws.maxMessageBytes`, `channel.wsMaxConnectionsPerHost`, `channel.wsNonceMaxAgeMs`, `journal.floorBodyCacheGlobalMaxBytes`, `journal.maxModuleEventBytes`, `journal.maxModuleEventDepth`, `journal.maxModuleFileAccessPerSec`, `journal.maxModuleRateBurst`, `journal.maxModuleRatePerSec`, `moduleChannel.brokerBytesMax`, `moduleChannel.brokerRowsMax`, `moduleChannel.eventPayloadMaxBytes`, `moduleChannel.eventPayloadMaxDepth`, `moduleChannel.eventStringMaxBytes`, `moduleChannel.onDeliveryPendingBytes`, `moduleChannel.perModuleDeliveryRatePerSec`, `moduleChannel.perModuleEventRatePerSec`, `moduleChannel.perModuleIdempotencyEntries`, `moduleChannel.storeChangedCoalesceMs`, `moduleChannel.subscriberCooldownMs`, `moduleChannel.subscriberTimeoutMs`, `pending.maxControlRecords`, `service.envMaxBytes`, `service.envMaxCount`, `service.lifecycleArgMaxBytes`, `service.perModuleRequestRateBurst`, `service.perModuleRequestRatePerSec`, `workspace.contributionMaxBytes`
