import { describe, it, expect } from 'vitest';
import {
  createHash,
  generateKeyPairSync,
  sign,
  type KeyObject,
} from 'node:crypto';
import {
  BundleReferenceVerifier,
  BundleTrustStore,
  BundleInstaller,
  computeBundleAssemblyDigest,
  verifySignedBundleManifest,
} from '../src/domain/bundle';

/**
 * Unit I — §5.12 / §7.18 / §6.16, AR-08, D-AST-05 signed bundle sideload.
 *
 * Canonicalization pinned by these fixtures (the contract says "canonical
 * manifest payload (without signature)" + "manifestDigest sha256 hex" but does
 * not spell out the byte-level canonical form):
 *   - canonical JSON = lexicographically key-sorted, recursive, compact JSON;
 *   - manifestDigest = sha256 hex of canonical JSON of the manifest with
 *     `signature`, `manifestDigest`, and derived `assemblyDigest` removed;
 *   - signature = base64 Ed25519 signature over canonical JSON of the manifest
 *     with only `signature` removed (includes manifestDigest + assemblyDigest);
 *   - artifacts are a path -> string|Uint8Array map; artifactDigests are the
 *     sha256 hex digests of artifact contents in lexicographic path order.
 *
 * API assumptions recorded for the implementer:
 *   - `BundleTrustStore`: `add(record)`, `revoke(publisherKeyId)`, `list()`;
 *   - `BundleReferenceVerifier`: `new BundleReferenceVerifier(trustStore)` and
 *     `verify(manifest, artifacts?)`;
 *   - `verifySignedBundleManifest(manifest, trustStore, artifacts?)`;
 *   - `BundleInstaller`: `new BundleInstaller(trustStore)`,
 *     `install(manifest, artifacts, { origin })` -> `{ installRecord,
 *     bundlePath, assemblyDigest }`, `enable(appNamespace, bundleId)`,
 *     `disable(appNamespace, bundleId)`, `list()`;
 *   - install record state lifecycle: `installed` -> `enabled` -> `disabled`.
 */

type Artifacts = Record<string, string | Uint8Array>;

interface TestKeyPair {
  publicKey: KeyObject;
  privateKey: KeyObject;
  publicPem: string;
  privatePem: string;
}

function makeKeyPair(): TestKeyPair {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519');
  return {
    publicKey,
    privateKey,
    publicPem: publicKey.export({ type: 'spki', format: 'pem' }).toString(),
    privatePem: privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(),
  };
}

function canonicalize(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonicalize);
  if (value !== null && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(value as Record<string, unknown>).sort()) {
      out[key] = canonicalize((value as Record<string, unknown>)[key]);
    }
    return out;
  }
  return value;
}

function canonicalJson(value: unknown): string {
  return JSON.stringify(canonicalize(value));
}

function sha256Hex(input: string | Uint8Array): string {
  return createHash('sha256').update(input).digest('hex');
}

function contentBytes(content: string | Uint8Array): Buffer {
  return typeof content === 'string' ? Buffer.from(content, 'utf8') : Buffer.from(content);
}

function digestArtifacts(artifacts: Artifacts): string[] {
  return Object.keys(artifacts)
    .sort()
    .map((path) => sha256Hex(contentBytes(artifacts[path])));
}

function manifestDigestFor(unsigned: Record<string, unknown>): string {
  const {
    signature: _signature,
    manifestDigest: _manifestDigest,
    assemblyDigest: _assemblyDigest,
    ...core
  } = unsigned;
  return sha256Hex(canonicalJson(core));
}

function signPayload(payloadWithoutSignature: Record<string, unknown>, keyPair: TestKeyPair): string {
  return sign(
    null,
    Buffer.from(canonicalJson(payloadWithoutSignature), 'utf8'),
    keyPair.privateKey,
  ).toString('base64');
}

function signFields(fields: Record<string, unknown>, keyPair: TestKeyPair): Record<string, unknown> {
  const { signature: _ignored, ...payload } = fields;
  return { ...payload, signature: signPayload(payload, keyPair) };
}

const publisher = makeKeyPair();
const otherPublisher = makeKeyPair();

const defaultArtifacts: Artifacts = {
  'assets/style.css': 'body { color: #111; }',
  'index.js': 'export default function mount() { return true; }',
};

function baseManifestFields(artifacts: Artifacts): Record<string, unknown> {
  return {
    schemaVersion: 1,
    bundleId: 'astral-webhost',
    appNamespace: 'astral',
    version: '1.0.0',
    publisherKeyId: 'publisher-1',
    signatureAlgorithm: 'ed25519',
    artifactDigests: digestArtifacts(artifacts),
    ownedModules: ['astral.webhost'],
    issuedAt: '2026-12-23T00:00:00.000Z',
    description: 'Astral module bundle',
    minHostVersion: '0.1.0',
    bundleFileCount: Object.keys(artifacts).length,
  };
}

function makeManifest(
  overrides: Record<string, unknown> = {},
  options: { artifacts?: Artifacts; keyPair?: TestKeyPair } = {},
): Record<string, unknown> {
  const artifacts = options.artifacts ?? defaultArtifacts;
  const keyPair = options.keyPair ?? publisher;
  const unsigned = { ...baseManifestFields(artifacts), ...overrides };
  delete unsigned.signature;
  delete unsigned.manifestDigest;
  const withDigest = { ...unsigned, manifestDigest: manifestDigestFor(unsigned) };
  return signFields(withDigest, keyPair);
}

function withComputedAssembly(
  manifest: Record<string, unknown>,
  artifacts: Artifacts,
  keyPair: TestKeyPair = publisher,
): Record<string, unknown> {
  const assembly = computeBundleAssemblyDigest({
    bundleId: manifest.bundleId as string,
    appNamespace: manifest.appNamespace as string,
    manifestDigest: manifest.manifestDigest as string,
    artifactDigests: manifest.artifactDigests as string[],
    ownedModules: manifest.ownedModules as string[],
  });
  const { signature: _signature, manifestDigest: _digest, ...rest } = manifest;
  const unsigned = { ...rest, assemblyDigest: assembly.digest };
  const withDigest = { ...unsigned, manifestDigest: manifestDigestFor(unsigned) };
  return signFields(withDigest, keyPair);
}

function trustRecord(
  keyPair: TestKeyPair = publisher,
  overrides: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    schemaVersion: 1,
    publisherKeyId: 'publisher-1',
    algorithm: 'ed25519',
    publicKey: keyPair.publicPem,
    publicKeyFormat: 'pem',
    state: 'active',
    addedAt: '2026-12-23T00:00:00.000Z',
    addedBy: 'operator',
    version: 1,
    label: 'Trusted publisher',
    appNamespaces: ['astral'],
    ...overrides,
  };
}

function makeTrustStore(records: Array<Record<string, unknown>> = [trustRecord()]): BundleTrustStore {
  const store = new BundleTrustStore();
  for (const record of records) store.add(record as never);
  return store;
}

function makeInstaller(store: BundleTrustStore = makeTrustStore()): BundleInstaller {
  return new BundleInstaller(store);
}

async function captureError(fn: () => unknown): Promise<unknown> {
  try {
    await fn();
  } catch (error) {
    return error;
  }
  throw new Error('Expected operation to be refused, but it succeeded');
}

async function expectRefusal(
  fn: () => unknown,
  expected: string | string[],
): Promise<Error & { reason?: string }> {
  const caught = await captureError(fn);
  expect(caught).toBeInstanceOf(Error);
  const reasons = Array.isArray(expected) ? expected : [expected];
  expect(reasons).toContain((caught as { reason?: string }).reason);
  return caught as Error & { reason?: string };
}

describe('Unit I — computeBundleAssemblyDigest', () => {
  const input = {
    bundleId: 'astral-webhost',
    appNamespace: 'astral',
    manifestDigest: 'a'.repeat(64),
    artifactDigests: ['b'.repeat(64), 'c'.repeat(64)],
    ownedModules: ['astral.webhost'],
  };

  it('returns a deterministic sha256 over canonical sorted fields', () => {
    const first = computeBundleAssemblyDigest(input);
    const second = computeBundleAssemblyDigest({ ...input });
    expect(first).toEqual(second);
    expect(first.algorithm).toBe('sha256');
    expect(first.digest).toMatch(/^[0-9a-f]{64}$/);
  });

  it('changes when any assembly identity input changes', () => {
    const base = computeBundleAssemblyDigest(input).digest;
    expect(
      computeBundleAssemblyDigest({ ...input, bundleId: 'other-bundle' }).digest,
    ).not.toBe(base);
    expect(
      computeBundleAssemblyDigest({ ...input, appNamespace: 'other-app' }).digest,
    ).not.toBe(base);
    expect(
      computeBundleAssemblyDigest({ ...input, manifestDigest: 'd'.repeat(64) }).digest,
    ).not.toBe(base);
    expect(
      computeBundleAssemblyDigest({ ...input, artifactDigests: ['b'.repeat(64)] }).digest,
    ).not.toBe(base);
    expect(
      computeBundleAssemblyDigest({ ...input, ownedModules: ['astral.other'] }).digest,
    ).not.toBe(base);
  });
});

describe('Unit I — BundleTrustStore (public keys only)', () => {
  it('adds and lists a public-key-only Ed25519 trust record', () => {
    const store = makeTrustStore();
    const records = store.list();
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({
      publisherKeyId: 'publisher-1',
      algorithm: 'ed25519',
      publicKey: publisher.publicPem,
      state: 'active',
    });
    expect(records[0]).not.toHaveProperty('privateKey');
    expect(String(records[0].publicKey)).not.toContain('PRIVATE KEY');
  });

  it('revokes a publisher key and exposes state revoked', () => {
    const store = makeTrustStore();
    store.revoke('publisher-1');
    const record = store.list().find((item) => item.publisherKeyId === 'publisher-1');
    expect(record?.state).toBe('revoked');
  });

  it('refuses non-Ed25519 algorithm with bundle-malformed', async () => {
    const store = new BundleTrustStore();
    await expectRefusal(
      () => store.add(trustRecord(publisher, { algorithm: 'rsa-sha256' }) as never),
      'bundle-malformed',
    );
    expect(store.list()).toHaveLength(0);
  });

  it('refuses private-key material in a trust record', async () => {
    const store = new BundleTrustStore();
    await expectRefusal(
      () => store.add(trustRecord(publisher, { publicKey: publisher.privatePem }) as never),
      ['secret-value-refused', 'value-not-admitted', 'bundle-malformed'],
    );
    await expectRefusal(
      () => store.add({ ...trustRecord(), privateKey: publisher.privatePem } as never),
      ['secret-value-refused', 'value-not-admitted'],
    );
    expect(store.list()).toHaveLength(0);
  });

  it('refuses malformed/missing required trust fields without mutation', async () => {
    const store = new BundleTrustStore();
    const record = trustRecord();
    delete record.addedBy;
    await expectRefusal(() => store.add(record as never), 'bundle-malformed');
    expect(store.list()).toHaveLength(0);
  });
});

describe('Unit I — signed manifest Ed25519 verification', () => {
  it('verifies a valid Ed25519 manifest + artifact digests through the verifier and standalone API', async () => {
    const manifest = makeManifest();
    const store = makeTrustStore();
    const verifier = new BundleReferenceVerifier(store);

    const verified = await verifier.verify(manifest as never, defaultArtifacts);
    expect(verified).toBeDefined();
    const standalone = await verifySignedBundleManifest(
      manifest as never,
      store,
      defaultArtifacts,
    );
    expect(standalone).toBeDefined();
  });

  it('accepts a valid manifest carrying the computed assemblyDigest', async () => {
    const manifest = withComputedAssembly(makeManifest(), defaultArtifacts);
    expect(manifest.assemblyDigest).toMatch(/^[0-9a-f]{64}$/);
    await expect(
      verifySignedBundleManifest(manifest as never, makeTrustStore(), defaultArtifacts),
    ).resolves.toBeDefined();
  });

  it('refuses malformed/missing/extra-field manifests with bundle-malformed', async () => {
    const store = makeTrustStore();
    const { bundleId: _bundleId, ...missingBundleId } = makeManifest();
    await expectRefusal(
      () => verifySignedBundleManifest(missingBundleId as never, store, defaultArtifacts),
      'bundle-malformed',
    );
    await expectRefusal(
      () =>
        verifySignedBundleManifest(
          makeManifest({ schemaVersion: 2 }) as never,
          store,
          defaultArtifacts,
        ),
      'bundle-malformed',
    );
    await expectRefusal(
      () =>
        verifySignedBundleManifest(
          { ...makeManifest(), unexpectedField: true } as never,
          store,
          defaultArtifacts,
        ),
      ['bundle-malformed', 'value-not-admitted'],
    );
  });

  it('refuses non-Ed25519 signatureAlgorithm with bundle-malformed', async () => {
    const manifest = makeManifest({ signatureAlgorithm: 'rsa-sha256' });
    await expectRefusal(
      () => verifySignedBundleManifest(manifest as never, makeTrustStore(), defaultArtifacts),
      'bundle-malformed',
    );
  });

  it('refuses a signature made by the wrong key with bundle-signature-invalid', async () => {
    const wrongKeyManifest = makeManifest({}, { keyPair: otherPublisher });
    await expectRefusal(
      () => verifySignedBundleManifest(wrongKeyManifest as never, makeTrustStore(), defaultArtifacts),
      'bundle-signature-invalid',
    );
  });

  it('refuses a tampered signed field with bundle-signature-invalid', async () => {
    const manifest = makeManifest();
    const tampered = { ...manifest, version: '9.9.9' };
    await expectRefusal(
      () => verifySignedBundleManifest(tampered as never, makeTrustStore(), defaultArtifacts),
      'bundle-signature-invalid',
    );
  });

  it('refuses malformed/non-base64 signatures with bundle-signature-invalid or bundle-malformed', async () => {
    const manifest = makeManifest();
    for (const signature of ['%%%not-base64%%%', '', 'AA==']) {
      const tampered = { ...manifest, signature };
      await expectRefusal(
        () => verifySignedBundleManifest(tampered as never, makeTrustStore(), defaultArtifacts),
        ['bundle-signature-invalid', 'bundle-malformed'],
      );
    }
  });

  it('refuses a publisher key that is not in the trust store with bundle-publisher-untrusted', async () => {
    const manifest = makeManifest({ publisherKeyId: 'unknown-publisher' });
    await expectRefusal(
      () => verifySignedBundleManifest(manifest as never, makeTrustStore(), defaultArtifacts),
      'bundle-publisher-untrusted',
    );
  });

  it('refuses a revoked publisher key with bundle-publisher-untrusted', async () => {
    const store = makeTrustStore();
    store.revoke('publisher-1');
    await expectRefusal(
      () => verifySignedBundleManifest(makeManifest() as never, store, defaultArtifacts),
      'bundle-publisher-untrusted',
    );
  });

  it('refuses a publisher key not allowed for the appNamespace with bundle-namespace-refused', async () => {
    const store = makeTrustStore([
      trustRecord(publisher, { appNamespaces: ['some-other-app'] }),
    ]);
    await expectRefusal(
      () => verifySignedBundleManifest(makeManifest() as never, store, defaultArtifacts),
      'bundle-namespace-refused',
    );
  });

  it('refuses ownedModules outside the per-app namespace with bundle-namespace-refused', async () => {
    const manifest = makeManifest({ ownedModules: ['astral.webhost', 'other.escape'] });
    await expectRefusal(
      () => verifySignedBundleManifest(manifest as never, makeTrustStore(), defaultArtifacts),
      'bundle-namespace-refused',
    );
  });

  it('refuses an overlong appNamespace with bundle-namespace-refused', async () => {
    const longNamespace = 'a'.repeat(129);
    const manifest = makeManifest({
      appNamespace: longNamespace,
      ownedModules: [`${longNamespace}.webhost`],
    });
    const store = makeTrustStore([
      trustRecord(publisher, { appNamespaces: [longNamespace] }),
    ]);
    await expectRefusal(
      () => verifySignedBundleManifest(manifest as never, store, defaultArtifacts),
      'bundle-namespace-refused',
    );
  });

  it('refuses a manifestDigest mismatch (even when re-signed) with bundle-digest-mismatch', async () => {
    const valid = makeManifest();
    const { signature: _signature, ...payload } = valid;
    const tamperedDigest = signFields(
      { ...payload, manifestDigest: '0'.repeat(64) },
      publisher,
    );
    await expectRefusal(
      () => verifySignedBundleManifest(tamperedDigest as never, makeTrustStore(), defaultArtifacts),
      'bundle-digest-mismatch',
    );
  });

  it('refuses tampered artifact content with bundle-digest-mismatch', async () => {
    const manifest = makeManifest();
    const tamperedArtifacts = {
      ...defaultArtifacts,
      'index.js': 'export default function mount() { return false; }',
    };
    await expectRefusal(
      () => verifySignedBundleManifest(manifest as never, makeTrustStore(), tamperedArtifacts),
      'bundle-digest-mismatch',
    );
  });

  it('refuses a mismatched assemblyDigest with bundle-assembly-mismatch', async () => {
    const manifest = makeManifest();
    const { signature: _signature, ...payload } = manifest;
    const wrongAssembly = signFields(
      { ...payload, assemblyDigest: '0'.repeat(64) },
      publisher,
    );
    await expectRefusal(
      () => verifySignedBundleManifest(wrongAssembly as never, makeTrustStore(), defaultArtifacts),
      'bundle-assembly-mismatch',
    );
  });

  it('refuses private-key/secret fields in a manifest with secret-value-refused/value-not-admitted', async () => {
    const manifest = makeManifest({ privateKey: publisher.privatePem });
    const err = await expectRefusal(
      () => verifySignedBundleManifest(manifest as never, makeTrustStore(), defaultArtifacts),
      ['secret-value-refused', 'value-not-admitted'],
    );
    expect(String(err.message)).not.toContain('PRIVATE KEY');
  });

  it('refuses too many artifacts (over bundle.maxArtifacts) with bundle-limit-refused', async () => {
    const tooMany: Artifacts = {};
    for (let i = 0; i < 257; i += 1) tooMany[`file-${i}.txt`] = `content-${i}`;
    const manifest = makeManifest({}, { artifacts: tooMany });
    await expectRefusal(
      () => verifySignedBundleManifest(manifest as never, makeTrustStore(), tooMany),
      'bundle-limit-refused',
    );
  });

  it('refuses an oversized manifest (over bundle.maxManifestBytes) without accepting it', async () => {
    const manifest = makeManifest({ description: 'x'.repeat(1_100_000) });
    await expectRefusal(
      () => verifySignedBundleManifest(manifest as never, makeTrustStore(), defaultArtifacts),
      ['bundle-malformed', 'bundle-limit-refused'],
    );
  });
});

describe('Unit I — BundleInstaller operator-origin/stdio boundary and record persistence', () => {
  it('installs a valid signed bundle via operator-origin under module-artifacts/bundles/<appNamespace>/<bundleId>/', async () => {
    const installer = makeInstaller();
    const manifest = makeManifest();
    const result = await installer.install(
      manifest as never,
      defaultArtifacts,
      { origin: 'operator-origin' } as never,
    );
    const expectedAssembly = computeBundleAssemblyDigest({
      bundleId: 'astral-webhost',
      appNamespace: 'astral',
      manifestDigest: manifest.manifestDigest as string,
      artifactDigests: manifest.artifactDigests as string[],
      ownedModules: manifest.ownedModules as string[],
    });

    expect(result.bundlePath).toBe('module-artifacts/bundles/astral/astral-webhost/');
    expect(result.assemblyDigest).toBe(expectedAssembly.digest);
    expect(result.installRecord).toMatchObject({
      schemaVersion: 1,
      bundleId: 'astral-webhost',
      appNamespace: 'astral',
      manifestDigest: manifest.manifestDigest,
      artifactDigests: manifest.artifactDigests,
      publisherKeyId: 'publisher-1',
      assemblyDigest: expectedAssembly.digest,
      state: 'installed',
    });
    expect(typeof result.installRecord.verifiedAt).toBe('string');
    expect(installer.list()).toHaveLength(1);
    expect(installer.list()[0]).toMatchObject({
      bundleId: 'astral-webhost',
      appNamespace: 'astral',
      state: 'installed',
    });
  });

  it('installs a valid signed bundle via local stdio origin', async () => {
    const installer = makeInstaller();
    const result = await installer.install(
      makeManifest() as never,
      defaultArtifacts,
      { origin: 'stdio' } as never,
    );
    expect(result.installRecord.bundleId).toBe('astral-webhost');
    expect(result.bundlePath).toBe('module-artifacts/bundles/astral/astral-webhost/');
    expect(installer.list()).toHaveLength(1);
  });

  it('supports controlled enable/disable transitions on an installed bundle', async () => {
    const installer = makeInstaller();
    await installer.install(
      makeManifest() as never,
      defaultArtifacts,
      { origin: 'operator-origin' } as never,
    );

    const enabled = await installer.enable('astral', 'astral-webhost');
    expect(enabled.state).toBe('enabled');
    expect((await installer.list())[0].state).toBe('enabled');

    const disabled = await installer.disable('astral', 'astral-webhost');
    expect(disabled.state).toBe('disabled');
    expect((await installer.list())[0].state).toBe('disabled');
  });

  it('refuses enable/disable for an unknown installed bundle with bundle-install-refused', async () => {
    const installer = makeInstaller();
    await expectRefusal(
      () => installer.enable('astral', 'missing-bundle'),
      'bundle-install-refused',
    );
    await expectRefusal(
      () => installer.disable('astral', 'missing-bundle'),
      'bundle-install-refused',
    );
  });

  it('refuses app-origin/browser/MCP install attempts with admin-origin-required/admin-forbidden and no partial install', async () => {
    for (const origin of ['app-origin', 'browser', 'mcp', 'public']) {
      const installer = makeInstaller();
      await expectRefusal(
        () =>
          installer.install(
            makeManifest() as never,
            defaultArtifacts,
            { origin } as never,
          ),
        ['admin-origin-required', 'admin-forbidden'],
      );
      expect(installer.list()).toHaveLength(0);
    }
  });

  it('refuses a missing/unknown installer origin and installs nothing', async () => {
    const installer = makeInstaller();
    await expectRefusal(
      () => installer.install(makeManifest() as never, defaultArtifacts, {} as never),
      ['admin-origin-required', 'admin-forbidden'],
    );
    expect(installer.list()).toHaveLength(0);
  });

  it('refuses version conflict for an already-installed bundle and keeps prior install', async () => {
    const installer = makeInstaller();
    await installer.install(
      makeManifest({ version: '1.0.0' }) as never,
      defaultArtifacts,
      { origin: 'operator-origin' } as never,
    );
    const conflicting = makeManifest({ version: '2.0.0' });
    await expectRefusal(
      () =>
        installer.install(conflicting as never, defaultArtifacts, {
          origin: 'operator-origin',
        } as never),
      'bundle-version-conflict',
    );
    expect(installer.list()).toHaveLength(1);
    expect(installer.list()[0].bundleId).toBe('astral-webhost');
  });

  it('refuses an untrusted publisher with no partial install', async () => {
    const installer = makeInstaller();
    await expectRefusal(
      () =>
        installer.install(
          makeManifest({ publisherKeyId: 'unknown' }) as never,
          defaultArtifacts,
          { origin: 'operator-origin' } as never,
        ),
      'bundle-publisher-untrusted',
    );
    expect(installer.list()).toHaveLength(0);
  });

  it('refuses a revoked publisher key with no partial install', async () => {
    const store = makeTrustStore();
    store.revoke('publisher-1');
    const installer = makeInstaller(store);
    await expectRefusal(
      () =>
        installer.install(
          makeManifest() as never,
          defaultArtifacts,
          { origin: 'operator-origin' } as never,
        ),
      'bundle-publisher-untrusted',
    );
    expect(installer.list()).toHaveLength(0);
  });

  it('refuses bad signature/namespace/digest/assembly with no partial install, then accepts a valid retry', async () => {
    const installer = makeInstaller();
    const origin = { origin: 'operator-origin' } as never;

    // bad signature (wrong key)
    await expectRefusal(
      () =>
        installer.install(
          makeManifest({}, { keyPair: otherPublisher }) as never,
          defaultArtifacts,
          origin,
        ),
      'bundle-signature-invalid',
    );
    expect(installer.list()).toHaveLength(0);

    // namespace violation in ownedModules
    await expectRefusal(
      () =>
        installer.install(
          makeManifest({ ownedModules: ['other.module'] }) as never,
          defaultArtifacts,
          origin,
        ),
      'bundle-namespace-refused',
    );
    expect(installer.list()).toHaveLength(0);

    // artifact digest mismatch
    await expectRefusal(
      () =>
        installer.install(
          makeManifest() as never,
          { ...defaultArtifacts, 'index.js': 'tampered' },
          origin,
        ),
      'bundle-digest-mismatch',
    );
    expect(installer.list()).toHaveLength(0);

    // assembly mismatch
    const base = makeManifest();
    const { signature: _signature, ...payload } = base;
    const wrongAssembly = signFields(
      { ...payload, assemblyDigest: '0'.repeat(64) },
      publisher,
    );
    await expectRefusal(
      () => installer.install(wrongAssembly as never, defaultArtifacts, origin),
      'bundle-assembly-mismatch',
    );
    expect(installer.list()).toHaveLength(0);

    // no partial poisoning: a valid install still succeeds afterwards
    const ok = await installer.install(base as never, defaultArtifacts, origin);
    expect(ok.installRecord.bundleId).toBe('astral-webhost');
    expect(installer.list()).toHaveLength(1);
  });

  it('refuses private key/secret fields in the manifest with no partial install', async () => {
    const installer = makeInstaller();
    await expectRefusal(
      () =>
        installer.install(
          makeManifest({ privateKey: publisher.privatePem }) as never,
          defaultArtifacts,
          { origin: 'operator-origin' } as never,
        ),
      ['secret-value-refused', 'value-not-admitted'],
    );
    expect(installer.list()).toHaveLength(0);
  });

  it('refuses malformed and non-Ed25519 manifests with no partial install', async () => {
    const installer = makeInstaller();
    const { bundleId: _bundleId, ...malformed } = makeManifest();
    await expectRefusal(
      () =>
        installer.install(
          malformed as never,
          defaultArtifacts,
          { origin: 'operator-origin' } as never,
        ),
      'bundle-malformed',
    );
    await expectRefusal(
      () =>
        installer.install(
          makeManifest({ signatureAlgorithm: 'rsa-sha256' }) as never,
          defaultArtifacts,
          { origin: 'operator-origin' } as never,
        ),
      'bundle-malformed',
    );
    expect(installer.list()).toHaveLength(0);
  });
});
