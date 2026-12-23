/**
 * Astral — Firmament bridge reference adapter (Unit I / AR-08 / D-AST-06).
 *
 * Production bridge transport/mTLS/keepalive/static-address ownership is
 * Provident-Node host-runtime (GAP-19). This reference adapter provides the
 * wire-shape validators, phase-1 cache refusal, and an in-memory state machine
 * with no network code or key lifecycle.
 */
import { FOUNDATION_LIMITS } from './foundation-contracts';

export class BridgeValidationError extends Error {
  readonly reason: string;
  constructor(reason: string, message = reason) {
    super(message);
    this.name = 'BridgeValidationError';
    this.reason = reason;
  }
}

export class BridgeCacheUnsupportedError extends Error {
  readonly reason = 'bridge-cache-unsupported';
  constructor(message = 'Offline fallback cache is deferred/unsupported in phase 1') {
    super(message);
    this.name = 'BridgeCacheUnsupportedError';
  }
}

export interface BridgeTarget {
  targetId: string;
  kind: 'provident-app' | 'local-web-app';
  label?: string;
}

export type BridgeState =
  | 'disconnected'
  | 'connecting'
  | 'connected'
  | 'offline-caching'
  | 'failed';

export interface BridgeStatus {
  bridgeId: string;
  state: BridgeState;
  target: BridgeTarget;
  staticAddress?: string;
  encryptedSession: boolean;
}

export interface BridgeConfigRecord {
  schemaVersion: 1;
  bridgeId: string;
  target: BridgeTarget;
  remoteEndpoint: string;
  clientCertSecretRef: string;
  caCertificateSecretRef?: string;
  enabled: boolean;
  version: number;
  label?: string;
  updatedAt?: string;
  updatedBy?: string;
  encryptedSessionDisabled?: boolean;
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function hasSecretField(obj: Record<string, unknown>): boolean {
  for (const key of Object.keys(obj)) {
    if (/private[-_]?key|secret$|keylifecycle|key[-_]material/i.test(key)) {
      if (key === 'clientCertSecretRef' || key === 'caCertificateSecretRef') continue;
      return true;
    }
  }
  return false;
}

const TARGET_KINDS = new Set(['provident-app', 'local-web-app']);
const STATUS_STATES = new Set([
  'disconnected',
  'connecting',
  'connected',
  'offline-caching',
  'failed',
]);

export function validateBridgeTarget(input: unknown): BridgeTarget {
  if (!isPlainObject(input)) {
    throw new BridgeValidationError('bridge-target-invalid', 'Invalid bridge target');
  }
  if ('schemaVersion' in input) {
    throw new BridgeValidationError('value-not-admitted', 'schemaVersion is not admitted');
  }
  const allowed = new Set(['targetId', 'kind', 'label']);
  for (const key of Object.keys(input)) {
    if (!allowed.has(key)) {
      throw new BridgeValidationError('value-not-admitted', 'Unrecognized bridge target field');
    }
  }
  if (
    typeof input.targetId !== 'string' ||
    input.targetId.length === 0 ||
    input.targetId.length > 256 ||
    typeof input.kind !== 'string' ||
    !TARGET_KINDS.has(input.kind) ||
    (input.label !== undefined && typeof input.label !== 'string')
  ) {
    throw new BridgeValidationError('bridge-target-invalid', 'Invalid bridge target');
  }
  const target: BridgeTarget = {
    targetId: input.targetId,
    kind: input.kind as BridgeTarget['kind'],
  };
  if (input.label !== undefined) target.label = input.label;
  return target;
}

export function validateBridgeStatus(input: unknown): BridgeStatus {
  if (!isPlainObject(input)) {
    throw new BridgeValidationError('bridge-target-invalid', 'Invalid bridge status');
  }
  if ('schemaVersion' in input) {
    throw new BridgeValidationError('value-not-admitted', 'schemaVersion is not admitted');
  }
  if (hasSecretField(input)) {
    throw new BridgeValidationError('secret-value-refused', 'Secret material is not admitted');
  }
  const allowed = new Set([
    'bridgeId',
    'state',
    'target',
    'staticAddress',
    'encryptedSession',
  ]);
  for (const key of Object.keys(input)) {
    if (!allowed.has(key)) {
      throw new BridgeValidationError('value-not-admitted', 'Unrecognized bridge status field');
    }
  }
  if (
    typeof input.bridgeId !== 'string' ||
    input.bridgeId.length === 0 ||
    typeof input.state !== 'string' ||
    !STATUS_STATES.has(input.state) ||
    typeof input.encryptedSession !== 'boolean'
  ) {
    throw new BridgeValidationError('value-not-admitted', 'Invalid bridge status');
  }
  const target = validateBridgeTarget(input.target);
  if (input.staticAddress !== undefined) {
    if (
      input.state !== 'connected' ||
      typeof input.staticAddress !== 'string' ||
      input.staticAddress.length === 0
    ) {
      throw new BridgeValidationError('value-not-admitted', 'Invalid static address');
    }
  }
  const status: BridgeStatus = {
    bridgeId: input.bridgeId,
    state: input.state as BridgeState,
    target,
    encryptedSession: input.encryptedSession,
  };
  if (input.staticAddress !== undefined) status.staticAddress = input.staticAddress;
  return status;
}

const CONFIG_FIELDS = new Set([
  'schemaVersion',
  'bridgeId',
  'target',
  'remoteEndpoint',
  'clientCertSecretRef',
  'caCertificateSecretRef',
  'enabled',
  'version',
  'label',
  'updatedAt',
  'updatedBy',
  'encryptedSessionDisabled',
]);

function isVaultRef(value: unknown): value is string {
  return typeof value === 'string' && /^vault:\/\/[A-Za-z0-9._/-]+$/.test(value);
}

export function validateBridgeConfigRecord(input: unknown): BridgeConfigRecord {
  if (!isPlainObject(input)) {
    throw new BridgeValidationError('config-invalid', 'Invalid bridge config');
  }
  for (const key of Object.keys(input)) {
    if (
      !CONFIG_FIELDS.has(key) &&
      (/private|secret|certificate|key|offlinecache/i.test(key) && !/secretref$/i.test(key))
    ) {
      throw new BridgeValidationError('secret-value-refused', 'Secret material is not admitted');
    }
    if (!CONFIG_FIELDS.has(key)) {
      throw new BridgeValidationError('value-not-admitted', 'Unrecognized bridge config field');
    }
  }
  if (
    input.schemaVersion !== 1 ||
    typeof input.bridgeId !== 'string' ||
    input.bridgeId.length === 0 ||
    typeof input.remoteEndpoint !== 'string' ||
    input.remoteEndpoint.length === 0 ||
    typeof input.enabled !== 'boolean' ||
    typeof input.version !== 'number' ||
    !Number.isInteger(input.version) ||
    input.version < 1 ||
    (input.label !== undefined && typeof input.label !== 'string') ||
    (input.updatedAt !== undefined && typeof input.updatedAt !== 'string') ||
    (input.updatedBy !== undefined && typeof input.updatedBy !== 'string') ||
    (input.encryptedSessionDisabled !== undefined &&
      typeof input.encryptedSessionDisabled !== 'boolean')
  ) {
    throw new BridgeValidationError('config-invalid', 'Invalid bridge config');
  }
  const target = validateBridgeTarget(input.target);
  if (!isVaultRef(input.clientCertSecretRef)) {
    throw new BridgeValidationError('secret-ref-invalid', 'Invalid client certificate secret ref');
  }
  if (
    input.caCertificateSecretRef !== undefined &&
    !isVaultRef(input.caCertificateSecretRef)
  ) {
    throw new BridgeValidationError('secret-ref-invalid', 'Invalid CA certificate secret ref');
  }
  return {
    schemaVersion: 1,
    bridgeId: input.bridgeId,
    target,
    remoteEndpoint: input.remoteEndpoint,
    clientCertSecretRef: input.clientCertSecretRef,
    ...(input.caCertificateSecretRef !== undefined
      ? { caCertificateSecretRef: input.caCertificateSecretRef as string }
      : {}),
    enabled: input.enabled,
    version: input.version,
    ...(input.label !== undefined ? { label: input.label as string } : {}),
    ...(input.updatedAt !== undefined ? { updatedAt: input.updatedAt as string } : {}),
    ...(input.updatedBy !== undefined ? { updatedBy: input.updatedBy as string } : {}),
    ...(input.encryptedSessionDisabled !== undefined
      ? { encryptedSessionDisabled: input.encryptedSessionDisabled as boolean }
      : {}),
  };
}

export interface BridgeReferencePortOptions {
  bridgeId?: string;
  targets?: BridgeTarget[];
  staticAddress?: string;
  connectOutcomes?: Array<'connected' | 'auth-failed' | 'connect-failed'>;
}

export interface BridgePort {
  getStatus(bridgeId?: string, target?: BridgeTarget): Promise<BridgeStatus> | BridgeStatus;
  connect(target: BridgeTarget): Promise<BridgeStatus> | BridgeStatus;
  disconnect(bridgeId: string): Promise<BridgeStatus> | BridgeStatus;
  getStaticAddress(
    bridgeId: string,
  ): Promise<{ bridgeId: string; staticAddress: string; provisioned: boolean }> |
    { bridgeId: string; staticAddress: string; provisioned: boolean };
  getPhase1CacheStatus(bridgeId: string): Promise<never> | never;
}

export class BridgeReferencePort implements BridgePort {
  private readonly bridgeId: string;
  private readonly targets: BridgeTarget[];
  private readonly staticAddress?: string;
  private readonly outcomes: Array<'connected' | 'auth-failed' | 'connect-failed'>;
  private state: BridgeState = 'disconnected';
  private currentTarget?: BridgeTarget;

  constructor(options: BridgeReferencePortOptions = {}) {
    this.bridgeId = options.bridgeId ?? 'bridge-1';
    this.targets = (options.targets ?? []).map((t) => validateBridgeTarget(t));
    this.staticAddress = options.staticAddress;
    this.outcomes = options.connectOutcomes ? [...options.connectOutcomes] : [];
  }

  private findTarget(input: unknown): BridgeTarget {
    const target = validateBridgeTarget(input);
    const found = this.targets.find(
      (t) => t.targetId === target.targetId && t.kind === target.kind,
    );
    if (!found) {
      throw new BridgeValidationError('bridge-target-unknown', 'Unknown bridge target');
    }
    return found;
  }

  private status(): BridgeStatus {
    const target = this.currentTarget ?? this.targets[0];
    if (!target) {
      throw new BridgeValidationError('bridge-target-unknown', 'No bridge target');
    }
    const status: BridgeStatus = {
      bridgeId: this.bridgeId,
      state: this.state,
      target: { ...target },
      encryptedSession: false,
    };
    if (this.state === 'connected' && this.staticAddress) {
      status.staticAddress = this.staticAddress;
    }
    return status;
  }

  getStatus(bridgeId?: string, target?: BridgeTarget): BridgeStatus {
    if (bridgeId !== undefined && bridgeId !== this.bridgeId) {
      throw new BridgeValidationError('bridge-id-unknown', 'Unknown bridge id');
    }
    if (target !== undefined) {
      this.findTarget(target);
    }
    return this.status();
  }

  connect(target: BridgeTarget): BridgeStatus {
    const resolved = this.findTarget(target);
    if (this.state === 'connected' || this.state === 'connecting') {
      throw new BridgeValidationError('bridge-state-refused', 'Bridge already connected/connecting');
    }
    this.currentTarget = resolved;
    this.state = 'connecting';
    const outcome = this.outcomes.shift() ?? 'connected';
    if (outcome === 'auth-failed') {
      this.state = 'failed';
      throw new BridgeValidationError('bridge-auth-failed', 'Bridge authentication failed');
    }
    if (outcome === 'connect-failed') {
      this.state = 'failed';
      throw new BridgeValidationError('bridge-connect-failed', 'Bridge connection failed');
    }
    this.state = 'connected';
    return this.status();
  }

  disconnect(bridgeId: string): BridgeStatus {
    if (bridgeId !== this.bridgeId) {
      throw new BridgeValidationError('bridge-id-unknown', 'Unknown bridge id');
    }
    this.state = 'disconnected';
    return this.status();
  }

  getStaticAddress(bridgeId: string): {
    bridgeId: string;
    staticAddress: string;
    provisioned: boolean;
  } {
    if (bridgeId !== this.bridgeId) {
      throw new BridgeValidationError('bridge-id-unknown', 'Unknown bridge id');
    }
    if (this.state !== 'connected' || !this.staticAddress) {
      throw new BridgeValidationError(
        'bridge-static-address-unavailable',
        'Static address unavailable',
      );
    }
    return {
      bridgeId: this.bridgeId,
      staticAddress: this.staticAddress,
      provisioned: true,
    };
  }

  getPhase1CacheStatus(_bridgeId: string): never {
    throw new BridgeCacheUnsupportedError();
  }
}

export class AstralBridgeService {
  private readonly port?: BridgePort;
  private readonly config?: BridgeConfigRecord;

  constructor(port?: BridgePort, config?: BridgeConfigRecord) {
    this.port = port;
    this.config = config
      ? validateBridgeConfigRecord(config)
      : undefined;
  }

  getStatus(target?: BridgeTarget): BridgeStatus {
    if (this.port) {
      const status = this.port.getStatus(this.config?.bridgeId, target);
      if (status instanceof Promise) {
        throw new BridgeValidationError('bridge-target-invalid', 'Async bridge port unsupported here');
      }
      return validateBridgeStatus(status);
    }
    const resolvedTarget = target ?? this.config?.target;
    if (!resolvedTarget) {
      throw new BridgeValidationError('bridge-target-unknown', 'No bridge target configured');
    }
    const validated = validateBridgeTarget(resolvedTarget);
    return validateBridgeStatus({
      bridgeId: this.config?.bridgeId ?? 'astral-bridge',
      state: 'disconnected',
      target: validated,
      encryptedSession: false,
    });
  }
}

// Keep canonical limit constants referenced (bridge max targets contract).
export const BRIDGE_MAX_TARGETS =
  FOUNDATION_LIMITS['bridge.maxTargets'] ?? 16;
