/**
 * Astral — scoped push credential reference verifier (Unit E / AR-07).
 *
 * The foundation `security-auth` service-auth contract is a cross-project gap
 * (GAP-11). This reference seam accepts injected credentials carrying a
 * toolId, scopes (including `astral:push`), and optional expiry, and validates
 * transport-supplied tokens only. Raw tokens are never included in errors.
 */
import {
  InsufficientPushScopeError,
  UnauthorizedPushError,
} from '../domain/types';
import { SCOPED_SERVICE_SCOPES } from './foundation-contracts';

export { SCOPED_SERVICE_SCOPES } from './foundation-contracts';
export type { ScopedServiceScope } from './foundation-contracts';

/**
 * Canonical host-owned credential record shape (Provident-Node D-41; pinned
 * contract; production implementation pending). Astral reference fixtures use
 * this shape while raw tokens remain in-memory only for the standalone harness.
 */
export interface ScopedServiceCredential {
  schemaVersion: 1;
  credentialId: string;
  tokenHash: string;
  toolId: string;
  scopes: readonly string[];
  createdAt: string;
  version: number;
  expiresAt?: string;
  revokedAt?: string;
  rotatedFromCredentialId?: string;
  bridgeIdentityFingerprintRef?: string;
  label?: string;
  createdBy?: string;
  lastUsedAt?: string;
  requestId?: string;
}
export type PublicScopedServiceCredential = Omit<ScopedServiceCredential, 'tokenHash'>;
export interface ScopedServiceCredentialDecision {
  toolId: string;
  scopes: string[];
}

export interface ScopedCredential {
  token: string;
  toolId: string;
  scopes: string[];
  expiresAt?: number;
}

export type CredentialInput =
  | ScopedCredential
  | ScopedCredential[]
  | Record<string, Omit<ScopedCredential, 'token'>>
  | undefined;

export class ScopedCredentialVerifier {
  private readonly credentials = new Map<string, ScopedCredential>();

  constructor(input: CredentialInput = []) {
    if (!input) return;
    if (Array.isArray(input)) {
      for (const cred of input) this.add(cred);
      return;
    }
    if (typeof input === 'object' && 'token' in input && typeof input.token === 'string') {
      this.add(input as ScopedCredential);
      return;
    }
    for (const [token, cred] of Object.entries(input as Record<string, Omit<ScopedCredential, 'token'>>)) {
      this.add({ token, ...cred });
    }
  }

  private add(cred: ScopedCredential): void {
    if (!cred || typeof cred.token !== 'string' || cred.token.length === 0) return;
    this.credentials.set(cred.token, {
      token: cred.token,
      toolId: cred.toolId,
      scopes: Array.isArray(cred.scopes) ? [...cred.scopes] : [],
      expiresAt: cred.expiresAt,
    });
  }

  hasToken(token: unknown): boolean {
    return typeof token === 'string' && this.credentials.has(token);
  }

  /**
   * Verify a transport-supplied token. Refuses missing/unknown/expired tokens
   * with UnauthorizedPushError (`auth-required`) and missing scope with
   * InsufficientPushScopeError (`scope-insufficient`).
   */
  verify(
    token: string,
    now: number = Date.now(),
    requiredScope = 'astral:push',
  ): { toolId: string; scopes: string[] } {
    if (typeof token !== 'string' || token.length === 0) {
      throw new UnauthorizedPushError();
    }
    const cred = this.credentials.get(token);
    if (!cred) {
      throw new UnauthorizedPushError();
    }
    if (cred.expiresAt !== undefined && now > cred.expiresAt) {
      throw new UnauthorizedPushError();
    }
    if (!cred.scopes.includes(requiredScope)) {
      throw new InsufficientPushScopeError();
    }
    return { toolId: cred.toolId, scopes: [...cred.scopes] };
  }

  /**
   * Pinned D-41 transport verification seam: HTTP/MCP Bearer or bridge-mTLS
   * identity (the reference harness accepts an injected token for all
   * transports) returns the same `{toolId, scopes}` decision. A supplied
   * `sourceTool` must equal `credential.toolId`; mismatch refuses
   * `scope-insufficient` without leaking the token.
   */
  verifyTransport(input: {
    transport: 'http-bearer' | 'mcp-bearer' | 'bridge-mtls';
    token?: string;
    sourceTool?: string;
    bridgeIdentityFingerprint?: string;
    requiredScope?: string;
    now?: number;
  }): ScopedServiceCredentialDecision {
    const decision = this.verify(
      input.token as string,
      input.now ?? Date.now(),
      input.requiredScope ?? 'astral:push',
    );
    if (input.sourceTool !== undefined && input.sourceTool !== decision.toolId) {
      throw new InsufficientPushScopeError();
    }
    return { toolId: decision.toolId, scopes: [...decision.scopes] };
  }
}

export const SCOPED_SERVICE_SCOPE_REGISTRY = SCOPED_SERVICE_SCOPES;
