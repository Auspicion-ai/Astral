import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { ScopedCredentialVerifier } from '../src/reference/credentials';
import {
  FOUNDATION_LIMITS,
  GUEST_COOKIE_NAME,
} from '../src/reference/foundation-contracts';
import {
  InsufficientPushScopeError,
  UnauthorizedPushError,
} from '../src/domain/types';

/**
 * Unit E — E.1 foundation reference layer contracts.
 *
 * Contract refs: unit contracts E.1; handoff canonical JSON snapshot
 * `provident-node/strata/canonical/{limits,contracts}.json`.
 */

const LIMITS_PATH = fileURLToPath(
  new URL(
    '../docs/handoff/2026-12-23-astral-firmament/provident-node/strata/canonical/limits.json',
    import.meta.url,
  ),
);
const CONTRACTS_PATH = fileURLToPath(
  new URL(
    '../docs/handoff/2026-12-23-astral-firmament/provident-node/strata/canonical/contracts.json',
    import.meta.url,
  ),
);

const canonicalLimits = JSON.parse(readFileSync(LIMITS_PATH, 'utf8')).canonical as Record<
  string,
  { default: string }
>;
const canonicalContracts = JSON.parse(readFileSync(CONTRACTS_PATH, 'utf8')) as {
  cookies: Array<{ name: string; origin: string }>;
};

const EXPECTED_LIMITS: Record<string, number> = {
  'guest.sessionTtlMs': 3600000,
  'guest.sessionIdleTtlMs': 900000,
  'guest.sessionRotationIntervalMs': 900000,
  'guest.sessionMaxActive': 1024,
  'guest.sessionMaxPerIp': 64,
  // Canonical handoff key is `guest.sessionRecordMaxBytes` (16384).
  'guest.sessionRecordMaxBytes': 16384,
  'public.maxSlugBytes': 128,
  'public.maxPathBytes': 1024,
  'public.maxPathDepth': 16,
  'public.assetCacheMaxAgeSec': 86400,
  'tls.maxDomains': 64,
  'bundle.maxBundleBytes': 67108864,
  'bridge.maxTargets': 16,
  'admin.maxRoutes': 64,
  'contentStore.maxAssetBytes': 4194304,
};

function expectRefusal(
  fn: () => unknown,
  ctor: abstract new (...args: any[]) => Error,
  reason?: string,
): Error {
  let caught: unknown;
  try {
    fn();
  } catch (err) {
    caught = err;
  }
  expect(caught).toBeInstanceOf(ctor);
  const err = caught as Error & { reason?: string };
  if (reason !== undefined) {
    expect(err.reason).toBe(reason);
  }
  return err;
}

describe('Unit E — foundation canonical snapshot values', () => {
  it('GUEST_COOKIE_NAME matches the canonical public cookie name', () => {
    expect(GUEST_COOKIE_NAME).toBe('provident_guest_session');
    const cookie = canonicalContracts.cookies.find(
      (c) => c.name === 'provident_guest_session',
    );
    expect(cookie).toBeDefined();
    expect(cookie?.origin).toBe('public');
    expect(GUEST_COOKIE_NAME).toBe(cookie?.name);
  });

  it('FOUNDATION_LIMITS exposes the required canonical numeric limit keys', () => {
    expect(FOUNDATION_LIMITS).toBeTypeOf('object');
    for (const [key, expected] of Object.entries(EXPECTED_LIMITS)) {
      expect(FOUNDATION_LIMITS[key], `missing limit ${key}`).toBe(expected);
      expect(typeof FOUNDATION_LIMITS[key], `limit ${key} must be numeric`).toBe(
        'number',
      );
    }
  });

  it('FOUNDATION_LIMITS values match the handoff canonical JSON snapshot', () => {
    for (const key of Object.keys(EXPECTED_LIMITS)) {
      expect(canonicalLimits[key], `canonical snapshot missing ${key}`).toBeDefined();
      expect(
        Number(canonicalLimits[key].default),
        `snapshot value drift for ${key}`,
      ).toBe(FOUNDATION_LIMITS[key]);
    }
  });
});

describe('Unit E — ScopedCredentialVerifier seam', () => {
  const TOKEN = 'scoped-credential-secret-token';
  const VERIFIER = new ScopedCredentialVerifier({
    token: TOKEN,
    toolId: 'astrographer',
    scopes: ['astral:push', 'astral:read'],
  });

  it('verify(token, now?) returns {toolId, scopes} for a valid credential', () => {
    expect(VERIFIER.verify(TOKEN)).toEqual({
      toolId: 'astrographer',
      scopes: ['astral:push', 'astral:read'],
    });
  });

  it('refuses a missing or unknown token with UnauthorizedPushError (auth-required)', () => {
    expectRefusal(
      () => VERIFIER.verify('unknown-token'),
      UnauthorizedPushError,
      'auth-required',
    );
    expectRefusal(
      () => VERIFIER.verify(''),
      UnauthorizedPushError,
      'auth-required',
    );
    expectRefusal(
      () => VERIFIER.verify(undefined as unknown as string),
      UnauthorizedPushError,
      'auth-required',
    );
  });

  it('refuses a credential lacking astral:push scope with InsufficientPushScopeError (scope-insufficient)', () => {
    const readOnly = new ScopedCredentialVerifier({
      token: 'read-only-credential-token',
      toolId: 'astrographer',
      scopes: ['astral:read'],
    });
    expectRefusal(
      () => readOnly.verify('read-only-credential-token'),
      InsufficientPushScopeError,
      'scope-insufficient',
    );
  });

  it('honors expiresAt with an injected now clock and refuses expired credentials', () => {
    const expiring = new ScopedCredentialVerifier({
      token: 'expiring-credential-token',
      toolId: 'astrographer',
      scopes: ['astral:push'],
      expiresAt: 2000,
    });
    expect(expiring.verify('expiring-credential-token', 1999)).toEqual({
      toolId: 'astrographer',
      scopes: ['astral:push'],
    });
    expectRefusal(
      () => expiring.verify('expiring-credential-token', 2001),
      UnauthorizedPushError,
      'auth-required',
    );
  });

  it('never leaks the raw credential token in error messages', () => {
    const unknownErr = expectRefusal(
      () => VERIFIER.verify('raw-unknown-secret'),
      UnauthorizedPushError,
      'auth-required',
    );
    expect(unknownErr.message).not.toContain('raw-unknown-secret');

    const wrongScope = new ScopedCredentialVerifier({
      token: 'raw-wrong-scope-secret',
      toolId: 'astrographer',
      scopes: ['astral:read'],
    });
    const scopeErr = expectRefusal(
      () => wrongScope.verify('raw-wrong-scope-secret'),
      InsufficientPushScopeError,
      'scope-insufficient',
    );
    expect(scopeErr.message).not.toContain('raw-wrong-scope-secret');

    const expiring = new ScopedCredentialVerifier({
      token: 'raw-expired-secret',
      toolId: 'astrographer',
      scopes: ['astral:push'],
      expiresAt: 1000,
    });
    const expiredErr = expectRefusal(
      () => expiring.verify('raw-expired-secret', 2000),
      UnauthorizedPushError,
      'auth-required',
    );
    expect(expiredErr.message).not.toContain('raw-expired-secret');
  });
});
