import { describe, it, expect } from 'vitest';
import { createHash, generateKeyPairSync, sign } from 'node:crypto';
import {
  ASTRAL_MODULE_OWNED_MODULES,
  createAstralBundleManifest,
  validateFirmamentProjection,
} from '../src/domain/astral-bundle';
import type { FirmamentProjectionDescriptor } from '../src/domain/astral-bundle';
import {
  BundleReferenceVerifier,
  BundleTrustStore,
  computeBundleAssemblyDigest,
  verifySignedBundleManifest,
} from '../src/domain/bundle';

/**
 * Unit I — §5.12 / §7.18 projection interfaces and Astral module bundle
 * descriptor (no network, no private keys, combined-assembly descriptor only).
 *
 * API assumptions recorded for the implementer:
 *   - `createAstralBundleManifest({ bundleId?, version, publisherKeyId,
 *     artifacts, signature?, issuedAt?, description?, minHostVersion? })`
 *     returns a schemaVersion:1 manifest descriptor with appNamespace 'astral',
 *     ownedModules = ASTRAL_MODULE_OWNED_MODULES, ed25519 closed algorithm,
 *     artifactDigests/manifestDigest/assemblyDigest computed from the same
 *     canonicalization as `src/domain/bundle.ts`;
 *   - `validateFirmamentProjection(input)` returns the validated descriptor or
 *     throws an Error carrying a canonical `reason`;
 *   - `FirmamentProjectionDescriptor` modes: own-webhost, sideloaded-combined,
 *     local-web-app-tunnel.
 */

type Artifacts = Record<string, string | Uint8Array>;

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

const { publicKey, privateKey } = generateKeyPairSync('ed25519');
const publicPem = publicKey.export({ type: 'spki', format: 'pem' }).toString();
const privatePem = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();

const artifacts: Artifacts = {
  'assets/app.css': '.stage { color: #111; }',
  'index.js': 'export default function mount() { return "astral"; }',
};

const manifestOptions = {
  bundleId: 'astral-module',
  version: '1.0.0',
  publisherKeyId: 'publisher-1',
  artifacts,
  issuedAt: '2026-12-23T00:00:00.000Z',
  description: 'Astral module bundle descriptor',
  minHostVersion: '0.1.0',
};

function trustStore(): BundleTrustStore {
  const store = new BundleTrustStore();
  store.add({
    schemaVersion: 1,
    publisherKeyId: 'publisher-1',
    algorithm: 'ed25519',
    publicKey: publicPem,
    publicKeyFormat: 'pem',
    state: 'active',
    addedAt: '2026-12-23T00:00:00.000Z',
    addedBy: 'operator',
    version: 1,
    label: 'Astral publisher',
    appNamespaces: ['astral'],
  } as never);
  return store;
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

async function expectAnyError(fn: () => unknown): Promise<Error> {
  const caught = await captureError(fn);
  expect(caught).toBeInstanceOf(Error);
  return caught as Error;
}

function collectSecretKeys(value: unknown, keys: string[] = []): string[] {
  if (Array.isArray(value)) {
    for (const item of value) collectSecretKeys(item, keys);
    return keys;
  }
  if (value !== null && typeof value === 'object') {
    for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
      if (/privatekey|secret|password|passphrase/i.test(key)) keys.push(key);
      collectSecretKeys(child, keys);
    }
  }
  return keys;
}

describe('Unit I — Astral module bundle descriptor', () => {
  it('exports ASTRAL_MODULE_OWNED_MODULES as a non-empty list of module names', () => {
    expect(Array.isArray(ASTRAL_MODULE_OWNED_MODULES)).toBe(true);
    expect(ASTRAL_MODULE_OWNED_MODULES.length).toBeGreaterThan(0);
    for (const moduleName of ASTRAL_MODULE_OWNED_MODULES) {
      expect(typeof moduleName).toBe('string');
      expect(moduleName.length).toBeGreaterThan(0);
    }
  });

  it('builds a schemaVersion:1 ed25519 manifest descriptor with digests and ownedModules', async () => {
    const manifest = await createAstralBundleManifest({
      ...manifestOptions,
      signature: 'placeholder-signature',
    } as never);

    expect(manifest.schemaVersion).toBe(1);
    expect(manifest.bundleId).toBe('astral-module');
    expect(manifest.appNamespace).toBe('astral');
    expect(manifest.version).toBe('1.0.0');
    expect(manifest.publisherKeyId).toBe('publisher-1');
    expect(manifest.signatureAlgorithm).toBe('ed25519');
    expect(manifest.signature).toBe('placeholder-signature');
    expect(manifest.manifestDigest).toMatch(/^[0-9a-f]{64}$/);
    expect(manifest.artifactDigests).toEqual(digestArtifacts(artifacts));
    expect(manifest.ownedModules).toEqual(ASTRAL_MODULE_OWNED_MODULES);
    expect(manifest.issuedAt).toBe(manifestOptions.issuedAt);
    expect(manifest.description).toBe(manifestOptions.description);
    expect(manifest.minHostVersion).toBe(manifestOptions.minHostVersion);

    const expectedAssembly = computeBundleAssemblyDigest({
      bundleId: 'astral-module',
      appNamespace: 'astral',
      manifestDigest: manifest.manifestDigest as string,
      artifactDigests: manifest.artifactDigests as string[],
      ownedModules: manifest.ownedModules as string[],
    });
    expect(manifest.assemblyDigest).toBe(expectedAssembly.digest);
  });

  it('produces a manifest verifiable by the Ed25519 bundle verifier once signed', async () => {
    const descriptor = await createAstralBundleManifest({
      ...manifestOptions,
      signature: 'pending',
    } as never);
    const { signature: _placeholder, ...payload } = descriptor as Record<string, unknown>;
    const signature = sign(
      null,
      Buffer.from(canonicalJson(payload), 'utf8'),
      privateKey,
    ).toString('base64');
    const signedManifest = { ...payload, signature };

    const store = trustStore();
    await expect(
      new BundleReferenceVerifier(store).verify(signedManifest as never, artifacts),
    ).resolves.toBeDefined();
    await expect(
      verifySignedBundleManifest(signedManifest as never, store, artifacts),
    ).resolves.toBeDefined();
  });

  it('contains no secret/private-key fields or values', async () => {
    const manifest = await createAstralBundleManifest({
      ...manifestOptions,
      signature: 'placeholder-signature',
    } as never);
    expect(collectSecretKeys(manifest)).toEqual([]);
    expect(JSON.stringify(manifest)).not.toContain('PRIVATE KEY');
    expect(JSON.stringify(manifest)).not.toContain(privatePem);
  });

  it('refuses private-key/secret options rather than embedding them', async () => {
    await expectRefusal(
      () =>
        createAstralBundleManifest({
          ...manifestOptions,
          signature: 'placeholder-signature',
          privateKey: privatePem,
        } as never),
      ['secret-value-refused', 'value-not-admitted'],
    );
    await expectRefusal(
      () =>
        createAstralBundleManifest({
          ...manifestOptions,
          signature: 'placeholder-signature',
          clientSecret: 'super-secret-value',
        } as never),
      ['secret-value-refused', 'value-not-admitted'],
    );
  });

  it('refuses malformed bundle descriptor input (missing version/publisherKeyId)', async () => {
    await expectAnyError(() =>
      createAstralBundleManifest({
        bundleId: 'astral-module',
        publisherKeyId: 'publisher-1',
        artifacts,
        signature: 'placeholder-signature',
      } as never),
    );
    await expectAnyError(() =>
      createAstralBundleManifest({
        bundleId: 'astral-module',
        version: '1.0.0',
        artifacts,
        signature: 'placeholder-signature',
      } as never),
    );
  });
});

describe('Unit I — FirmamentProjectionDescriptor validation', () => {
  const providentTarget = {
    targetId: 'astral-app',
    kind: 'provident-app',
    label: 'Astral app',
  } as const;
  const localWebAppTarget = {
    targetId: 'local-wiki',
    kind: 'local-web-app',
  } as const;

  it('accepts own-webhost mode with a generic provident-app target', async () => {
    const descriptor: FirmamentProjectionDescriptor = {
      target: providentTarget,
      publicHost: 'astral.example.test',
      mode: 'own-webhost',
    };
    const validated = await validateFirmamentProjection(descriptor as never);
    expect(validated).toMatchObject(descriptor);
    expect(validated.mode).toBe('own-webhost');
  });

  it('accepts sideloaded-combined mode with assemblyDigest and provident-app target', async () => {
    const descriptor: FirmamentProjectionDescriptor = {
      target: providentTarget,
      assemblyDigest: 'a'.repeat(64),
      publicHost: 'combined.example.test',
      mode: 'sideloaded-combined',
    };
    const validated = await validateFirmamentProjection(descriptor as never);
    expect(validated).toMatchObject(descriptor);
    expect(validated.mode).toBe('sideloaded-combined');
    expect(validated.assemblyDigest).toBe('a'.repeat(64));
  });

  it('accepts local-web-app-tunnel mode with a generic local-web-app target', async () => {
    const descriptor: FirmamentProjectionDescriptor = {
      target: localWebAppTarget,
      publicHost: 'wiki.example.test',
      mode: 'local-web-app-tunnel',
    };
    const validated = await validateFirmamentProjection(descriptor as never);
    expect(validated).toMatchObject(descriptor);
    expect(validated.mode).toBe('local-web-app-tunnel');
    expect(validated.target.kind).toBe('local-web-app');
  });

  it('rejects an unknown projection mode', async () => {
    await expectAnyError(() =>
      validateFirmamentProjection({
        target: providentTarget,
        publicHost: 'astral.example.test',
        mode: 'sideloaded-only',
      } as never),
    );
  });

  it('rejects missing/empty publicHost and malformed assemblyDigest', async () => {
    await expectAnyError(() =>
      validateFirmamentProjection({
        target: providentTarget,
        mode: 'own-webhost',
      } as never),
    );
    await expectAnyError(() =>
      validateFirmamentProjection({
        target: providentTarget,
        publicHost: '',
        mode: 'own-webhost',
      } as never),
    );
    await expectAnyError(() =>
      validateFirmamentProjection({
        target: providentTarget,
        publicHost: 'combined.example.test',
        mode: 'sideloaded-combined',
        assemblyDigest: 'not-a-sha256',
      } as never),
    );
  });

  it('rejects an invalid nested bridge target with bridge-target-invalid', async () => {
    await expectRefusal(
      () =>
        validateFirmamentProjection({
          target: { targetId: 'astral', kind: 'astral' },
          publicHost: 'astral.example.test',
          mode: 'own-webhost',
        } as never),
      'bridge-target-invalid',
    );
  });

  it('rejects secret/private-key fields in a projection descriptor', async () => {
    await expectRefusal(
      () =>
        validateFirmamentProjection({
          target: providentTarget,
          publicHost: 'astral.example.test',
          mode: 'own-webhost',
          privateKey: privatePem,
        } as never),
      ['secret-value-refused', 'value-not-admitted'],
    );
    await expectRefusal(
      () =>
        validateFirmamentProjection({
          target: localWebAppTarget,
          publicHost: 'wiki.example.test',
          mode: 'local-web-app-tunnel',
          tunnelSecret: 'sentinel-secret',
        } as never),
      ['secret-value-refused', 'value-not-admitted'],
    );
  });
});
