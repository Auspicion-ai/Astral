import { describe, it, expect } from 'vitest';
import {
  validateBridgeTarget,
  validateBridgeStatus,
  validateBridgeConfigRecord,
  BridgeReferencePort,
  AstralBridgeService,
  BridgeCacheUnsupportedError,
} from '../src/reference/bridge';
import type {
  BridgeTarget,
  BridgeStatus,
  BridgeConfigRecord,
} from '../src/reference/bridge';

/**
 * Unit I — §4.4 / §5.2 / §5.5–§5.6 / §6.8–§6.9 / §6.16, AR-08.
 *
 * Bridge target/status/config wire shapes, phase-1 cache refusal, vault-ref
 * only configuration, and the injected read-only bridge status adapter.
 *
 * API assumptions recorded here for the implementer (the contracts do not pin
 * the reference-adapter constructor/options):
 *   - validators return the validated record or throw an Error carrying a
 *     canonical `reason`;
 *   - `BridgeReferencePort` options:
 *       `{ bridgeId, targets, staticAddress?, connectOutcomes? }` where
 *       `connectOutcomes` is consumed one per `connect()` call and defaults to
 *       `['connected', ...]` / success;
 *   - `getStatus(bridgeId?, target?)`; `connect(target)`; `disconnect(bridgeId)`;
 *     `getStaticAddress(bridgeId)` returns
 *       `{ bridgeId, staticAddress, provisioned: boolean }`;
 *   - `AstralBridgeService(port?, config?)` exposes `getStatus(target?)` only.
 */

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

const appTarget: BridgeTarget = {
  targetId: 'astral-app',
  kind: 'provident-app',
  label: 'Astral main app',
};

const webAppTarget: BridgeTarget = {
  targetId: 'local-wiki',
  kind: 'local-web-app',
};

function validConfigRecord(
  overrides: Partial<BridgeConfigRecord> = {},
): BridgeConfigRecord {
  return {
    schemaVersion: 1,
    bridgeId: 'bridge-1',
    target: appTarget,
    remoteEndpoint: 'wss://firmament.example.test/bridge',
    clientCertSecretRef: 'vault://bridge/client-cert',
    caCertificateSecretRef: 'vault://bridge/ca-cert',
    enabled: true,
    version: 1,
    label: 'Primary bridge',
    updatedAt: '2026-12-23T00:00:00.000Z',
    updatedBy: 'operator',
    encryptedSessionDisabled: false,
    ...overrides,
  } as BridgeConfigRecord;
}

describe('Unit I — bridge target validation (AR-08)', () => {
  it('accepts generic provident-app and local-web-app targets', () => {
    expect(validateBridgeTarget(appTarget)).toMatchObject(appTarget);
    expect(validateBridgeTarget(webAppTarget)).toMatchObject(webAppTarget);
  });

  it('accepts a target without the optional label', () => {
    const target = { targetId: 'bare-app', kind: 'provident-app' };
    const validated = validateBridgeTarget(target);
    expect(validated.targetId).toBe('bare-app');
    expect(validated.kind).toBe('provident-app');
    expect('schemaVersion' in validated).toBe(false);
  });

  it('refuses the retired/unknown astral target kind with bridge-target-invalid', async () => {
    await expectRefusal(
      () => validateBridgeTarget({ targetId: 'astral', kind: 'astral' }),
      'bridge-target-invalid',
    );
  });

  it('refuses missing/empty targetId or label of wrong type', async () => {
    await expectRefusal(
      () => validateBridgeTarget({ targetId: '', kind: 'provident-app' }),
      'bridge-target-invalid',
    );
    await expectRefusal(
      () => validateBridgeTarget({ targetId: 'x', kind: 'provident-app', label: 7 }),
      'bridge-target-invalid',
    );
    await expectRefusal(() => validateBridgeTarget(null), 'bridge-target-invalid');
  });

  it('refuses schemaVersion on the wire target descriptor', async () => {
    await expectRefusal(
      () =>
        validateBridgeTarget({
          schemaVersion: 1,
          targetId: 'astral-app',
          kind: 'provident-app',
        }),
      'value-not-admitted',
    );
  });
});

describe('Unit I — bridge status wire shape (AR-08)', () => {
  const disconnected: BridgeStatus = {
    bridgeId: 'bridge-1',
    state: 'disconnected',
    target: appTarget,
    encryptedSession: false,
  };

  it('accepts disconnected/connecting/failed statuses with exact wire keys and no schemaVersion', () => {
    for (const state of ['disconnected', 'connecting', 'failed'] as const) {
      const status: BridgeStatus = { ...disconnected, state };
      const validated = validateBridgeStatus(status);
      expect(validated.state).toBe(state);
      expect('schemaVersion' in validated).toBe(false);
      expect(Object.keys(validated).sort()).toEqual([
        'bridgeId',
        'encryptedSession',
        'state',
        'target',
      ]);
    }
  });

  it('accepts connected status with staticAddress and boolean encryptedSession seam', () => {
    const status: BridgeStatus = {
      bridgeId: 'bridge-1',
      state: 'connected',
      target: webAppTarget,
      staticAddress: 'https://bridge.example.test/local-wiki',
      encryptedSession: true,
    };
    const validated = validateBridgeStatus(status);
    expect(validated.staticAddress).toBe(status.staticAddress);
    expect(validated.encryptedSession).toBe(true);
    expect(Object.keys(validated).sort()).toEqual([
      'bridgeId',
      'encryptedSession',
      'staticAddress',
      'state',
      'target',
    ]);
  });

  it('accepts offline-caching as a wire-valid state (unreachable in phase 1 at the port)', () => {
    const validated = validateBridgeStatus({
      ...disconnected,
      state: 'offline-caching',
    });
    expect(validated.state).toBe('offline-caching');
  });

  it('rejects schemaVersion on the wire BridgeStatus', async () => {
    await expectRefusal(
      () => validateBridgeStatus({ ...disconnected, schemaVersion: 1 }),
      'value-not-admitted',
    );
  });

  it('rejects an unknown state or malformed target/encryptedSession', async () => {
    await expectRefusal(
      () => validateBridgeStatus({ ...disconnected, state: 'cached' }),
      ['bridge-target-invalid', 'value-not-admitted'],
    );
    await expectRefusal(
      () => validateBridgeStatus({ ...disconnected, encryptedSession: 'false' }),
      ['bridge-target-invalid', 'value-not-admitted'],
    );
    await expectRefusal(
      () => validateBridgeStatus({ ...disconnected, target: { targetId: 'x', kind: 'astral' } }),
      'bridge-target-invalid',
    );
  });

  it('rejects staticAddress on non-connected states', async () => {
    await expectRefusal(
      () =>
        validateBridgeStatus({
          ...disconnected,
          staticAddress: 'https://bridge.example.test/app',
        }),
      ['bridge-target-invalid', 'value-not-admitted'],
    );
  });

  it('rejects encrypted-session key-lifecycle / cache fields on wire status', async () => {
    await expectRefusal(
      () =>
        validateBridgeStatus({
          ...disconnected,
          encryptedSessionPrivateKey: '-----BEGIN PRIVATE KEY-----',
        }),
      ['secret-value-refused', 'value-not-admitted'],
    );
    await expectRefusal(
      () => validateBridgeStatus({ ...disconnected, offlineCache: { enabled: true } }),
      ['value-not-admitted'],
    );
  });
});

describe('Unit I — bridge config record (vault refs only)', () => {
  it('accepts a config record carrying schemaVersion and vault secret refs only', () => {
    const config = validConfigRecord();
    const validated = validateBridgeConfigRecord(config);
    expect(validated).toMatchObject(config);
    expect(validated.schemaVersion).toBe(1);
  });

  it('accepts a minimal required-field config record', () => {
    const minimal = {
      schemaVersion: 1,
      bridgeId: 'bridge-2',
      target: webAppTarget,
      remoteEndpoint: 'wss://firmament.example.test/bridge',
      clientCertSecretRef: 'vault://bridge/client-cert',
      enabled: false,
      version: 1,
    };
    expect(validateBridgeConfigRecord(minimal)).toMatchObject(minimal);
  });

  it('rejects malformed config / missing schemaVersion / bad target', async () => {
    const config = validConfigRecord();
    const { schemaVersion: _schemaVersion, ...withoutSchema } = config;
    await expectRefusal(
      () => validateBridgeConfigRecord(withoutSchema),
      ['config-invalid', 'value-not-admitted'],
    );
    await expectRefusal(
      () => validateBridgeConfigRecord({ ...config, remoteEndpoint: '' }),
      ['config-invalid', 'bridge-target-invalid', 'value-not-admitted'],
    );
    await expectRefusal(
      () => validateBridgeConfigRecord({ ...config, target: { targetId: 'x', kind: 'bogus' } }),
      'bridge-target-invalid',
    );
  });

  it('rejects inline private key/certificate/secret fields', async () => {
    const sentinel = '-----BEGIN PRIVATE KEY-----\nMIIsecretmaterial\n-----END PRIVATE KEY-----';
    for (const field of ['clientPrivateKey', 'caCertificate', 'clientKey', 'secret']) {
      const err = await expectRefusal(
        () => validateBridgeConfigRecord({ ...validConfigRecord(), [field]: sentinel }),
        ['secret-value-refused', 'value-not-admitted'],
      );
      expect(String(err.message)).not.toContain('MIIsecretmaterial');
    }
  });

  it('rejects non-vault values placed in vault secret-ref fields', async () => {
    await expectRefusal(
      () =>
        validateBridgeConfigRecord({
          ...validConfigRecord(),
          clientCertSecretRef: '-----BEGIN CERTIFICATE-----\nMIIcert\n-----END CERTIFICATE-----',
        }),
      ['secret-ref-invalid', 'secret-value-refused', 'value-not-admitted'],
    );
  });

  it('rejects encrypted-session key-lifecycle and phase-1 offline cache fields', async () => {
    await expectRefusal(
      () =>
        validateBridgeConfigRecord({
          ...validConfigRecord(),
          encryptedSessionKey: 'key-material',
        }),
      ['secret-value-refused', 'value-not-admitted', 'config-invalid'],
    );
    await expectRefusal(
      () =>
        validateBridgeConfigRecord({
          ...validConfigRecord(),
          offlineCache: { enabled: true, key: 'cache-key' },
        }),
      ['value-not-admitted', 'config-invalid', 'secret-value-refused'],
    );
  });
});

describe('Unit I — BridgeReferencePort in-memory state machine', () => {
  function makePort(options: ConstructorParameters<typeof BridgeReferencePort>[0] = {}) {
    return new BridgeReferencePort({
      bridgeId: 'bridge-1',
      targets: [appTarget, webAppTarget],
      staticAddress: 'https://bridge.example.test/astral',
      ...options,
    } as never);
  }

  it('starts disconnected with a pinned wire status and no schemaVersion', async () => {
    const port = makePort();
    const status = await port.getStatus('bridge-1');
    expect(status).toMatchObject({
      bridgeId: 'bridge-1',
      state: 'disconnected',
      target: appTarget,
      encryptedSession: false,
    });
    expect('staticAddress' in status).toBe(false);
    expect('schemaVersion' in status).toBe(false);
    expect(validateBridgeStatus(status)).toMatchObject(status);
  });

  it('disconnected -> connecting -> connected exposes staticAddress', async () => {
    const port = makePort();
    const connected = await port.connect(appTarget);
    expect(connected.state).toBe('connected');
    expect(connected.bridgeId).toBe('bridge-1');
    expect(connected.target).toEqual(appTarget);
    expect(connected.staticAddress).toBe('https://bridge.example.test/astral');
    expect(connected.encryptedSession).toBe(false);
    expect('schemaVersion' in connected).toBe(false);
    expect(validateBridgeStatus(connected)).toMatchObject(connected);

    const queried = await port.getStatus(undefined, appTarget);
    expect(queried.state).toBe('connected');
  });

  it('reports a generic local-web-app target connected state', async () => {
    const port = makePort({ targets: [webAppTarget] });
    const connected = await port.connect(webAppTarget);
    expect(connected.target).toEqual(webAppTarget);
    expect(connected.state).toBe('connected');
  });

  it('connect while connected/connecting is refused with bridge-state-refused', async () => {
    const port = makePort();
    const first = port.connect(appTarget);
    const secondErr = await captureError(() => port.connect(appTarget));
    expect(secondErr).toBeInstanceOf(Error);
    expect((secondErr as { reason?: string }).reason).toBe('bridge-state-refused');
    expect((await first).state).toBe('connected');

    await expectRefusal(() => port.connect(appTarget), 'bridge-state-refused');
  });

  it('disconnect tears the bridge down and drops staticAddress', async () => {
    const port = makePort();
    await port.connect(appTarget);
    const disconnected = await port.disconnect('bridge-1');
    expect(disconnected.state).toBe('disconnected');
    expect('staticAddress' in disconnected).toBe(false);
    await expectRefusal(
      () => port.getStaticAddress('bridge-1'),
      'bridge-static-address-unavailable',
    );
  });

  it('unknown bridgeId is refused with bridge-id-unknown', async () => {
    const port = makePort();
    await expectRefusal(() => port.disconnect('missing-bridge'), 'bridge-id-unknown');
    await expectRefusal(() => port.getStatus('missing-bridge'), 'bridge-id-unknown');
    await expectRefusal(() => port.getStaticAddress('missing-bridge'), 'bridge-id-unknown');
  });

  it('invalid and unknown connect targets are refused', async () => {
    const port = makePort();
    await expectRefusal(
      () => port.connect({ targetId: 'x', kind: 'astral' } as never),
      'bridge-target-invalid',
    );
    await expectRefusal(
      () => port.connect({ targetId: 'unconfigured', kind: 'provident-app' }),
      'bridge-target-unknown',
    );
    await expectRefusal(
      () => port.getStatus(undefined, { targetId: 'unconfigured', kind: 'local-web-app' }),
      'bridge-target-unknown',
    );
  });

  it('authentication failure moves to failed, grants no staticAddress, and permits retry', async () => {
    const port = makePort({ connectOutcomes: ['auth-failed', 'connected'] });
    await expectRefusal(() => port.connect(appTarget), 'bridge-auth-failed');

    const failed = await port.getStatus('bridge-1');
    expect(failed.state).toBe('failed');
    expect('staticAddress' in failed).toBe(false);
    await expectRefusal(
      () => port.getStaticAddress('bridge-1'),
      'bridge-static-address-unavailable',
    );

    // failed -> connecting -> connected retry
    const retried = await port.connect(appTarget);
    expect(retried.state).toBe('connected');
    expect(retried.staticAddress).toBe('https://bridge.example.test/astral');
  });

  it('connect failure moves to failed and permits retry', async () => {
    const port = makePort({ connectOutcomes: ['connect-failed', 'connected'] });
    await expectRefusal(() => port.connect(appTarget), 'bridge-connect-failed');
    expect((await port.getStatus('bridge-1')).state).toBe('failed');
    expect((await port.connect(appTarget)).state).toBe('connected');
  });

  it('static address unavailable when connected without a provisioned address', async () => {
    const port = new BridgeReferencePort({
      bridgeId: 'bridge-1',
      targets: [appTarget],
    } as never);
    const connected = await port.connect(appTarget);
    expect(connected.state).toBe('connected');
    expect('staticAddress' in connected).toBe(false);
    await expectRefusal(
      () => port.getStaticAddress('bridge-1'),
      'bridge-static-address-unavailable',
    );
  });

  it('getStaticAddress returns staticAddress/provisioned when connected', async () => {
    const port = makePort();
    await port.connect(appTarget);
    const address = await port.getStaticAddress('bridge-1');
    expect(address).toMatchObject({
      bridgeId: 'bridge-1',
      staticAddress: 'https://bridge.example.test/astral',
      provisioned: true,
    });
  });

  it('getPhase1CacheStatus always refuses with bridge-cache-unsupported', async () => {
    const port = makePort();
    const err = await expectRefusal(
      () => port.getPhase1CacheStatus('bridge-1'),
      'bridge-cache-unsupported',
    );
    expect(err).toBeInstanceOf(BridgeCacheUnsupportedError);

    // cache request is refused regardless of bridge connection state
    await port.connect(appTarget);
    await expectRefusal(
      () => port.getPhase1CacheStatus('bridge-1'),
      'bridge-cache-unsupported',
    );
  });

  it('disconnected is not mutated by a failed connect (no cache or partial state)', async () => {
    const port = makePort({ connectOutcomes: ['auth-failed'] });
    await expectRefusal(() => port.connect(appTarget), 'bridge-auth-failed');
    const status = await port.getStatus('bridge-1');
    expect(status.state).toBe('failed');
    expect(status.encryptedSession).toBe(false);
    expect('offlineCache' in status).toBe(false);
    expect('cacheState' in status).toBe(false);
    expect('encryptedSessionKey' in status).toBe(false);
  });
});

describe('Unit I — AstralBridgeService read-only status adapter', () => {
  it('defaults to a disconnected status for a supplied or configured target', async () => {
    const bare = new AstralBridgeService();
    const supplied = await bare.getStatus(appTarget);
    expect(supplied.state).toBe('disconnected');
    expect(supplied.target).toEqual(appTarget);
    expect(supplied.encryptedSession).toBe(false);
    expect('staticAddress' in supplied).toBe(false);
    expect('schemaVersion' in supplied).toBe(false);
    expect(validateBridgeStatus(supplied)).toMatchObject(supplied);
  });

  it('uses configured target/bridgeId when no port is injected', async () => {
    const config = validConfigRecord();
    const service = new AstralBridgeService(undefined, config);
    const status = await service.getStatus();
    expect(status).toMatchObject({
      bridgeId: config.bridgeId,
      state: 'disconnected',
      target: config.target,
      encryptedSession: false,
    });
    expect('staticAddress' in status).toBe(false);
  });

  it('refuses bridge-target-unknown when neither port nor configured/supplied target exists', async () => {
    const service = new AstralBridgeService();
    await expectRefusal(() => service.getStatus(), 'bridge-target-unknown');
  });

  it('delegates read-only status to an injected BridgePort without mutating it', async () => {
    const port = new BridgeReferencePort({
      bridgeId: 'bridge-1',
      targets: [appTarget],
      staticAddress: 'https://bridge.example.test/astral',
    } as never);
    const config = validConfigRecord();
    const service = new AstralBridgeService(port as never, config);

    const before = await service.getStatus();
    expect(before.state).toBe('disconnected');

    await port.connect(appTarget);
    const after = await service.getStatus();
    expect(after.state).toBe('connected');
    expect(after.staticAddress).toBe('https://bridge.example.test/astral');
    expect('schemaVersion' in after).toBe(false);
    expect(await port.getStatus('bridge-1')).toMatchObject({ state: 'connected' });
  });
});
