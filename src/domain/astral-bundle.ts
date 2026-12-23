/**
 * Astral — module bundle descriptor builder + Firmament projection descriptor
 * (Unit I / AR-08 / D-AST-05/06).
 *
 * Produces a public-key/descriptor-only manifest (no private keys, no network)
 * and validates the combined-assembly/projection interface consumed by
 * Provident-Node/Firmament.
 */
import { createHash } from 'node:crypto';
import { canonicalStringify } from './hash';
import { computeBundleAssemblyDigest, BundleError, type SignedBundleManifest } from './bundle';
import { validateBridgeTarget, type BridgeTarget } from '../reference/bridge';

export const ASTRAL_MODULE_OWNED_MODULES: readonly string[] = [
  'astral.webhost',
  'astral.studio',
  'astral.public',
];

export type BundleArtifacts = Record<string, string | Uint8Array>;

export interface CreateAstralBundleManifestOptions {
  bundleId?: string;
  version: string;
  publisherKeyId: string;
  artifacts: BundleArtifacts;
  signature?: string;
  issuedAt?: string;
  description?: string;
  minHostVersion?: string;
}

function sha256Hex(input: string | Uint8Array): string {
  return createHash('sha256').update(input).digest('hex');
}

function contentBytes(content: string | Uint8Array): Buffer {
  return typeof content === 'string' ? Buffer.from(content, 'utf8') : Buffer.from(content);
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function rejectSecrets(input: Record<string, unknown>): void {
  for (const [key, value] of Object.entries(input)) {
    if (/private[-_]?key|secret|password|passphrase/i.test(key)) {
      throw new BundleError('secret-value-refused', 'Secret material is not admitted');
    }
    if (typeof value === 'string' && /PRIVATE KEY/.test(value)) {
      throw new BundleError('secret-value-refused', 'Secret material is not admitted');
    }
  }
}

export function createAstralBundleManifest(
  input: CreateAstralBundleManifestOptions,
): SignedBundleManifest {
  if (!isPlainObject(input)) {
    throw new BundleError('bundle-malformed', 'Malformed bundle descriptor input');
  }
  rejectSecrets(input as unknown as Record<string, unknown>);
  const options = input as unknown as Record<string, unknown>;
  if (
    typeof input.version !== 'string' ||
    input.version.length === 0 ||
    typeof input.publisherKeyId !== 'string' ||
    input.publisherKeyId.length === 0 ||
    !isPlainObject(input.artifacts)
  ) {
    throw new BundleError('bundle-malformed', 'Missing required bundle descriptor fields');
  }
  const artifacts = input.artifacts;
  const artifactDigests = Object.keys(artifacts)
    .sort()
    .map((path) => sha256Hex(contentBytes(artifacts[path])));

  const base: Record<string, unknown> = {
    schemaVersion: 1,
    bundleId:
      typeof options.bundleId === 'string' && options.bundleId.length > 0
        ? options.bundleId
        : 'astral-module',
    appNamespace: 'astral',
    version: input.version,
    publisherKeyId: input.publisherKeyId,
    signatureAlgorithm: 'ed25519',
    artifactDigests,
    ownedModules: [...ASTRAL_MODULE_OWNED_MODULES],
  };
  if (typeof options.issuedAt === 'string') base.issuedAt = options.issuedAt;
  if (typeof options.description === 'string') base.description = options.description;
  if (typeof options.minHostVersion === 'string') base.minHostVersion = options.minHostVersion;

  const manifestDigest = sha256Hex(canonicalStringify(base));
  const assemblyDigest = computeBundleAssemblyDigest({
    bundleId: base.bundleId as string,
    appNamespace: base.appNamespace as string,
    manifestDigest,
    artifactDigests,
    ownedModules: base.ownedModules as string[],
  }).digest;
  return {
    ...(base as unknown as SignedBundleManifest),
    manifestDigest,
    assemblyDigest,
    signature: typeof options.signature === 'string' ? options.signature : '',
  };
}

export type FirmamentProjectionMode =
  | 'own-webhost'
  | 'sideloaded-combined'
  | 'local-web-app-tunnel';

export interface FirmamentProjectionDescriptor {
  target: BridgeTarget;
  publicHost: string;
  mode: FirmamentProjectionMode;
  assemblyDigest?: string;
}

const PROJECTION_MODES = new Set<FirmamentProjectionMode>([
  'own-webhost',
  'sideloaded-combined',
  'local-web-app-tunnel',
]);

export function validateFirmamentProjection(input: unknown): FirmamentProjectionDescriptor {
  if (!isPlainObject(input)) {
    throw new BundleError('value-not-admitted', 'Malformed projection descriptor');
  }
  rejectSecrets(input);
  const allowed = new Set(['target', 'publicHost', 'mode', 'assemblyDigest']);
  for (const key of Object.keys(input)) {
    if (!allowed.has(key)) {
      throw new BundleError('value-not-admitted', 'Unrecognized projection field');
    }
  }
  const target = validateBridgeTarget(input.target);
  if (typeof input.publicHost !== 'string' || input.publicHost.length === 0) {
    throw new BundleError('value-not-admitted', 'Invalid publicHost');
  }
  if (typeof input.mode !== 'string' || !PROJECTION_MODES.has(input.mode as FirmamentProjectionMode)) {
    throw new BundleError('value-not-admitted', 'Invalid projection mode');
  }
  if (
    input.assemblyDigest !== undefined &&
    (typeof input.assemblyDigest !== 'string' || !/^[0-9a-f]{64}$/.test(input.assemblyDigest))
  ) {
    throw new BundleError('value-not-admitted', 'Invalid assemblyDigest');
  }
  if (input.mode === 'sideloaded-combined' && input.assemblyDigest === undefined) {
    throw new BundleError('value-not-admitted', 'sideloaded-combined requires assemblyDigest');
  }
  const descriptor: FirmamentProjectionDescriptor = {
    target,
    publicHost: input.publicHost,
    mode: input.mode as FirmamentProjectionMode,
  };
  if (input.assemblyDigest !== undefined) descriptor.assemblyDigest = input.assemblyDigest;
  return descriptor;
}
