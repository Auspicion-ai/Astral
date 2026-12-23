/**
 * Astral — OAuth/OIDC non-guest viewer claim seam (Unit G / D-AST-02).
 *
 * Fail-closed: no configured connector or failed validation refuses with
 * `auth-required`. Production OAuth/OIDC flows are foundation
 * `security-auth` (`GAP-14`); this seam accepts injected validated claims.
 */
import type { AuthenticatedViewerRef } from './guest';

export class AuthRequiredError extends Error {
  readonly reason = 'auth-required';
  constructor(message = 'Authentication required') {
    super(message);
    this.name = 'AuthRequiredError';
  }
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
