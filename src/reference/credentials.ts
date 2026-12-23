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
}
