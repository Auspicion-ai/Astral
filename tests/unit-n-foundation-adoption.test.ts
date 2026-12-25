import { afterEach, describe, it, expect } from 'vitest';
import { mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import {
  createAstralScopedCredentialService,
  createAstralContentStore,
  createAstralPublicContentProvider,
  createAstralPublicViewerSessionService,
  createAstralModuleIngestionProvider,
  createAstralBundleTrustService,
  createAstralAdminRoutePanelRegistry,
  createAstralBridgeRuntime,
  resolveAstralPublicHostConfig,
  validateAstralPublicHostSeparation,
  validateAstralHostTlsConfiguration,
  validateAstralTrustedProxyRequest,
  validateAstralHostedUnitMetadata,
  validateAstralToolExposureMetadata,
  filterAstralMcpExposedTools,
  validateAstralSignedBundleManifest,
  computeAstralBundleAssemblyDigest,
  createAstralHostSubsystemContext,
} from '../src/adoption/index';

/**
 * Unit N — green adoption against the local Provident-Node project instance
 * (00be67b/c3e40e1 foundation design + implementation commits through decd1f5).
 * A11–A19 L3 battery exercising the real foundation ports through Astral's
 * adoption layer; the standalone reference harness remains intact.
 */

const dirs: string[] = [];
afterEach(async () => {
  while (dirs.length) {
    const dir = dirs.pop();
    if (dir) await rm(dir, { recursive: true, force: true }).catch(() => {});
  }
});

function hostCtx() {
  const ctx = createAstralHostSubsystemContext({ contextProvenance: 'host-subsystem' });
  if (ctx.status !== 'answered') throw new Error('host context unavailable');
  return ctx.value;
}

function unit(overrides: Record<string, unknown> = {}) {
  return {
    schemaVersion: 1,
    unitId: 'unit-1',
    slug: 'welcome',
    title: 'Welcome',
    state: 'published',
    revision: 1,
    contentHash: '0'.repeat(64),
    sourceTool: 'astral-suite',
    updatedAt: 1,
    version: 1,
    ...overrides,
  } as never;
}

async function tempContentRoot(prefix = 'astral-adopt-') {
  const root = await mkdtemp(`/tmp/opencode/${prefix}`);
  dirs.push(root);
  let tick = 1_700_000_000_000;
  const store = createAstralContentStore({
    contentRoot: join(root, 'content'),
    clock: { now: () => tick++ },
  });
  return { root, store };
}

function fakePolicyPersistence() {
  let value: unknown;
  let version = 0;
  const port = {
    async readPolicy(_ctx: unknown, kind: string) {
      return {
        status: 'answered' as const,
        value:
          value === undefined
            ? { kind, exists: false, version: 0 }
            : { kind, exists: true, value: JSON.parse(JSON.stringify(value)), version },
      };
    },
    async writePolicy(_ctx: unknown, kind: string, next: unknown, opts: { expectedVersion: number }) {
      if (opts.expectedVersion !== version) {
        return {
          status: 'refused' as const,
          reason: 'persistence-version-conflict',
          subject: 'expectedVersion',
          message: 'conflict',
        };
      }
      version += 1;
      value = JSON.parse(JSON.stringify(next));
      return {
        status: 'answered' as const,
        value: {
          record: { kind, schemaVersion: 1, value: next, version },
          version,
          durabilityReceipt: { mode: 'sync', durable: true, walSeq: version, walSegment: 1 },
        },
      };
    },
    async repairPolicy() {
      return { status: 'refused' as const, reason: 'persistence-unavailable', subject: 'policy', message: 'no repair' };
    },
  };
  return { port, snapshot: () => ({ value, version }) };
}

describe('Unit N A11 — Provident-Node scoped service credentials', () => {
  it('provisions once and verifies bearer + bridge-mTLS decisions with source_tool binding', async () => {
    let now = 1_700_000_000_000;
    const service = createAstralScopedCredentialService({ now: () => now });
    const admin = { kind: 'operator-origin' as const, principalRef: 'operator:primary' };
    const provisioned = await service.provision(admin, {
      toolId: 'astrographer',
      scopes: ['astral:push'],
    });
    expect(provisioned.status).toBe('answered');
    if (provisioned.status !== 'answered') return;
    expect(provisioned.value.tokenSecret.length).toBeGreaterThanOrEqual(32);
    expect(JSON.stringify(provisioned.value.credential)).not.toContain(provisioned.value.tokenSecret);

    const verified = await service.verifyBearer({
      authorizationHeader: `Bearer ${provisioned.value.tokenSecret}`,
      transport: 'http',
      requiredScope: 'astral:push',
      sourceTool: 'astrographer',
    });
    expect(verified).toMatchObject({
      status: 'answered',
      value: { toolId: 'astrographer', scopes: ['astral:push'], authorityKind: 'scoped-service' },
    });
    const mismatch = await service.verifyBearer({
      authorizationHeader: `Bearer ${provisioned.value.tokenSecret}`,
      transport: 'mcp',
      requiredScope: 'astral:push',
      sourceTool: 'other-tool',
    });
    expect(mismatch).toMatchObject({ status: 'refused', reason: 'scope-insufficient' });
    const badAdmin = await service.provision({ origin: 'app-origin' }, { toolId: 'x', scopes: ['astral:push'] });
    expect(badAdmin).toMatchObject({ status: 'refused', reason: 'admin-origin-required' });
    now += 1;
  });
});

describe('Unit N A12/A17 — content-store visibility and binary assets', () => {
  it('writes/reads units, binary assets, presentation and gates public visibility', async () => {
    const { root, store } = await tempContentRoot('astral-adopt-content-');
    const ctx = hostCtx();
    expect((await store.writeUnit(unit({ unitId: 'public-1', slug: 'public-one' }), { context: ctx })).status).toBe('answered');
    expect(
      (await store.writeUnit(unit({ unitId: 'auth-1', slug: 'members', visibility: 'authenticated' }), { context: ctx }))
        .status,
    ).toBe('answered');
    const bytes = new Uint8Array([0, 1, 2, 3, 4, 5, 6, 7]);
    const put = await store.putAsset(
      {
        schemaVersion: 1,
        unitId: 'public-1',
        unitSlug: 'public-one',
        assetPath: 'images/logo.bin',
        contentType: 'application/octet-stream',
        bytes,
        visibility: 'public',
      } as never,
      ctx,
    );
    expect(put.status).toBe('answered');
    if (put.status !== 'answered') return;
    expect(put.value.metadata.contentDigest).toMatch(/^[0-9a-f]{64}$/);
    const read = await store.readAsset('public-1', 'images/logo.bin', ctx);
    expect(read.status).toBe('answered');
    if (read.status === 'answered') expect(Array.from(read.value.bytes)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    const preset = await store.writePresentation(
      { schemaVersion: 1, unitId: 'public-1', mode: 'graph', version: 1, updatedAt: 1 } as never,
      { context: ctx },
    );
    expect(preset.status).toBe('answered');

    const provider = createAstralPublicContentProvider({ provider: store.provider, clock: { now: () => 1_700_000_000_500 } });
    const guestSession = {
      schemaVersion: 1,
      guestSessionId: 'g1',
      authorityClass: 'guest',
      tokenHash: 'a'.repeat(64),
      publicHost: 'public.localhost',
      createdAt: 1,
      expiresAt: 9_999_999_999_999,
      lastSeenAt: 1,
      state: 'active',
      version: 1,
    };
    const guestAuthority = (
      await import('provident-node/dist/shared/index.js')
    ).createGuestReadOnlyAuthority(guestSession as never, 'public.localhost');
    if (guestAuthority.status !== 'answered') throw new Error('guest authority');
    const guest = {
      schemaVersion: 1,
      kind: 'public-viewer',
      authority: guestAuthority.value,
      publicHost: 'public.localhost',
      requestId: 'req-guest',
    } as never;
    const listed = await provider.listPublishedUnits(undefined, guest);
    expect(listed.status).toBe('answered');
    if (listed.status === 'answered') {
      expect(listed.value.items.map((u: { unitId: string }) => u.unitId)).toEqual(['public-1']);
    }
    expect(await provider.readPublishedUnit('members', guest)).toMatchObject({
      status: 'refused',
      reason: 'content-store-unknown',
    });
    expect(await provider.listPublicAssets('public-1', guest)).toMatchObject({
      status: 'answered',
    });
    expect(root).toContain('astral-adopt-content-');
    expect(validateAstralHostedUnitMetadata(unit({ visibility: 'invalid' }))).toMatchObject({
      status: 'refused',
      reason: 'content-store-malformed',
    });
  });
});

describe('Unit N A13 — module ingestion provider', () => {
  it('applies/replays/stales pushGraph through ModuleIngestionProviderPort', async () => {
    const { store } = await tempContentRoot('astral-adopt-ingest-');
    const seeded = await store.writeUnit(
      unit({ unitId: 'unit-1', slug: 'welcome', revision: 1, sourceTool: 'astral-suite' }),
      { context: hostCtx() },
    );
    expect(seeded.status).toBe('answered');
    let active = true;
    const provider = createAstralModuleIngestionProvider({
      activeModules: () => (active ? ['suite-module'] : []),
      content: store,
    });
    const credentialRef = {
      schemaVersion: 1 as const,
      credentialId: 'cred-1',
      toolId: 'astral-suite',
      scopes: ['astral:push' as const],
    };
    const graph = { nodes: [{ id: 'n1', kind: 'p', text: 'hello' }] };
    const applied = await provider.ingest({
      schemaVersion: 1,
      moduleName: 'suite-module',
      operation: 'pushGraph',
      credentialRef,
      body: { unitId: 'unit-1', revision: 1, graph },
    });
    expect(applied).toMatchObject({ status: 'answered', value: { state: 'applied' } });
    const noop = await provider.ingest({
      schemaVersion: 1,
      moduleName: 'suite-module',
      operation: 'pushGraph',
      credentialRef,
      body: { unitId: 'unit-1', revision: 2, graph },
    });
    expect(noop).toMatchObject({ status: 'answered', value: { state: 'noop' } });
    const stale = await provider.ingest({
      schemaVersion: 1,
      moduleName: 'suite-module',
      operation: 'pushGraph',
      credentialRef,
      body: { unitId: 'unit-1', revision: 1, graph },
    });
    expect(stale).toMatchObject({ status: 'answered', value: { state: 'stale' } });
    active = false;
    expect(
      await provider.ingest({
        schemaVersion: 1,
        moduleName: 'suite-module',
        operation: 'pushGraph',
        credentialRef,
        body: { unitId: 'unit-2', revision: 1, graph },
      }),
    ).toMatchObject({ status: 'refused' });
  });
});

describe('Unit N A14 — OAuth/OIDC viewer flow', () => {
  it('runs single-use login/callback/session/logout through PublicViewerSessionService', async () => {
    let now = 2_000_000;
    const connector = {
      async validate(input: { issuer: string; audience: string; claims: Record<string, unknown> }) {
        return {
          status: 'answered' as const,
          value: {
            principalRef: `oidc:${input.issuer}#alice`,
            issuer: input.issuer,
            subject: 'alice',
            roles: ['reader'],
            scopes: ['openid', 'profile'],
            expiresAt: typeof input.claims.expiresAt === 'number' ? input.claims.expiresAt : 9_000_000,
          },
        };
      },
    };
    const config = {
      schemaVersion: 1 as const,
      issuer: 'https://idp.example',
      audience: 'provident-public',
      jwksUri: 'https://idp.example/.well-known/jwks.json',
      allowedAlgorithms: ['RS256'],
      redirectAllowlist: ['https://public.localhost/auth/viewer/callback'],
    };
    const viewer = createAstralPublicViewerSessionService({
      now: () => now,
      connector: connector as never,
      connectorConfig: config,
    });
    const started = await viewer.beginLogin({
      request: {},
      providerId: 'primary',
      returnPath: '/unit/hello',
      publicHost: 'public.localhost',
    });
    expect(started.status).toBe('answered');
    if (started.status !== 'answered') return;
    const state = new URL(started.value.redirectTo).searchParams.get('state');
    expect(state).toBeTruthy();
    const callback = await viewer.completeCallback({
      request: {},
      state: state!,
      code: 'code-1',
      publicHost: 'public.localhost',
    });
    expect(callback.status).toBe('answered');
    if (callback.status !== 'answered') return;
    expect(callback.value.cookie).toContain('provident_public_viewer_session=');
    expect(callback.value.session.roles).toEqual(['reader']);
    const validated = await viewer.validate({
      request: { cookieHeader: callback.value.cookie.split(';')[0] },
      publicHost: 'public.localhost',
    });
    expect(validated.status).toBe('answered');
    if (validated.status === 'answered') expect(validated.value.viewerRef.kind).toBe('authenticated-viewer');
    expect(
      await viewer.completeCallback({
        request: {},
        state: state!,
        code: 'code-1',
        publicHost: 'public.localhost',
      }),
    ).toMatchObject({ status: 'refused', reason: 'oidc-state-mismatch' });
    const logout = await viewer.logout({ request: { cookieHeader: callback.value.cookie.split(';')[0] } });
    expect(logout).toMatchObject({ status: 'answered' });
    now += 1;
  });
});

describe('Unit N A15 — D-44 public host config + separation', () => {
  it('resolves pinned defaults/precedence and validates host/listener separation', async () => {
    const defaults = resolveAstralPublicHostConfig({});
    expect(defaults).toMatchObject({
      status: 'answered',
      value: {
        schemaVersion: 1,
        origin: { scheme: 'http', host: 'public.localhost', port: 3779 },
        bindHost: '127.0.0.1',
        source: 'default',
      },
    });
    const cliWins = resolveAstralPublicHostConfig({
      cli: { publicHost: 'cli.example.test', publicPort: 3902 },
      env: { publicHost: 'env.example.test', publicPort: 3901 },
      config: { publicHost: 'cfg.example.test' },
    });
    expect(cliWins).toMatchObject({
      status: 'answered',
      value: { origin: { host: 'cli.example.test', port: 3902 }, source: 'cli' },
    });
    expect(resolveAstralPublicHostConfig({ cli: { publicPort: 'bad' } })).toMatchObject({
      status: 'refused',
      reason: 'config-invalid',
    });
    const origins = {
      app: { scheme: 'http', host: 'app.localhost', port: 3777 },
      operator: { scheme: 'http', host: 'operator.localhost', port: 3778 },
      public: { scheme: 'http', host: 'public.localhost', port: 3779 },
    };
    const listeners = {
      app: { bind: '127.0.0.1', port: 3777 },
      operator: { bind: '127.0.0.1', port: 3778 },
      public: { bind: '127.0.0.1', port: 3779 },
    };
    expect(validateAstralPublicHostSeparation(origins, listeners)).toMatchObject({ status: 'answered' });
    expect(
      validateAstralPublicHostSeparation(
        { ...origins, public: { ...origins.public, host: 'app.localhost' } },
        listeners,
      ),
    ).toMatchObject({ status: 'refused', reason: 'host-origin-refused' });
  });
});

describe('Unit N A16 — TLS/trusted-proxy validation', () => {
  it('refuses plaintext false assurance and validates trusted-proxy requests', () => {
    const tlsConfig = {
      schemaVersion: 1,
      mode: 'native',
      domainBindings: [{ domain: 'public.localhost', certificateSecretRef: 'secret://cert' }],
    };
    expect(
      validateAstralHostTlsConfiguration({ config: tlsConfig, nativeListenerBound: false }),
    ).toMatchObject({ status: 'refused', reason: 'tls-required' });
    expect(
      validateAstralHostTlsConfiguration({ config: tlsConfig, nativeListenerBound: true }),
    ).toMatchObject({ status: 'answered' });
    const policy = {
      schemaVersion: 1,
      peerAllowlist: ['127.0.0.1/32'],
      requiredForwardedProto: 'https',
      maxHops: 2,
      forwardedProtoHeaderMaxBytes: 64,
    };
    expect(
      validateAstralTrustedProxyRequest({
        policy,
        peerAddress: '127.0.0.1',
        forwardedProto: 'https',
        headerValueBytes: 4,
        hopCount: 1,
      }),
    ).toMatchObject({ status: 'answered' });
    expect(
      validateAstralTrustedProxyRequest({
        policy,
        peerAddress: '192.0.2.10',
        forwardedProto: 'https',
        headerValueBytes: 4,
        hopCount: 1,
      }),
    ).toMatchObject({ status: 'refused', reason: 'trusted-proxy-refused' });
  });
});

describe('Unit N A18 — signed bundle contracts/trust', () => {
  it('validates manifest constraints, computes assembly digest, and stores public-only trust', async () => {
    expect(validateAstralSignedBundleManifest({ schemaVersion: 1 })).toMatchObject({ status: 'refused' });
    expect(
      computeAstralBundleAssemblyDigest({
        bundleId: 'astral-webhost',
        appNamespace: 'astral',
        manifestDigest: 'a'.repeat(64),
        artifactDigests: ['b'.repeat(64)],
        ownedModules: ['astral.webhost'],
      }),
    ).toMatchObject({ status: 'answered', value: { algorithm: 'sha256' } });
    const persistence = fakePolicyPersistence();
    const logs: unknown[] = [];
    const service = createAstralBundleTrustService({
      policyPersistence: persistence.port as never,
      logs: { emit: (record) => logs.push(record) } as never,
    });
    const admin = { kind: 'operator-origin' as const, principalRef: 'operator:primary' };
    const added = await service.addTrustRecord(admin, {
      publisherKeyId: 'publisher-1',
      algorithm: 'ed25519',
      publicKey: 'a'.repeat(64),
      publicKeyFormat: 'raw',
      appNamespaces: ['astral'],
    });
    expect(added.status).toBe('answered');
    expect(await service.lookupPublisherKey('publisher-1', 'astral')).toMatchObject({ status: 'answered' });
    expect(await service.lookupPublisherKey('publisher-1', 'other-app')).toMatchObject({
      status: 'refused',
      reason: 'bundle-publisher-untrusted',
    });
    expect(JSON.stringify(logs)).not.toContain('PRIVATE KEY');
  });
});

describe('Unit N A19 — bridge, admin registry and tool exposure', () => {
  it('runs bridge runtime, admin registry authority, and exposure filtering through Provident-Node', async () => {
    const bridge = createAstralBridgeRuntime({
      now: () => 1000,
      records: [
        {
          schemaVersion: 1,
          bridgeId: 'bridge-1',
          target: { targetId: 'astral-app', kind: 'provident-app' },
          remoteEndpoint: 'wss://firmament.example.test/bridge',
          clientCertSecretRef: 'vault://bridge/client-cert',
          enabled: true,
          version: 1,
        },
      ],
    });
    expect(await bridge.getStatus('bridge-1')).toMatchObject({ status: 'answered' });
    expect(await bridge.getPhase1CacheStatus('bridge-1')).toMatchObject({
      status: 'refused',
      reason: 'bridge-cache-unsupported',
    });

    const registry = createAstralAdminRoutePanelRegistry({ now: () => 10_000_000 });
    const adminCtx = {
      origin: 'operator-origin',
      kind: 'operator-origin',
      principalRef: 'operator:primary',
      adminAuthorityRef: 'admin-ref',
      roles: ['admin'],
      reauthFresh: true,
      csrfValidated: true,
    };
    const route = {
      schemaVersion: 1,
      routeId: 'astral.domain',
      moduleName: 'astral',
      path: '/_operator/astral/domain',
      methods: ['GET', 'POST'],
      surface: 'operator',
      reauthRequired: true,
      version: 1,
    };
    expect(await registry.registerRoute(route, adminCtx)).toMatchObject({ status: 'answered' });
    expect(
      await registry.registerRoute(route, { origin: 'app-origin', callerClass: 'module' }),
    ).toMatchObject({ status: 'refused', reason: 'admin-forbidden' });

    const exposure = validateAstralToolExposureMetadata({
      schemaVersion: 1,
      toolName: 'astral_set_custom_domain',
      mcpExposed: false,
      guiOnly: true,
      adminOnly: false,
    });
    expect(exposure).toMatchObject({ status: 'answered' });
    if (exposure.status === 'answered') {
      const filtered = filterAstralMcpExposedTools([
        exposure.value,
        {
          schemaVersion: 1,
          toolName: 'astral_list_units',
          mcpExposed: true,
          guiOnly: false,
          adminOnly: false,
        },
      ]);
      expect(filtered).toMatchObject({
        status: 'answered',
        value: [{ toolName: 'astral_list_units' }],
      });
    }
  });
});
