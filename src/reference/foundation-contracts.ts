/**
 * Astral — foundation reference-layer canonical constants (Unit E).
 *
 * Mirrors the approved Provident-Node foundation `shared-contracts` canonical
 * census values relevant to the Astral standalone reference harness. These are
 * reference constants, not a claim that Astral owns the production foundation;
 * production ownership remains Provident-Node (`AST-IMPL-REFERENCE-ADAPTERS`).
 */

/** Canonical public guest session cookie name (handoff contracts.json). */
export const GUEST_COOKIE_NAME = 'provident_guest_session';

/** Canonical public authenticated-viewer session cookie name (D-43 / canonical contracts). */
export const PUBLIC_VIEWER_COOKIE_NAME = 'provident_public_viewer_session';

/** Closed scoped suite service scope registry (D-41 / canonical contracts; phase 1). */
export const SCOPED_SERVICE_SCOPES = Object.freeze(['astral:push'] as const);
export type ScopedServiceScope = (typeof SCOPED_SERVICE_SCOPES)[number];

/**
 * Canonical numeric limit/default values (keyed by canonical key string).
 * Values mirror `docs/handoff/2026-12-23-astral-firmament/provident-node/
 * strata/canonical/limits.json`.
 */
export const FOUNDATION_LIMITS: Record<string, number> = {
  'public.maxRequestBytes': 1048576,
  'public.maxResponseBytes': 4194304,
  'public.maxSlugBytes': 128,
  'public.maxPathBytes': 1024,
  'public.maxPathDepth': 16,
  'public.maxAssetBytes': 4194304,
  'public.maxUnitBytes': 67108864,
  'public.maxAssetsPerUnit': 512,
  'public.maxContentTypeBytes': 128,
  'public.maxRenderBytes': 4194304,
  'public.renderTimeoutMs': 10000,
  'public.maxPresentationBytes': 65536,
  'public.allowedHostsMax': 64,
  'public.maxConcurrentRequests': 128,
  'public.requestsPerSecPerIp': 100,
  'public.rateBurst': 200,
  'public.assetCacheMaxAgeSec': 86400,
  'guest.sessionTtlMs': 3600000,
  'guest.sessionIdleTtlMs': 900000,
  'guest.sessionRotationIntervalMs': 900000,
  'guest.sessionMaxActive': 1024,
  'guest.sessionMaxPerIp': 64,
  'guest.sessionOutstandingMax': 1,
  'guest.sessionIssueRatePerMinutePerIp': 60,
  'guest.sessionIssueBurst': 120,
  'guest.requestsPerSecPerSession': 50,
  'guest.rateBurst': 100,
  'guest.sessionStoreMaxBytes': 4194304,
  'guest.sessionRecordMaxBytes': 16384,
  'guest.sweepIntervalMs': 60000,
  'guest.sweepLimitMax': 256,
  'tls.handshakeTimeoutMs': 10000,
  'tls.acmeOrderTimeoutMs': 30000,
  'tls.acmeRenewBeforeDays': 30,
  'tls.acmeOrdersPerHour': 12,
  'tls.maxDomains': 64,
  'tls.maxCertificateBytes': 65536,
  'tls.maxPrivateKeyBytes': 16384,
  'tls.hstsMaxAgeSec': 31536000,
  'tls.trustedProxyMaxCidrs': 64,
  'tls.trustedProxyMaxHops': 8,
  'tls.forwardedProtoHeaderMaxBytes': 64,
  'tls.configStoreMaxBytes': 1048576,
  'tls.acmeAccountStoreMaxBytes': 65536,
  'bundle.maxBundleBytes': 67108864,
  'bundle.maxManifestBytes': 1048576,
  'bundle.maxSignatureBytes': 65536,
  'bundle.maxArtifacts': 256,
  'bundle.maxFiles': 4096,
  'bundle.maxPathBytes': 1024,
  'bundle.maxPathDepth': 16,
  'bundle.maxAppNamespaceBytes': 128,
  'bundle.maxPublisherKeys': 256,
  'bundle.maxTrustRecords': 256,
  'bundle.trustStoreMaxBytes': 1048576,
  'bundle.verifyTimeoutMs': 30000,
  'bundle.installRatePerMinute': 10,
  'bridge.connectTimeoutMs': 15000,
  'bridge.handshakeTimeoutMs': 10000,
  'bridge.keepaliveIntervalMs': 30000,
  'bridge.keepaliveTimeoutMs': 90000,
  'bridge.reconnectBackoffMinMs': 1000,
  'bridge.reconnectBackoffMaxMs': 60000,
  'bridge.reconnectJitterRatio': 0.2,
  'bridge.reconnectMaxAttempts': 10,
  'bridge.maxTargets': 16,
  'bridge.maxMessageBytes': 1048576,
  'bridge.maxQueuedFrames': 256,
  'bridge.maxStaticAddressBytes': 512,
  'bridge.certRefreshIntervalMs': 300000,
  'admin.maxRoutes': 64,
  'admin.maxPanels': 64,
  'admin.maxRoutesPerModule': 16,
  'admin.maxPanelsPerModule': 8,
  'admin.routeMaxPathBytes': 256,
  'admin.routeMaxMethods': 8,
  'admin.panelMaxBytes': 262144,
  'admin.panelRegistrationMaxBytes': 65536,
  'admin.panelRenderTimeoutMs': 5000,
  'admin.routeRatePerMinute': 120,
  'admin.panelMaxSections': 64,
  'contentStore.maxAssetBytes': 4194304,
  'contentStore.maxUnitBytes': 67108864,
  'contentStore.maxAssetsPerUnit': 512,
  'contentStore.maxHostedUnits': 10000,
  'contentStore.maxPathBytes': 1024,
  'contentStore.maxPathDepth': 16,
  'contentStore.maxSegmentBytes': 255,
  'contentStore.maxListingEntries': 10000,
  'contentStore.maxListingBytes': 2097152,
  'contentStore.maxContentTypeBytes': 128,
  'contentStore.maxUnitMetadataBytes': 1048576,
  'contentStore.writeRatePerSec': 50,
  'contentStore.writeBurst': 100,
  'contentStore.globalTempMaxBytes': 16777216,
  'contentStore.perUnitTempMaxBytes': 8388608,
  'contentStore.usageReportIntervalMs': 300000,
  'contentStore.usageAlertBytes': 1073741824,
  'contentStore.freeSpaceReserveBytes': 268435456,
  'contentStore.optionalQuotaBytes': 0,
  'scopedService.tokenMinBytes': 32,
  'scopedService.tokenMaxBytes': 512,
  'scopedService.maxCredentials': 1024,
  'scopedService.credentialRecordMaxBytes': 8192,
  'scopedService.defaultLifetimeMs': 2592000000,
  'scopedService.maxLifetimeMs': 7776000000,
  'scopedService.provisionRatePerMinute': 30,
  'ingest.maxRequestBytes': 1048576,
  'ingest.maxResponseBytes': 1048576,
  'ingest.timeoutMs': 15000,
  'ingest.maxConcurrentRequests': 64,
  'ingest.requestsPerSecPerCredential': 50,
  'ingest.rateBurst': 100,
  'viewer.sessionTtlMs': 3600000,
  'viewer.sessionIdleTtlMs': 900000,
  'viewer.sessionRotationIntervalMs': 900000,
  'viewer.sessionMaxActive': 1024,
  'viewer.sessionMaxPerHost': 64,
  'viewer.sessionOutstandingMax': 1,
  'viewer.sessionIssueRatePerMinutePerIp': 60,
  'viewer.sessionIssueBurst': 120,
  'viewer.requestsPerSecPerSession': 50,
  'viewer.rateBurst': 100,
  'viewer.sessionStoreMaxBytes': 4194304,
  'viewer.sessionRecordMaxBytes': 16384,
  'viewer.sweepIntervalMs': 60000,
  'viewer.sweepLimitMax': 256,
  'viewer.claimMaxBytes': 16384,
};

/** Convenience accessor for a canonical numeric limit. */
export function foundationLimit(key: string): number {
  const value = FOUNDATION_LIMITS[key];
  if (value === undefined) {
    throw new Error(`Unknown foundation limit: ${key}`);
  }
  return value;
}
