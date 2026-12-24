/**
 * Astral — OAuth/OIDC non-guest viewer claim seam (Unit G / D-AST-02).
 *
 * Fail-closed: no configured connector or failed validation refuses with
 * `auth-required`. Production OAuth/OIDC flows are foundation
 * `security-auth` (`GAP-14`); this seam accepts injected validated claims.
 */
import type { AuthenticatedViewerRef } from './guest';
import {
  FOUNDATION_LIMITS,
  PUBLIC_VIEWER_COOKIE_NAME,
} from './foundation-contracts';

export { PUBLIC_VIEWER_COOKIE_NAME } from './foundation-contracts';

export class AuthRequiredError extends Error {
  readonly reason = 'auth-required';
  constructor(message = 'Authentication required') {
    super(message);
    this.name = 'AuthRequiredError';
  }
}

export type AuthenticatedPublicViewerRef = AuthenticatedViewerRef;
export type OAuthOidcConnectorPort = OAuthOidcConnector;

/** Serialize the canonical public authenticated-viewer session cookie (D-43). */
export function serializePublicViewerSessionCookie(
  token: string,
  options: { secure?: boolean; ttlMs?: number; maxAgeSec?: number } = {},
): string {
  const maxAge =
    options.maxAgeSec ??
    Math.floor((options.ttlMs ?? FOUNDATION_LIMITS['viewer.sessionTtlMs']) / 1000);
  return (
    `${PUBLIC_VIEWER_COOKIE_NAME}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}` +
    (options.secure ? '; Secure' : '')
  );
}

export interface OAuthOidcConnector {
  name: string;
  validate(token: string): {
    principalRef: string;
    scopes: string[];
    roles: string[];
  } | null;
}

export function authenticateNonGuest(
  token: string,
  connector?: OAuthOidcConnector,
): AuthenticatedViewerRef {
  if (typeof token !== 'string' || token.length === 0 || !connector) {
    throw new AuthRequiredError();
  }
  let claims: ReturnType<OAuthOidcConnector['validate']>;
  try {
    claims = connector.validate(token);
  } catch {
    throw new AuthRequiredError();
  }
  if (
    !claims ||
    typeof claims.principalRef !== 'string' ||
    claims.principalRef.length === 0 ||
    !Array.isArray(claims.scopes) ||
    !Array.isArray(claims.roles)
  ) {
    throw new AuthRequiredError();
  }
  return {
    schemaVersion: 1,
    kind: 'authenticated-viewer',
    principalRef: claims.principalRef,
    publicHost: 'public',
    scopes: [...claims.scopes],
    roles: [...claims.roles],
  };
}
