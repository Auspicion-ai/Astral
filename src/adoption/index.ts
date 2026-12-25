/**
 * Astral — green adoption adapters over the local Provident-Node instance.
 *
 * These wrappers consume the real Provident-Node foundation implementations
 * (local project instance under node_modules/provident-node; no production npm
 * release yet) behind stable Astral-side factories. The standalone in-memory
 * reference harness remains available for Astral’s own tests.
 */
export {
  createScopedServiceCredentialService as createAstralScopedCredentialService,
} from 'provident-node/dist/host/auth/astral/index.js';
export {
  createPublicViewerSessionService as createAstralPublicViewerSessionService,
  createBundleTrustService as createAstralBundleTrustService,
  createAdminRoutePanelRegistry as createAstralAdminRoutePanelRegistry,
} from 'provident-node/dist/host/auth/astral/index.js';
export {
  createContentAssetStore as createAstralContentStore,
} from 'provident-node/dist/host/content/index.js';
export {
  createPublicContentProvider as createAstralPublicContentProvider,
} from 'provident-node/dist/host/modules/content.js';
export {
  createModuleIngestionProvider as createAstralModuleIngestionProvider,
} from 'provident-node/dist/host/modules/ingestion.js';
export {
  createBridgeRuntime as createAstralBridgeRuntime,
  validateHostTlsConfiguration as validateAstralHostTlsConfiguration,
  validateTrustedProxyRequest as validateAstralTrustedProxyRequest,
} from 'provident-node/dist/host/runtime/index.js';
export {
  resolvePublicHostConfig as resolveAstralPublicHostConfig,
  validatePublicHostSeparation as validateAstralPublicHostSeparation,
} from 'provident-node/dist/shared/index.js';
export {
  validateHostedUnitMetadata as validateAstralHostedUnitMetadata,
  validateToolExposureMetadata as validateAstralToolExposureMetadata,
  filterMcpExposedTools as filterAstralMcpExposedTools,
  validateSignedBundleManifest as validateAstralSignedBundleManifest,
  computeBundleAssemblyDigest as computeAstralBundleAssemblyDigest,
  createHostSubsystemContext as createAstralHostSubsystemContext,
} from 'provident-node/dist/shared/index.js';
