/**
 * Astral — in-memory guest session reference adapter (Unit G / AR-03, D-35
 * follow-up). Production session store/cookie authority lives in Provident-Node
 * `security-auth`; this reference adapter mirrors the canonical cookie,
 * lifecycle, bounded in-memory store, and read-only public-projection scope.
 */
import { createHash, randomBytes } from 'node:crypto';
import {
  FOUNDATION_LIMITS,
  GUEST_COOKIE_NAME,
} from './foundation-constants';

export { GUEST_COOKIE_NAME } from './foundation-constants';

export class GuestSessionError extends Error {
  readonly reason: string;
  constructor(reason: string, message = reason) {
    super(message);
    this.name = 'GuestSessionError';
    this.reason = reason;
  }
}

export class GuestAuthorityForbiddenError extends Error {
  readonly reason = 'guest-authority-forbidden';
  constructor(message = 'Guest authority forbidden') {
    super(message);
    this.name = 'GuestAuthorityForbiddenError';
  }
}

export type GuestSessionState = 'active' | 'rotated' | 'revoked' | 'expired';

export interface GuestSession {
  schemaVersion: 1;
  guestSessionId: string;
  authorityClass: 'guest-read-only';
  tokenHash: string;
  publicHost: string;
  createdAt: string;
  expiresAt: string;
  lastSeenAt: string;
  state: GuestSessionState;
  version: number;
  rotatedFromTokenHash?: string;
  rotatedAt?: string;
  revokedAt?: string;
  ipHash?: string;
  requestId?: string;
}

export interface GuestReadOnlyAuthority {
  schemaVersion: 1;
  kind: 'guest-read-only';
  authorityClass: 'guest-read-only';
  guestSessionId: string;
  publicHost: string;
  scope: 'public-projection-read';
  expiresAt: string;
}

export interface AuthenticatedViewerRef {
  schemaVersion: 1;
  kind: 'authenticated-viewer';
  principalRef: string;
  publicHost: string;
  scopes: string[];
  roles: string[];
}

export interface PublicViewerContext {
  schemaVersion: 1;
  kind: 'public-viewer';
  authority: GuestReadOnlyAuthority | AuthenticatedViewerRef;
  publicHost: string;
  requestId: string;
}

export interface GuestSessionStoreOptions {
  now?: () => number;
  ttlMs?: number;
  idleTtlMs?: number;
  rotationIntervalMs?: number;
  maxActive?: number;
  maxPerIp?: number;
  maxRecordBytes?: number;
  secure?: boolean;
}

export interface IssuedGuestSession {
  session: GuestSession;
  token: string;
  cookie: string;
}

function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

function iso(ms: number): string {
  return new Date(ms).toISOString();
}

export function serializeGuestSessionCookie(
  token: string,
  options: { secure?: boolean; ttlMs?: number; maxAgeSec?: number } = {},
): string {
  const maxAge =
    options.maxAgeSec ??
    Math.floor(
      (options.ttlMs ?? FOUNDATION_LIMITS['guest.sessionTtlMs']) / 1000,
    );
  return (
    `${GUEST_COOKIE_NAME}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}` +
    (options.secure ? '; Secure' : '')
  );
}

export class GuestSessionStore {
  private readonly now: () => number;
  private readonly ttlMs: number;
  private readonly idleTtlMs: number;
  private readonly rotationIntervalMs: number;
  private readonly maxActive: number;
  private readonly maxPerIp: number;
  private readonly maxRecordBytes: number;
  private readonly secure: boolean;
  private readonly sessions = new Map<string, GuestSession>();

  constructor(options: GuestSessionStoreOptions = {}) {
    this.now = options.now ?? (() => Date.now());
    this.ttlMs = options.ttlMs ?? FOUNDATION_LIMITS['guest.sessionTtlMs'];
    this.idleTtlMs = options.idleTtlMs ?? FOUNDATION_LIMITS['guest.sessionIdleTtlMs'];
    this.rotationIntervalMs =
      options.rotationIntervalMs ?? FOUNDATION_LIMITS['guest.sessionRotationIntervalMs'];
    this.maxActive = options.maxActive ?? FOUNDATION_LIMITS['guest.sessionMaxActive'];
    this.maxPerIp = options.maxPerIp ?? FOUNDATION_LIMITS['guest.sessionMaxPerIp'];
    this.maxRecordBytes =
      options.maxRecordBytes ?? FOUNDATION_LIMITS['guest.sessionRecordMaxBytes'];
    this.secure = options.secure ?? false;
  }

  private clone(session: GuestSession): GuestSession {
    return { ...session };
  }

  private isExpired(session: GuestSession, now: number): boolean {
    const expires = Date.parse(session.expiresAt);
    const lastSeen = Date.parse(session.lastSeenAt);
    return now > expires || now - lastSeen > this.idleTtlMs;
  }

  private activeSessions(now: number): GuestSession[] {
    return [...this.sessions.values()].filter(
      (s) => s.state === 'active' && !this.isExpired(s, now),
    );
  }

  issue(
    publicHost: string,
    options: { ip?: string; requestId?: string } = {},
  ): IssuedGuestSession {
    if (typeof publicHost !== 'string' || publicHost.trim().length === 0) {
      throw new GuestSessionError('guest-session-refused', 'Invalid public host');
    }
    const now = this.now();
    const active = this.activeSessions(now);
    if (active.length >= this.maxActive) {
      throw new GuestSessionError('guest-session-refused', 'Guest session capacity reached');
    }
    const ipHash = options.ip ? sha256(`ip:${options.ip}`) : undefined;
    if (ipHash) {
      const perIp = active.filter((s) => s.ipHash === ipHash).length;
      if (perIp >= this.maxPerIp) {
        throw new GuestSessionError('guest-session-refused', 'Guest session per-IP limit reached');
      }
    }
    const token = randomBytes(24).toString('hex');
    const tokenHash = sha256(token);
    const session: GuestSession = {
      schemaVersion: 1,
      guestSessionId: randomBytes(12).toString('hex'),
      authorityClass: 'guest-read-only',
      tokenHash,
      publicHost,
      createdAt: iso(now),
      expiresAt: iso(now + this.ttlMs),
      lastSeenAt: iso(now),
      state: 'active',
      version: 1,
      ...(ipHash ? { ipHash } : {}),
      ...(options.requestId ? { requestId: options.requestId } : {}),
    };
    if (Buffer.byteLength(JSON.stringify(session), 'utf8') > this.maxRecordBytes) {
      throw new GuestSessionError('guest-session-refused', 'Guest session record too large');
    }
    this.sessions.set(tokenHash, session);
    return {
      session: this.clone(session),
      token,
      cookie: serializeGuestSessionCookie(token, { secure: this.secure, ttlMs: this.ttlMs }),
    };
  }

  validate(token: string, publicHost?: string): GuestSession {
    if (typeof token !== 'string' || token.length === 0) {
      throw new GuestSessionError('guest-session-invalid', 'Invalid guest session token');
    }
    const session = this.sessions.get(sha256(token));
    if (!session) {
      throw new GuestSessionError('guest-session-invalid', 'Invalid guest session token');
    }
    if (session.state === 'revoked') {
      throw new GuestSessionError('guest-session-revoked', 'Guest session revoked');
    }
    if (session.state === 'expired') {
      throw new GuestSessionError('guest-session-expired', 'Guest session expired');
    }
    if (session.state === 'rotated') {
      throw new GuestSessionError('guest-session-invalid', 'Guest session token rotated');
    }
    if (publicHost !== undefined && session.publicHost !== publicHost) {
      throw new GuestSessionError('guest-session-invalid', 'Guest session host mismatch');
    }
    const now = this.now();
    if (this.isExpired(session, now)) {
      session.state = 'expired';
      throw new GuestSessionError('guest-session-expired', 'Guest session expired');
    }
    session.lastSeenAt = iso(now);
    return this.clone(session);
  }

  rotate(token: string): IssuedGuestSession {
    const current = this.validate(token);
    const now = this.now();
    const currentRecord = this.sessions.get(current.tokenHash)!;
    currentRecord.state = 'rotated';
    currentRecord.rotatedAt = iso(now);
    const newToken = randomBytes(24).toString('hex');
    const newHash = sha256(newToken);
    const next: GuestSession = {
      schemaVersion: 1,
      guestSessionId: randomBytes(12).toString('hex'),
      authorityClass: 'guest-read-only',
      tokenHash: newHash,
      publicHost: current.publicHost,
      createdAt: iso(now),
      expiresAt: iso(now + this.ttlMs),
      lastSeenAt: iso(now),
      state: 'active',
      version: current.version + 1,
      rotatedFromTokenHash: current.tokenHash,
      rotatedAt: iso(now),
      ...(current.ipHash ? { ipHash: current.ipHash } : {}),
      ...(current.requestId ? { requestId: current.requestId } : {}),
    };
    this.sessions.set(newHash, next);
    return {
      session: this.clone(next),
      token: newToken,
      cookie: serializeGuestSessionCookie(newToken, {
        secure: this.secure,
        ttlMs: this.ttlMs,
      }),
    };
  }

  revoke(token: string): void {
    if (typeof token !== 'string' || token.length === 0) {
      throw new GuestSessionError('guest-session-invalid', 'Invalid guest session token');
    }
    const session = this.sessions.get(sha256(token));
    if (!session) {
      throw new GuestSessionError('guest-session-invalid', 'Invalid guest session token');
    }
    session.state = 'revoked';
    session.revokedAt = iso(this.now());
  }

  revokeAll(): void {
    const now = iso(this.now());
    for (const session of this.sessions.values()) {
      if (session.state === 'active') {
        session.state = 'revoked';
        session.revokedAt = now;
      }
    }
  }

  sweep(): number {
    const now = this.now();
    let swept = 0;
    const limit = FOUNDATION_LIMITS['guest.sweepLimitMax'] ?? 256;
    for (const session of this.sessions.values()) {
      if (swept >= limit) break;
      if (session.state === 'active' && this.isExpired(session, now)) {
        session.state = 'expired';
        swept += 1;
      }
    }
    return swept;
  }
}

export function createGuestReadOnlyAuthority(
  session: GuestSession,
  publicHost: string,
): GuestReadOnlyAuthority {
  if (!session || typeof session.guestSessionId !== 'string') {
    throw new GuestSessionError('guest-session-invalid', 'Invalid guest session');
  }
  return {
    schemaVersion: 1,
    kind: 'guest-read-only',
    authorityClass: 'guest-read-only',
    guestSessionId: session.guestSessionId,
    publicHost,
    scope: 'public-projection-read',
    expiresAt: session.expiresAt,
  };
}

export function createPublicViewerContext(input: {
  publicHost: string;
  requestId: string;
  guestSession?: GuestSession;
  authenticatedViewer?: AuthenticatedViewerRef;
}): PublicViewerContext {
  if (input.authenticatedViewer) {
    return {
      schemaVersion: 1,
      kind: 'public-viewer',
      authority: {
        ...input.authenticatedViewer,
        scopes: [...input.authenticatedViewer.scopes],
        roles: [...input.authenticatedViewer.roles],
      },
      publicHost: input.publicHost,
      requestId: input.requestId,
    };
  }
  if (input.guestSession) {
    return {
      schemaVersion: 1,
      kind: 'public-viewer',
      authority: createGuestReadOnlyAuthority(input.guestSession, input.publicHost),
      publicHost: input.publicHost,
      requestId: input.requestId,
    };
  }
  throw new GuestSessionError('guest-session-invalid', 'Missing guest session or viewer');
}

export function assertGuestReadOnly(viewer: unknown, action: string): void {
  const obj = viewer as
    | PublicViewerContext
    | GuestReadOnlyAuthority
    | AuthenticatedViewerRef
    | undefined;
  const authority =
    obj && 'authority' in obj ? obj.authority : obj;
  const kind = (authority as { kind?: string } | undefined)?.kind;
  if (kind === 'authenticated-viewer') return;
  if (kind === 'guest-read-only') {
    if (action === 'public-projection-read') return;
    throw new GuestAuthorityForbiddenError();
  }
  throw new GuestAuthorityForbiddenError('Unknown viewer authority');
}

export function isPrivilegedOperator(viewer: unknown): boolean {
  const obj = viewer as
    | PublicViewerContext
    | AuthenticatedViewerRef
    | undefined;
  const authority = obj && 'authority' in obj ? obj.authority : obj;
  if (!authority || authority.kind !== 'authenticated-viewer') return false;
  const roles = (authority as AuthenticatedViewerRef).roles ?? [];
  const scopes = (authority as AuthenticatedViewerRef).scopes ?? [];
  const hasRole = roles.some((r) => r === 'operator' || r === 'owner' || r === 'admin');
  return hasRole && scopes.includes('operator:admin');
}
