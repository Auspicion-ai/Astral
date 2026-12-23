/**
 * Astral — signed-bundle Ed25519 verification + trust/install reference store
 * (Unit I / AR-08 / D-AST-05; foundation gap GAP-18).
 *
 * Production module-system/packaging ownership stays in Provident-Node; this
 * reference adapter verifies public-key-only Ed25519 signatures and maintains
 * in-memory trust/install records. Private signing keys are never accepted or
 * stored, and no filesystem module installer is implemented here.
 */
import { createHash, createPublicKey, verify as cryptoVerify } from 'node:crypto';
import { canonicalStringify } from './hash';
import { FOUNDATION_LIMITS } from '../reference/foundation-contracts';

export type BundleArtifacts = Record<string, string | Uint8Array>;

export class BundleError extends Error {
  readonly reason: string;
  constructor(reason: string, message = reason) {
    super(message);
    this.name = 'BundleError';
    this.reason = reason;
  }
}

export interface SignedBundleManifest {
  schemaVersion: 1;
  bundleId: string;
  appNamespace: string;
  version: string;
  publisherKeyId: string;
  signatureAlgorithm: 'ed25519';
  signature: string;
  manifestDigest: string;
  artifactDigests: string[];
  ownedModules: string[];
  issuedAt?: string;
  description?: string;
  assemblyDigest?: string;
  minHostVersion?: string;
  bundleFileCount?: number;
}

export interface BundleTrustRecord {
  schemaVersion: 1;
  publisherKeyId: string;
  algorithm: 'ed25519';
  publicKey: string;
  publicKeyFormat?: string;
  state: 'active' | 'revoked';
  addedAt: string;
  addedBy: string;
  version: number;
  label?: string;
  appNamespaces?: string[];
  notBefore?: string;
  notAfter?: string;
  revokedAt?: string;
  revokedBy?: string;
  reason?: string;
}

export interface BundleInstallRecord {
  schemaVersion: 1;
  bundleId: string;
  appNamespace: string;
  manifestDigest: string;
  artifactDigests: string[];
  publisherKeyId: string;
  assemblyDigest: string;
  verifiedAt: string;
  state: 'installed' | 'enabled' | 'disabled';
  version: number;
  installedAt?: string;
  enabledAt?: string;
  disabledAt?: string;
  refusal?: string;
  commitRef?: string;
}

export interface BundleAssemblyInput {
  bundleId: string;
  appNamespace: string;
  manifestDigest: string;
  artifactDigests: string[];
  ownedModules: string[];
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function contentBytes(content: string | Uint8Array): Buffer {
  return typeof content === 'string' ? Buffer.from(content, 'utf8') : Buffer.from(content);
}

function sha256Hex(input: string | Uint8Array): string {
  return createHash('sha256').update(input).digest('hex');
}

function canonicalJson(value: unknown): string {
  return canonicalStringify(value);
}

function hasSecretField(obj: Record<string, unknown>, allow = new Set<string>()): boolean {
  for (const [key, value] of Object.entries(obj)) {
    if (allow.has(key)) continue;
    if (/private[-_]?key|secret|password|passphrase/i.test(key)) return true;
    if (typeof value === 'string' && /PRIVATE KEY/.test(value)) return true;
  }
  return false;
}

export function computeBundleAssemblyDigest(
  input: BundleAssemblyInput,
): { algorithm: 'sha256'; digest: string } {
  const payload = {
    bundleId: input.bundleId,
    appNamespace: input.appNamespace,
    manifestDigest: input.manifestDigest,
    artifactDigests: [...input.artifactDigests],
    ownedModules: [...input.ownedModules],
  };
  return {
    algorithm: 'sha256',
    digest: sha256Hex(canonicalJson(payload)),
  };
}

const MANIFEST_FIELDS = new Set([
  'schemaVersion',
  'bundleId',
  'appNamespace',
  'version',
  'publisherKeyId',
  'signatureAlgorithm',
  'signature',
  'manifestDigest',
  'artifactDigests',
  'ownedModules',
  'issuedAt',
  'description',
  'assemblyDigest',
  'minHostVersion',
  'bundleFileCount',
]);

function isHex64(v: unknown): v is string {
  return typeof v === 'string' && /^[0-9a-f]{64}$/.test(v);
}

function validateManifestShape(input: unknown): SignedBundleManifest {
  if (!isPlainObject(input)) {
    throw new BundleError('bundle-malformed', 'Malformed bundle manifest');
  }
  if (hasSecretField(input)) {
    throw new BundleError('secret-value-refused', 'Secret material is not admitted');
  }
  // Size bound before deeper checks.
  const maxManifestBytes = FOUNDATION_LIMITS['bundle.maxManifestBytes'] ?? 1048576;
  if (Buffer.byteLength(JSON.stringify(input), 'utf8') > maxManifestBytes) {
    throw new BundleError('bundle-limit-refused', 'Manifest exceeds size limit');
  }
  for (const key of Object.keys(input)) {
    if (!MANIFEST_FIELDS.has(key)) {
      throw new BundleError('bundle-malformed', 'Unrecognized manifest field');
    }
  }
  if (
    input.schemaVersion !== 1 ||
    typeof input.bundleId !== 'string' ||
    input.bundleId.length === 0 ||
    typeof input.appNamespace !== 'string' ||
    input.appNamespace.length === 0 ||
    typeof input.version !== 'string' ||
    input.version.length === 0 ||
    typeof input.publisherKeyId !== 'string' ||
    input.publisherKeyId.length === 0 ||
    input.signatureAlgorithm !== 'ed25519' ||
    typeof input.signature !== 'string' ||
    !isHex64(input.manifestDigest) ||
    !Array.isArray(input.artifactDigests) ||
    !input.artifactDigests.every(isHex64) ||
    !Array.isArray(input.ownedModules) ||
    !input.ownedModules.every((m) => typeof m === 'string' && m.length > 0) ||
    (input.assemblyDigest !== undefined && !isHex64(input.assemblyDigest)) ||
    (input.issuedAt !== undefined && typeof input.issuedAt !== 'string') ||
    (input.description !== undefined && typeof input.description !== 'string') ||
    (input.minHostVersion !== undefined && typeof input.minHostVersion !== 'string') ||
    (input.bundleFileCount !== undefined && typeof input.bundleFileCount !== 'number')
  ) {
    throw new BundleError('bundle-malformed', 'Malformed bundle manifest');
  }
  const maxArtifacts = FOUNDATION_LIMITS['bundle.maxArtifacts'] ?? 256;
  if (input.artifactDigests.length > maxArtifacts) {
    throw new BundleError('bundle-limit-refused', 'Too many artifacts');
  }
  const maxSignatureBytes = FOUNDATION_LIMITS['bundle.maxSignatureBytes'] ?? 65536;
  if (Buffer.byteLength(input.signature, 'utf8') > maxSignatureBytes) {
    throw new BundleError('bundle-limit-refused', 'Signature exceeds size limit');
  }
  return input as unknown as SignedBundleManifest;
}

function validateTrustRecord(input: unknown): BundleTrustRecord {
  if (!isPlainObject(input)) {
    throw new BundleError('bundle-malformed', 'Malformed trust record');
  }
  if (hasSecretField(input)) {
    throw new BundleError('secret-value-refused', 'Private key material is not admitted');
  }
  const allowed = new Set([
    'schemaVersion',
    'publisherKeyId',
    'algorithm',
    'publicKey',
    'publicKeyFormat',
    'state',
    'addedAt',
    'addedBy',
    'version',
    'label',
    'appNamespaces',
    'notBefore',
    'notAfter',
    'revokedAt',
    'revokedBy',
    'reason',
  ]);
  for (const key of Object.keys(input)) {
    if (!allowed.has(key)) {
      throw new BundleError('bundle-malformed', 'Unrecognized trust record field');
    }
  }
  if (
    input.schemaVersion !== 1 ||
    typeof input.publisherKeyId !== 'string' ||
    input.publisherKeyId.length === 0 ||
    input.algorithm !== 'ed25519' ||
    typeof input.publicKey !== 'string' ||
    input.publicKey.length === 0 ||
    (input.publicKeyFormat !== undefined && typeof input.publicKeyFormat !== 'string') ||
    (input.state !== 'active' && input.state !== 'revoked') ||
    typeof input.addedAt !== 'string' ||
    typeof input.addedBy !== 'string' ||
    input.addedBy.length === 0 ||
    typeof input.version !== 'number' ||
    !Number.isInteger(input.version) ||
    input.version < 1 ||
    (input.appNamespaces !== undefined &&
      (!Array.isArray(input.appNamespaces) ||
        !input.appNamespaces.every((x) => typeof x === 'string')))
  ) {
    throw new BundleError('bundle-malformed', 'Malformed trust record');
  }
  return { ...(input as unknown as BundleTrustRecord) };
}

export class BundleTrustStore {
  private readonly records = new Map<string, BundleTrustRecord>();

  add(input: BundleTrustRecord): BundleTrustRecord {
    const record = validateTrustRecord(input);
    this.records.set(record.publisherKeyId, record);
    return { ...record };
  }

  revoke(publisherKeyId: string): void {
    const existing = this.records.get(publisherKeyId);
    if (!existing) {
      throw new BundleError('bundle-publisher-untrusted', 'Unknown publisher key');
    }
    existing.state = 'revoked';
    existing.revokedAt = new Date().toISOString();
  }

  get(publisherKeyId: string): BundleTrustRecord | undefined {
    const record = this.records.get(publisherKeyId);
    return record ? { ...record } : undefined;
  }

  list(): BundleTrustRecord[] {
    return [...this.records.values()].map((r) => ({
      ...r,
      ...(r.appNamespaces ? { appNamespaces: [...r.appNamespaces] } : {}),
    }));
  }
}

function manifestDigestOf(manifest: Record<string, unknown>): string {
  const {
    signature: _signature,
    manifestDigest: _manifestDigest,
    assemblyDigest: _assemblyDigest,
    ...core
  } = manifest;
  return sha256Hex(canonicalJson(core));
}

function verifySignature(manifest: SignedBundleManifest, publicKeyPem: string): void {
  const { signature, ...payload } = manifest as unknown as Record<string, unknown>;
  if (
    typeof signature !== 'string' ||
    signature.length === 0 ||
    !/^[A-Za-z0-9+/]+={0,2}$/.test(signature)
  ) {
    throw new BundleError('bundle-signature-invalid', 'Malformed signature');
  }
  let signatureBytes: Buffer;
  try {
    signatureBytes = Buffer.from(signature, 'base64');
  } catch {
    throw new BundleError('bundle-signature-invalid', 'Malformed signature');
  }
  if (signatureBytes.length !== 64) {
    throw new BundleError('bundle-signature-invalid', 'Malformed signature');
  }
  let publicKey;
  try {
    publicKey = createPublicKey(publicKeyPem);
  } catch {
    throw new BundleError('bundle-publisher-untrusted', 'Invalid publisher key');
  }
  const ok = cryptoVerify(
    null,
    Buffer.from(canonicalJson(payload), 'utf8'),
    publicKey,
    signatureBytes,
  );
  if (!ok) {
    throw new BundleError('bundle-signature-invalid', 'Signature invalid');
  }
}

function digestArtifacts(artifacts: BundleArtifacts): string[] {
  return Object.keys(artifacts)
    .sort()
    .map((path) => sha256Hex(contentBytes(artifacts[path])));
}

export class BundleReferenceVerifier {
  private readonly trustStore: BundleTrustStore;

  constructor(trustStore: BundleTrustStore) {
    this.trustStore = trustStore;
  }

  async verify(input: unknown, artifacts?: BundleArtifacts): Promise<SignedBundleManifest> {
    const manifest = validateManifestShape(input);
    const maxArtifacts = FOUNDATION_LIMITS['bundle.maxArtifacts'] ?? 256;
    if (artifacts && Object.keys(artifacts).length > maxArtifacts) {
      throw new BundleError('bundle-limit-refused', 'Too many artifacts');
    }
    const maxNamespaceBytes = FOUNDATION_LIMITS['bundle.maxAppNamespaceBytes'] ?? 128;
    if (Buffer.byteLength(manifest.appNamespace, 'utf8') > maxNamespaceBytes) {
      throw new BundleError('bundle-namespace-refused', 'App namespace too long');
    }
    if (
      !manifest.ownedModules.every((moduleName) =>
        moduleName.startsWith(`${manifest.appNamespace}.`),
      )
    ) {
      throw new BundleError('bundle-namespace-refused', 'Owned module outside app namespace');
    }
    const trust = this.trustStore.get(manifest.publisherKeyId);
    if (!trust || trust.state !== 'active' || trust.algorithm !== 'ed25519') {
      throw new BundleError('bundle-publisher-untrusted', 'Publisher key untrusted/revoked');
    }
    if (
      trust.appNamespaces !== undefined &&
      !trust.appNamespaces.includes(manifest.appNamespace)
    ) {
      throw new BundleError('bundle-namespace-refused', 'Publisher not allowed for namespace');
    }
    verifySignature(manifest, trust.publicKey);
    const expectedManifestDigest = manifestDigestOf(manifest as unknown as Record<string, unknown>);
    if (manifest.manifestDigest !== expectedManifestDigest) {
      throw new BundleError('bundle-digest-mismatch', 'Manifest digest mismatch');
    }
    if (artifacts) {
      const computed = digestArtifacts(artifacts);
      if (
        computed.length !== manifest.artifactDigests.length ||
        computed.some((d, i) => d !== manifest.artifactDigests[i])
      ) {
        throw new BundleError('bundle-digest-mismatch', 'Artifact digest mismatch');
      }
    }
    if (manifest.assemblyDigest !== undefined) {
      const expected = computeBundleAssemblyDigest({
        bundleId: manifest.bundleId,
        appNamespace: manifest.appNamespace,
        manifestDigest: manifest.manifestDigest,
        artifactDigests: manifest.artifactDigests,
        ownedModules: manifest.ownedModules,
      }).digest;
      if (manifest.assemblyDigest !== expected) {
        throw new BundleError('bundle-assembly-mismatch', 'Assembly digest mismatch');
      }
    }
    return {
      ...manifest,
      artifactDigests: [...manifest.artifactDigests],
      ownedModules: [...manifest.ownedModules],
    };
  }
}

export async function verifySignedBundleManifest(
  manifest: unknown,
  trustStore: BundleTrustStore,
  artifacts?: BundleArtifacts,
): Promise<SignedBundleManifest> {
  return await new BundleReferenceVerifier(trustStore).verify(manifest, artifacts);
}

export interface BundleInstallOptions {
  origin?: string;
}

export class BundleInstaller {
  private readonly verifier: BundleReferenceVerifier;
  private readonly records = new Map<string, BundleInstallRecord>();

  constructor(trustStore: BundleTrustStore) {
    this.verifier = new BundleReferenceVerifier(trustStore);
  }

  async install(
    manifest: unknown,
    artifacts: BundleArtifacts,
    options: BundleInstallOptions = {},
  ): Promise<{
    installRecord: BundleInstallRecord;
    bundlePath: string;
    assemblyDigest: string;
  }> {
    if (options.origin !== 'operator-origin' && options.origin !== 'stdio') {
      throw new BundleError('admin-origin-required', 'Operator origin or stdio required');
    }
    const verified = await this.verifier.verify(manifest, artifacts);
    const key = `${verified.appNamespace}/${verified.bundleId}`;
    if (this.records.has(key)) {
      throw new BundleError('bundle-version-conflict', 'Bundle already installed');
    }
    const assembly = computeBundleAssemblyDigest({
      bundleId: verified.bundleId,
      appNamespace: verified.appNamespace,
      manifestDigest: verified.manifestDigest,
      artifactDigests: verified.artifactDigests,
      ownedModules: verified.ownedModules,
    });
    if (verified.assemblyDigest !== undefined && verified.assemblyDigest !== assembly.digest) {
      throw new BundleError('bundle-assembly-mismatch', 'Assembly mismatch');
    }
    const verifiedAt = new Date().toISOString();
    const record: BundleInstallRecord = {
      schemaVersion: 1,
      bundleId: verified.bundleId,
      appNamespace: verified.appNamespace,
      manifestDigest: verified.manifestDigest,
      artifactDigests: [...verified.artifactDigests],
      publisherKeyId: verified.publisherKeyId,
      assemblyDigest: assembly.digest,
      verifiedAt,
      state: 'installed',
      version: 1,
      installedAt: verifiedAt,
    };
    this.records.set(key, record);
    return {
      installRecord: { ...record, artifactDigests: [...record.artifactDigests] },
      bundlePath: `module-artifacts/bundles/${verified.appNamespace}/${verified.bundleId}/`,
      assemblyDigest: assembly.digest,
    };
  }

  private requireRecord(appNamespace: string, bundleId: string): BundleInstallRecord {
    const record = this.records.get(`${appNamespace}/${bundleId}`);
    if (!record) {
      throw new BundleError('bundle-install-refused', 'Unknown installed bundle');
    }
    return record;
  }

  async enable(appNamespace: string, bundleId: string): Promise<BundleInstallRecord> {
    const record = this.requireRecord(appNamespace, bundleId);
    record.state = 'enabled';
    record.enabledAt = new Date().toISOString();
    return { ...record, artifactDigests: [...record.artifactDigests] };
  }

  async disable(appNamespace: string, bundleId: string): Promise<BundleInstallRecord> {
    const record = this.requireRecord(appNamespace, bundleId);
    record.state = 'disabled';
    record.disabledAt = new Date().toISOString();
    return { ...record, artifactDigests: [...record.artifactDigests] };
  }

  list(): BundleInstallRecord[] {
    return [...this.records.values()].map((r) => ({
      ...r,
      artifactDigests: [...r.artifactDigests],
    }));
  }
}
