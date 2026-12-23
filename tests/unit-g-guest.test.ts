import { describe, it, expect } from 'vitest';
import { createHash } from 'node:crypto';
import {
  GUEST_COOKIE_NAME,
  GuestSessionStore,
  serializeGuestSessionCookie,
  createGuestReadOnlyAuthority,
  createPublicViewerContext,
  assertGuestReadOnly,
  isPrivilegedOperator,
} from '../src/reference/guest';

/**
 * Unit G — G.1 Viewer/guest reference adapter (§4.1.1, §5.11, §6.13, AR-03/AR-10;
 * docs/specs/astral-revision-unit-contracts.md §G.1).
 *
 * Covers the guest session lifecycle/limits/rotation/revocation/restart/sweep,
 * canonical `provident_guest_session` cookie attributes, and the read-only
 * authority separation (outside closed DoorAuthority/CallerClass, no mutation/
 * operator/MCP authority).
 */

const PUBLIC_HOST = 'public.example.test';

function reasonOf(err: unknown): string {
  if (err && typeof err === 'object' && 'reason' in err) {
    const r = (err as { reason?: unknown }).reason;
    if (typeof r === 'string') return r;
  }
  return err instanceof Error ? err.message : String(err);
}

function expectRefusal(fn: () => unknown, reason: string): void {
  let err: unknown;
  try {
    fn();
  } catch (e) {
    err = e;
  }
  expect(err, `expected refusal ${reason}`).toBeDefined();
  expect(reasonOf(err)).toContain(reason);
}

function makeClock(start = 1_000_000): { now: () => number; advance: (ms: number) => void } {
  let current = start;
  return {
    now: () => current,
    advance: (ms: number) => {
      current += ms;
    },
  };
}

describe('Unit G — guest cookie name + serialization (§4.1.1, §5.11)', () => {
  it('uses the canonical guest cookie name', () => {
    expect(GUEST_COOKIE_NAME).toBe('provident_guest_session');
  });

  it('serializes the canonical public guest cookie attributes', () => {
    const cookie = serializeGuestSessionCookie('tok-abc');
    expect(cookie).toContain(`${GUEST_COOKIE_NAME}=tok-abc`);
    expect(cookie).toContain('Path=/');
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('SameSite=Lax');
    expect(cookie).toContain('Max-Age=3600');
    expect(cookie).not.toMatch(/Domain=/i);
    expect(cookie).not.toContain('Secure');
  });

  it('adds Secure under TLS and never adds Domain', () => {
    const cookie = serializeGuestSessionCookie('tok-abc', { secure: true });
    expect(cookie).toContain('Secure');
    expect(cookie).not.toMatch(/Domain=/i);
  });

  it('issues canonical cookie attributes and a token distinct from its stored hash', () => {
    const clock = makeClock();
    const store = new GuestSessionStore({ now: clock.now });
    const issued = store.issue(PUBLIC_HOST, { ip: '203.0.113.7', requestId: 'req-g-1' });
    expect(typeof issued.token).toBe('string');
    expect(issued.token.length).toBeGreaterThan(0);
    expect(issued.cookie).toContain(`${GUEST_COOKIE_NAME}=${issued.token}`);
    expect(issued.cookie).toContain('Path=/');
    expect(issued.cookie).toContain('HttpOnly');
    expect(issued.cookie).toContain('SameSite=Lax');
    expect(issued.cookie).toContain('Max-Age=3600');
    expect(issued.cookie).not.toMatch(/Domain=/i);

    const expectedHash = createHash('sha256').update(issued.token).digest('hex');
    expect(issued.session.tokenHash).toBe(expectedHash);
    expect(issued.session.tokenHash).toMatch(/^[0-9a-f]{64}$/);
    expect(issued.session.tokenHash).not.toBe(issued.token);
    expect(JSON.stringify(issued.session)).not.toContain(issued.token);
  });

  it('derives Max-Age from floor(ttlMs / 1000)', () => {
    const clock = makeClock();
    const store = new GuestSessionStore({ now: clock.now, ttlMs: 1500 });
    const issued = store.issue(PUBLIC_HOST);
    expect(issued.cookie).toContain('Max-Age=1');
  });

  it('marks cookies Secure when the store is constructed with secure:true', () => {
    const clock = makeClock();
    const store = new GuestSessionStore({ now: clock.now, secure: true });
    const issued = store.issue(PUBLIC_HOST);
    expect(issued.cookie).toContain('Secure');
    expect(issued.cookie).not.toMatch(/Domain=/i);
  });
});

describe('Unit G — GuestSession canonical record (§G.1)', () => {
  it('issues a schemaVersion:1 guest-read-only session with required fields', () => {
    const clock = makeClock();
    const store = new GuestSessionStore({ now: clock.now });
    const { session } = store.issue(PUBLIC_HOST, { ip: '203.0.113.7', requestId: 'req-g-2' });

    expect(session.schemaVersion).toBe(1);
    expect(typeof session.guestSessionId).toBe('string');
    expect(session.guestSessionId.length).toBeGreaterThan(0);
    expect(session.authorityClass).toBe('guest-read-only');
    expect(session.publicHost).toBe(PUBLIC_HOST);
    expect(session.createdAt).toBeDefined();
    expect(session.expiresAt).toBeDefined();
    expect(session.lastSeenAt).toBeDefined();
    expect(session.state).toBe('active');
    expect(session.version).toBe(1);
    expect(session.requestId).toBe('req-g-2');
    // ipHash must be a hash, never the raw IP string.
    if (session.ipHash !== undefined) {
      expect(session.ipHash).not.toBe('203.0.113.7');
      expect(session.ipHash).toMatch(/^[0-9a-f]+$/);
    }
    // Guest sessions are outside the closed DoorAuthority/CallerClass unions.
    expect((session as unknown as Record<string, unknown>).doorAuthority).toBeUndefined();
    expect((session as unknown as Record<string, unknown>).callerClass).toBeUndefined();
  });

  it('validates a live session and binds it to the public host', () => {
    const clock = makeClock();
    const store = new GuestSessionStore({ now: clock.now });
    const { token, session } = store.issue(PUBLIC_HOST);
    const live = store.validate(token, PUBLIC_HOST);
    expect(live.guestSessionId).toBe(session.guestSessionId);
    expect(live.state).toBe('active');
    // Optional host argument omitted: still validates.
    expect(store.validate(token).guestSessionId).toBe(session.guestSessionId);
    // Wrong public host is invalid (public-origin cookie isolation).
    expectRefusal(() => store.validate(token, 'app.example.test'), 'guest-session-invalid');
  });

  it('rejects forged/unknown tokens with guest-session-invalid', () => {
    const clock = makeClock();
    const store = new GuestSessionStore({ now: clock.now });
    store.issue(PUBLIC_HOST);
    expectRefusal(() => store.validate('not-a-real-guest-token'), 'guest-session-invalid');
  });
});

describe('Unit G — guest session lifecycle + limits (§G.1)', () => {
  it('expires sessions at the TTL', () => {
    const clock = makeClock();
    const store = new GuestSessionStore({ now: clock.now, ttlMs: 1000 });
    const { token } = store.issue(PUBLIC_HOST);
    expect(() => store.validate(token)).not.toThrow();
    clock.advance(1001);
    expectRefusal(() => store.validate(token), 'guest-session-expired');
  });

  it('expires sessions after the idle TTL', () => {
    const clock = makeClock();
    const store = new GuestSessionStore({ now: clock.now, ttlMs: 10_000, idleTtlMs: 500 });
    const { token } = store.issue(PUBLIC_HOST);
    clock.advance(501);
    expectRefusal(() => store.validate(token), 'guest-session-expired');
  });

  it('refreshes lastSeenAt on validation so idle TTL is measured from last activity', () => {
    const clock = makeClock();
    const store = new GuestSessionStore({ now: clock.now, ttlMs: 10_000, idleTtlMs: 500 });
    const { token } = store.issue(PUBLIC_HOST);
    clock.advance(300);
    expect(() => store.validate(token)).not.toThrow();
    clock.advance(300);
    expect(() => store.validate(token)).not.toThrow();
  });

  it('rotates to a new token/session and invalidates the old token', () => {
    const clock = makeClock();
    const store = new GuestSessionStore({
      now: clock.now,
      ttlMs: 10_000,
      rotationIntervalMs: 500,
    });
    const first = store.issue(PUBLIC_HOST);
    clock.advance(600);
    const rotated = store.rotate(first.token);
    expect(rotated.token).not.toBe(first.token);
    expect(rotated.cookie).toContain(`${GUEST_COOKIE_NAME}=${rotated.token}`);
    expect(rotated.session.guestSessionId).not.toBe(first.session.guestSessionId);
    expect(rotated.session.tokenHash).toBe(
      createHash('sha256').update(rotated.token).digest('hex'),
    );
    expect(rotated.session.rotatedFromTokenHash).toBe(first.session.tokenHash);
    expect(rotated.session.rotatedAt).toBeDefined();
    expect(rotated.session.version).toBeGreaterThan(first.session.version);
    expect(rotated.session.state).toBe('active');

    expectRefusal(() => store.validate(first.token), 'guest-session-invalid');
    expect(() => store.validate(rotated.token)).not.toThrow();
  });

  it('revokes a single session and reports guest-session-revoked', () => {
    const clock = makeClock();
    const store = new GuestSessionStore({ now: clock.now });
    const a = store.issue(PUBLIC_HOST);
    const b = store.issue(PUBLIC_HOST);
    store.revoke(a.token);
    expectRefusal(() => store.validate(a.token), 'guest-session-revoked');
    expect(() => store.validate(b.token)).not.toThrow();
  });

  it('revokeAll revokes every active guest session', () => {
    const clock = makeClock();
    const store = new GuestSessionStore({ now: clock.now });
    const a = store.issue(PUBLIC_HOST);
    const b = store.issue(PUBLIC_HOST);
    store.revokeAll();
    expectRefusal(() => store.validate(a.token), 'guest-session-revoked');
    expectRefusal(() => store.validate(b.token), 'guest-session-revoked');
  });

  it('restart (new in-memory store) logs all guests out', () => {
    const clock = makeClock();
    const first = new GuestSessionStore({ now: clock.now });
    const { token } = first.issue(PUBLIC_HOST);
    const restarted = new GuestSessionStore({ now: clock.now });
    expectRefusal(() => restarted.validate(token), 'guest-session-invalid');
  });

  it('enforces the maxActive capacity limit with guest-session-refused', () => {
    const clock = makeClock();
    const store = new GuestSessionStore({ now: clock.now, maxActive: 2, maxPerIp: 10 });
    store.issue(PUBLIC_HOST, { ip: '203.0.113.1' });
    store.issue(PUBLIC_HOST, { ip: '203.0.113.2' });
    expectRefusal(() => store.issue(PUBLIC_HOST, { ip: '203.0.113.3' }), 'guest-session-refused');
  });

  it('enforces the maxPerIp limit with guest-session-refused', () => {
    const clock = makeClock();
    const store = new GuestSessionStore({ now: clock.now, maxActive: 10, maxPerIp: 2 });
    store.issue(PUBLIC_HOST, { ip: '203.0.113.9' });
    store.issue(PUBLIC_HOST, { ip: '203.0.113.9' });
    expectRefusal(() => store.issue(PUBLIC_HOST, { ip: '203.0.113.9' }), 'guest-session-refused');
  });

  it('sweep frees capacity from expired sessions', () => {
    const clock = makeClock();
    const store = new GuestSessionStore({ now: clock.now, ttlMs: 1000, maxActive: 1 });
    const old = store.issue(PUBLIC_HOST, { ip: '203.0.113.1' });
    clock.advance(1001);
    store.sweep();
    // Capacity is reclaimed after sweeping the expired record.
    const fresh = store.issue(PUBLIC_HOST, { ip: '203.0.113.2' });
    expect(fresh.session.state).toBe('active');
    expectRefusal(() => store.validate(old.token), 'guest-session-expired');
  });

  it('sweep retains live sessions', () => {
    const clock = makeClock();
    const store = new GuestSessionStore({ now: clock.now, ttlMs: 10_000, maxActive: 1 });
    const live = store.issue(PUBLIC_HOST, { ip: '203.0.113.1' });
    clock.advance(500);
    store.sweep();
    expect(() => store.validate(live.token)).not.toThrow();
    expectRefusal(() => store.issue(PUBLIC_HOST, { ip: '203.0.113.2' }), 'guest-session-refused');
  });
});

describe('Unit G — guest read-only authority separation (§4.1.1, §6.13)', () => {
  it('creates a guest read-only authority scoped only to public-projection-read', () => {
    const clock = makeClock();
    const store = new GuestSessionStore({ now: clock.now });
    const { session } = store.issue(PUBLIC_HOST);
    const authority = createGuestReadOnlyAuthority(session, PUBLIC_HOST);
    const serialized = JSON.stringify(authority);
    expect(serialized).toContain('public-projection-read');
    expect(serialized).toContain(session.guestSessionId);
    const kind = (authority as unknown as Record<string, unknown>).kind;
    if (typeof kind === 'string') {
      expect(['client', 'host', 'runtime']).not.toContain(kind);
    }
  });

  it('builds a guest public viewer context and allows only public projection reads', () => {
    const clock = makeClock();
    const store = new GuestSessionStore({ now: clock.now });
    const { session } = store.issue(PUBLIC_HOST);
    const viewer = createPublicViewerContext({
      publicHost: PUBLIC_HOST,
      requestId: 'req-g-ctx',
      guestSession: session,
    });
    expect(() => assertGuestReadOnly(viewer, 'public-projection-read')).not.toThrow();

    for (const action of ['mutate', 'write', 'delete', 'push', 'operator', 'admin', 'mcp']) {
      expectRefusal(() => assertGuestReadOnly(viewer, action), 'guest-authority-forbidden');
    }
  });

  it('treats guests as never operator/privileged', () => {
    const clock = makeClock();
    const store = new GuestSessionStore({ now: clock.now });
    const { session } = store.issue(PUBLIC_HOST);
    const viewer = createPublicViewerContext({
      publicHost: PUBLIC_HOST,
      requestId: 'req-g-ctx-2',
      guestSession: session,
    });
    expect(isPrivilegedOperator(viewer)).toBe(false);
    expect(isPrivilegedOperator({ guestSession: session, kind: 'guest-read-only' })).toBe(false);
  });

  it('does not leak raw token or secret material in viewer/authority records', () => {
    const clock = makeClock();
    const store = new GuestSessionStore({ now: clock.now });
    const { token, session } = store.issue(PUBLIC_HOST);
    const viewer = createPublicViewerContext({
      publicHost: PUBLIC_HOST,
      requestId: 'req-g-ctx-3',
      guestSession: session,
    });
    const authority = createGuestReadOnlyAuthority(session, PUBLIC_HOST);
    expect(JSON.stringify(viewer)).not.toContain(token);
    expect(JSON.stringify(authority)).not.toContain(token);
  });
});
