/**
 * Astral — privileged operator-origin admin route/panel registry + auth gate
 * reference adapter (Unit F.4 / AR-08 / D-40 follow-up).
 *
 * Production registry/authority lives in Provident-Node `security-auth`;
 * this reference adapter enforces operator-surface registration, collision and
 * limits checks, and operator-origin cookie + CSRF + fresh re-auth + role/scope
 * + audit semantics for the standalone harness.
 */
import { randomBytes } from 'node:crypto';

export class OperatorPaneError extends Error {
  readonly reason: string;
  constructor(reason: string, message = reason) {
    super(message);
    this.name = 'OperatorPaneError';
    this.reason = reason;
  }
}

export class OperatorAuthError extends Error {
  readonly reason: string;
  constructor(reason: string, message = reason) {
    super(message);
    this.name = 'OperatorAuthError';
    this.reason = reason;
  }
}

export const OPERATOR_ADMIN_COOKIE_NAME = 'provident_operator_admin';

/** Serialize an operator admin cookie (SameSite=Strict; HttpOnly; Secure under TLS). */
export function serializeOperatorCookie(
  input: unknown,
  options?: unknown,
): string {
  let token = '';
  let tls = false;
  let maxAgeSec = 3600;
  let name = OPERATOR_ADMIN_COOKIE_NAME;
  if (typeof input === 'string') {
    token = input;
    if (typeof options === 'boolean') tls = options;
    else if (options && typeof options === 'object') {
      const o = options as Record<string, unknown>;
      if (typeof o.tls === 'boolean') tls = o.tls;
      if (typeof o.secure === 'boolean') tls = o.secure;
      if (typeof o.maxAgeSec === 'number') maxAgeSec = o.maxAgeSec;
      if (typeof o.name === 'string') name = o.name;
    }
  } else if (input && typeof input === 'object') {
    const i = input as Record<string, unknown>;
    if (typeof i.value === 'string') token = i.value;
    else if (typeof i.token === 'string') token = i.token;
    if (typeof i.name === 'string') name = i.name;
    if (typeof i.tls === 'boolean') tls = i.tls;
    if (typeof i.secure === 'boolean') tls = i.secure;
    if (typeof i.maxAgeSec === 'number') maxAgeSec = i.maxAgeSec;
  }
  return (
    `${name}=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${Math.max(0, Math.floor(maxAgeSec))}` +
    (tls ? '; Secure' : '')
  );
}

export const serializeOperatorAdminCookie = serializeOperatorCookie;
export const buildOperatorCookie = serializeOperatorCookie;

export interface AdminRouteRegistration {
  schemaVersion: 1;
  routeId: string;
  moduleName: string;
  path: string;
  methods: string[];
  surface: 'operator';
  reauthRequired: boolean;
  version: number;
  panelId?: string;
  label?: string;
  requiredRoles?: string[];
  requiredScopes?: string[];
  auditCategory?: string;
  description?: string;
  enabled?: boolean;
}

export interface AdminPanelRegistration {
  schemaVersion: 1;
  panelId: string;
  routeId: string;
  moduleName: string;
  title: string;
  surface: 'operator';
  reauthRequired: boolean;
  version: number;
  order?: number;
  description?: string;
  requiredRoles?: string[];
  requiredScopes?: string[];
  entryRef?: string;
  refreshMs?: number;
}

export interface OperatorPaneRegistryOptions {
  maxRoutes?: number;
  maxPanels?: number;
  maxRoutesPerModule?: number;
  maxPanelsPerModule?: number;
  maxPathBytes?: number;
  maxMethods?: number;
  panelRenderer?: (
    panel: AdminPanelRegistration,
    context?: unknown,
  ) => unknown;
}

const ALLOWED_METHODS = new Set(['GET', 'POST', 'PUT', 'PATCH', 'DELETE']);

function isNonEmptyString(v: unknown): v is string {
  return typeof v === 'string' && v.length > 0;
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

export class OperatorPaneRegistry {
  private readonly routes = new Map<string, AdminRouteRegistration>();
  private readonly panels = new Map<string, AdminPanelRegistration>();
  private readonly opts: Required<
    Pick<
      OperatorPaneRegistryOptions,
      | 'maxRoutes'
      | 'maxPanels'
      | 'maxRoutesPerModule'
      | 'maxPanelsPerModule'
      | 'maxPathBytes'
      | 'maxMethods'
    >
  > &
    Pick<OperatorPaneRegistryOptions, 'panelRenderer'>;

  constructor(options: OperatorPaneRegistryOptions = {}) {
    this.opts = {
      maxRoutes: options.maxRoutes ?? 64,
      maxPanels: options.maxPanels ?? 64,
      maxRoutesPerModule: options.maxRoutesPerModule ?? 16,
      maxPanelsPerModule: options.maxPanelsPerModule ?? 8,
      maxPathBytes: options.maxPathBytes ?? 256,
      maxMethods: options.maxMethods ?? 8,
      panelRenderer: options.panelRenderer,
    };
  }

  registerRoute(route: AdminRouteRegistration): void {
    if (!isPlainObject(route)) {
      throw new OperatorPaneError('admin-route-invalid', 'Malformed route');
    }
    const r = route as unknown as Record<string, unknown>;
    if (
      r.schemaVersion !== 1 ||
      !isNonEmptyString(r.routeId) ||
      !isNonEmptyString(r.moduleName) ||
      r.surface !== 'operator' ||
      !isNonEmptyString(r.path) ||
      typeof r.path !== 'string' ||
      !r.path.startsWith('/_operator/') ||
      r.path.includes('..') ||
      r.path.includes('?') ||
      r.path.includes('#') ||
      Buffer.byteLength(r.path, 'utf8') > this.opts.maxPathBytes ||
      !Array.isArray(r.methods) ||
      r.methods.length === 0 ||
      r.methods.length > this.opts.maxMethods ||
      !r.methods.every((m) => typeof m === 'string' && ALLOWED_METHODS.has(m)) ||
      typeof r.version !== 'number' ||
      !Number.isInteger(r.version) ||
      r.version < 1 ||
      (r.reauthRequired !== undefined && typeof r.reauthRequired !== 'boolean')
    ) {
      throw new OperatorPaneError('admin-route-invalid', 'Invalid admin route');
    }
    if (r.panelId !== undefined) {
      if (typeof r.panelId !== 'string' || !this.panels.has(r.panelId)) {
        throw new OperatorPaneError('admin-panel-unknown', 'Unknown route panel');
      }
    }
    if (this.routes.has(r.routeId as string)) {
      throw new OperatorPaneError('admin-route-collision', 'Duplicate route id');
    }
    const methods = r.methods as string[];
    for (const existing of this.routes.values()) {
      if (existing.path === r.path) {
        const overlap = existing.methods.some((m) => methods.includes(m));
        if (overlap) {
          throw new OperatorPaneError('admin-route-collision', 'Route collision');
        }
      }
    }
    if (this.routes.size >= this.opts.maxRoutes) {
      throw new OperatorPaneError('admin-route-invalid', 'Route limit reached');
    }
    const moduleCount = [...this.routes.values()].filter(
      (x) => x.moduleName === r.moduleName,
    ).length;
    if (moduleCount >= this.opts.maxRoutesPerModule) {
      throw new OperatorPaneError('admin-route-invalid', 'Per-module route limit reached');
    }
    this.routes.set(r.routeId as string, {
      ...(r as unknown as AdminRouteRegistration),
      methods: [...methods],
      reauthRequired: r.reauthRequired !== false,
    });
  }

  registerPanel(panel: AdminPanelRegistration): void {
    if (!isPlainObject(panel)) {
      throw new OperatorPaneError('admin-panel-invalid', 'Malformed panel');
    }
    const p = panel as unknown as Record<string, unknown>;
    if (
      p.schemaVersion !== 1 ||
      !isNonEmptyString(p.panelId) ||
      !isNonEmptyString(p.routeId) ||
      !isNonEmptyString(p.moduleName) ||
      !isNonEmptyString(p.title) ||
      p.surface !== 'operator' ||
      typeof p.version !== 'number' ||
      !Number.isInteger(p.version) ||
      p.version < 1 ||
      (p.reauthRequired !== undefined && typeof p.reauthRequired !== 'boolean') ||
      (p.refreshMs !== undefined &&
        (typeof p.refreshMs !== 'number' ||
          !Number.isFinite(p.refreshMs) ||
          p.refreshMs < 0))
    ) {
      throw new OperatorPaneError('admin-panel-invalid', 'Invalid admin panel');
    }
    if (!this.routes.has(p.routeId as string)) {
      throw new OperatorPaneError('admin-route-unknown', 'Unknown panel route');
    }
    if (this.panels.has(p.panelId as string)) {
      throw new OperatorPaneError('admin-panel-invalid', 'Duplicate panel id');
    }
    if (this.panels.size >= this.opts.maxPanels) {
      throw new OperatorPaneError('admin-panel-invalid', 'Panel limit reached');
    }
    const moduleCount = [...this.panels.values()].filter(
      (x) => x.moduleName === p.moduleName,
    ).length;
    if (moduleCount >= this.opts.maxPanelsPerModule) {
      throw new OperatorPaneError('admin-panel-invalid', 'Per-module panel limit reached');
    }
    this.panels.set(p.panelId as string, {
      ...(p as unknown as AdminPanelRegistration),
      reauthRequired: p.reauthRequired !== false,
    });
  }

  listRoutes(): AdminRouteRegistration[] {
    return [...this.routes.values()].map((r) => ({ ...r, methods: [...r.methods] }));
  }

  listPanels(): AdminPanelRegistration[] {
    return [...this.panels.values()].map((p) => ({ ...p }));
  }

  resolveRoute(path: string, method: string): {
    route: AdminRouteRegistration;
    panel?: AdminPanelRegistration;
  } {
    for (const route of this.routes.values()) {
      if (route.path === path && route.methods.includes(method)) {
        const panel =
          (route.panelId ? this.panels.get(route.panelId) : undefined) ??
          [...this.panels.values()].find((p) => p.routeId === route.routeId);
        return {
          route: { ...route, methods: [...route.methods] },
          ...(panel ? { panel: { ...panel } } : {}),
        };
      }
    }
    throw new OperatorPaneError('admin-route-unknown', 'Unknown admin route');
  }

  renderPanel(panelId: string, context?: unknown): unknown {
    const panel = this.panels.get(panelId);
    if (!panel) {
      throw new OperatorPaneError('admin-panel-unknown', 'Unknown admin panel');
    }
    if (this.opts.panelRenderer) {
      try {
        return this.opts.panelRenderer({ ...panel }, context);
      } catch {
        throw new OperatorPaneError('panel-unreachable', 'Panel renderer unavailable');
      }
    }
    return {
      panel: { ...panel },
      content: {
        panelId: panel.panelId,
        title: panel.title,
        description: panel.description ?? '',
      },
    };
  }
}

export interface OperatorSession {
  token: string;
  csrfToken: string;
  roles: string[];
  scopes: string[];
  reauthenticatedAt: number;
  expiresAt: number;
}

export interface OperatorAuthGateOptions {
  operatorHost: string;
  operatorOrigin: string;
  publicHost?: string;
  appHost?: string;
  tls?: boolean;
  adminCookieName?: string;
  reauthFreshnessMs?: number;
  audit?: (record: unknown) => void;
  auditSink?: (record: unknown) => void;
  onAudit?: (record: unknown) => void;
  recordAudit?: (record: unknown) => void;
  now?: () => number;
  session?: OperatorSession | Record<string, unknown>;
  operatorSession?: OperatorSession | Record<string, unknown>;
}

export interface OperatorIssueOptions {
  roles?: string[];
  scopes?: string[];
  token?: string;
  csrfToken?: string;
  reauthenticatedAt?: number;
  expiresAt?: number;
}

export interface OperatorAuthorizeRequest {
  host?: string;
  origin?: string;
  cookieHeader?: string;
  cookie?: string;
  adminCookie?: string;
  cookies?: Record<string, string>;
  headers?: Record<string, string | string[] | undefined>;
  csrfToken?: string;
  csrf?: string;
  surface?: string;
  reauthRequired?: boolean;
  requiredRoles?: string[];
  requiredScopes?: string[];
  now?: number;
  operation?: string;
  session?: OperatorSession | Record<string, unknown>;
  requestHost?: string;
  requestOrigin?: string;
}

function headerValue(
  headers: Record<string, string | string[] | undefined> | undefined,
  name: string,
): string | undefined {
  if (!headers) return undefined;
  const lower = name.toLowerCase();
  for (const [k, v] of Object.entries(headers)) {
    if (k.toLowerCase() === lower) {
      return Array.isArray(v) ? v[0] : v;
    }
  }
  return undefined;
}

export class OperatorAuthGate {
  private readonly operatorHost: string;
  private readonly operatorOrigin: string;
  private readonly reauthFreshnessMs: number;
  private readonly audit?: (record: unknown) => void;
  private readonly now: () => number;
  private readonly defaultSession?: OperatorSession | Record<string, unknown>;
  private readonly sessions = new Map<string, OperatorSession>();

  constructor(options: OperatorAuthGateOptions) {
    this.operatorHost = options.operatorHost;
    this.operatorOrigin = options.operatorOrigin;
    this.reauthFreshnessMs = options.reauthFreshnessMs ?? 5 * 60_000;
    this.audit =
      options.audit ?? options.auditSink ?? options.onAudit ?? options.recordAudit;
    this.now = options.now ?? (() => Date.now());
    this.defaultSession = options.session ?? options.operatorSession;
  }

  issueSession(options: OperatorIssueOptions = {}): OperatorSession {
    const now = this.now();
    const session: OperatorSession = {
      token: options.token ?? randomBytes(24).toString('hex'),
      csrfToken: options.csrfToken ?? randomBytes(24).toString('hex'),
      roles: options.roles ? [...options.roles] : [],
      scopes: options.scopes ? [...options.scopes] : [],
      reauthenticatedAt: options.reauthenticatedAt ?? now,
      expiresAt: options.expiresAt ?? now + 3600_000,
    };
    this.sessions.set(session.token, session);
    return { ...session, roles: [...session.roles], scopes: [...session.scopes] };
  }

  serializeCookie(session: OperatorSession, options: { secure?: boolean } = {}): string {
    const maxAge = Math.max(0, Math.floor((session.expiresAt - this.now()) / 1000));
    return (
      `provident_operator_admin=${session.token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}` +
      (options.secure ? '; Secure' : '')
    );
  }

  private record(allowed: boolean, reason?: string, operation?: string, surface?: string): void {
    if (!this.audit) return;
    this.audit({
      event: 'operator-auth',
      allowed,
      ...(reason ? { reason } : {}),
      ...(operation ? { operation } : {}),
      ...(surface ? { surface } : {}),
    });
  }

  authorize(req: OperatorAuthorizeRequest): OperatorSession {
    const now = req.now ?? this.now();
    const surface = req.surface ?? 'operator';
    const refuse = (reason: string): never => {
      this.record(false, reason, req.operation, surface);
      throw new OperatorAuthError(reason);
    };
    if (surface !== 'operator') {
      return refuse('admin-origin-required');
    }
    const headers = req.headers;
    const host = req.host ?? req.requestHost ?? headerValue(headers, 'host');
    const origin = req.origin ?? req.requestOrigin ?? headerValue(headers, 'origin');
    if (host !== this.operatorHost || origin !== this.operatorOrigin) {
      return refuse('admin-origin-required');
    }
    const cookieHeader =
      req.cookieHeader ??
      req.adminCookie ??
      req.cookie ??
      headerValue(headers, 'cookie') ??
      (req.cookies?.provident_operator_admin
        ? `provident_operator_admin=${req.cookies.provident_operator_admin}`
        : '');
    const match = /(?:^|;\s*)provident_operator_admin=([^;]+)/.exec(cookieHeader);
    if (!match || match[1].length === 0) {
      return refuse('admin-auth-required');
    }
    const cookieToken = match[1];
    const issued = this.sessions.get(cookieToken);
    const rawSession = (req.session ?? issued ?? this.defaultSession) as
      | Record<string, unknown>
      | undefined;
    if (!rawSession) {
      return refuse('admin-auth-required');
    }
    const sessionRoles = Array.isArray(rawSession.roles)
      ? (rawSession.roles as string[])
      : typeof rawSession.role === 'string'
        ? [rawSession.role as string]
        : [];
    const sessionScopes = Array.isArray(rawSession.scopes)
      ? (rawSession.scopes as string[])
      : typeof rawSession.scope === 'string'
        ? [rawSession.scope as string]
        : [];
    if (
      rawSession.kind === 'guest' ||
      rawSession.authorityClass === 'guest-read-only' ||
      sessionRoles.includes('guest') ||
      rawSession.kind === 'viewer' ||
      sessionRoles.includes('viewer')
    ) {
      return refuse('admin-required');
    }
    if (issued) {
      if (issued.expiresAt < now) {
        return refuse('admin-auth-required');
      }
    } else if (
      typeof rawSession.expiresAt === 'number' &&
      (rawSession.expiresAt as number) < now
    ) {
      return refuse('admin-auth-required');
    }
    const expectedCsrf =
      typeof rawSession.csrfToken === 'string'
        ? (rawSession.csrfToken as string)
        : typeof issued?.csrfToken === 'string'
          ? issued.csrfToken
          : undefined;
    const csrf =
      req.csrfToken ??
      req.csrf ??
      headerValue(headers, 'x-csrf-token') ??
      headerValue(headers, 'x-provident-csrf');
    if (
      typeof csrf !== 'string' ||
      csrf.length === 0 ||
      (expectedCsrf !== undefined && csrf !== expectedCsrf)
    ) {
      return refuse('csrf-refused');
    }
    if (req.reauthRequired !== false) {
      const reauthAt =
        typeof rawSession.reauthenticatedAt === 'number'
          ? rawSession.reauthenticatedAt
          : typeof rawSession.lastReauthAt === 'number'
            ? rawSession.lastReauthAt
            : typeof rawSession.reauthAt === 'number'
              ? rawSession.reauthAt
              : typeof rawSession.authenticatedAt === 'number'
                ? rawSession.authenticatedAt
                : undefined;
      if (reauthAt === undefined || now - reauthAt > this.reauthFreshnessMs) {
        return refuse('re-auth-required');
      }
    }
    if (req.requiredRoles && req.requiredRoles.length > 0) {
      if (!req.requiredRoles.every((role) => sessionRoles.includes(role))) {
        return refuse('admin-required');
      }
    } else if (
      !sessionRoles.some((r) => ['operator', 'admin'].includes(r))
    ) {
      return refuse('admin-required');
    }
    if (req.requiredScopes && req.requiredScopes.length > 0) {
      if (!req.requiredScopes.every((scope) => sessionScopes.includes(scope))) {
        return refuse('admin-required');
      }
    } else if (
      !sessionScopes.some((x) =>
        ['astral:admin', 'astral:operator', 'operator:security-config', 'admin'].includes(x),
      )
    ) {
      return refuse('admin-required');
    }
    this.record(true, undefined, req.operation, surface);
    const token =
      typeof rawSession.token === 'string' ? (rawSession.token as string) : cookieToken;
    const csrfToken =
      typeof rawSession.csrfToken === 'string'
        ? (rawSession.csrfToken as string)
        : (csrf as string);
    const reauthenticatedAt =
      typeof rawSession.reauthenticatedAt === 'number'
        ? (rawSession.reauthenticatedAt as number)
        : now;
    const expiresAt =
      typeof rawSession.expiresAt === 'number'
        ? (rawSession.expiresAt as number)
        : now + 3600_000;
    return {
      token,
      csrfToken,
      roles: [...sessionRoles],
      scopes: [...sessionScopes],
      reauthenticatedAt,
      expiresAt,
    };
  }
}

/** Register the Astral privileged operator panels (GUI-only security config). */
export function registerAstralOperatorPanels(
  registry: OperatorPaneRegistry,
): OperatorPaneRegistry {
  const routes: Array<Omit<AdminRouteRegistration, 'schemaVersion' | 'surface' | 'version' | 'reauthRequired'>> = [
    { routeId: 'astral.custom-domain', moduleName: 'astral', path: '/_operator/astral/domain', methods: ['GET', 'POST'], label: 'Custom domain' },
    { routeId: 'astral.tls', moduleName: 'astral', path: '/_operator/astral/tls', methods: ['GET', 'POST'], label: 'TLS / ACME / SNI' },
    { routeId: 'astral.bridge', moduleName: 'astral', path: '/_operator/astral/bridge-config', methods: ['GET', 'POST'], label: 'Firmament bridge configuration' },
    { routeId: 'astral.encrypted-session', moduleName: 'astral', path: '/_operator/astral/encrypted-session', methods: ['GET', 'POST'], label: 'End-to-end encrypted session configuration' },
    { routeId: 'astral.offline-cache', moduleName: 'astral', path: '/_operator/astral/offline-cache', methods: ['GET'], label: 'Offline fallback cache (deferred, unsupported in phase 1)' },
  ];
  const panels: Array<{ panelId: string; routeId: string; title: string; description: string }> = [
    { panelId: 'astral.custom-domain', routeId: 'astral.custom-domain', title: 'Custom domain', description: 'Custom domain / DNS configuration (operator-only)' },
    { panelId: 'astral.tls', routeId: 'astral.tls', title: 'TLS / ACME / SNI', description: 'TLS certificate management (Let\'s Encrypt ACME, self-signed, SNI)' },
    { panelId: 'astral.bridge', routeId: 'astral.bridge', title: 'Firmament bridge', description: 'Bridge credentials, mTLS certificate lifecycle and static address' },
    { panelId: 'astral.encrypted-session', routeId: 'astral.encrypted-session', title: 'End-to-end encrypted session', description: 'Encrypted-session configuration seam (key lifecycle open/deferred)' },
    { panelId: 'astral.offline-cache', routeId: 'astral.offline-cache', title: 'Offline fallback cache', description: 'Deferred in phase 1; unsupported — no cache enablement/keys' },
  ];
  for (const r of routes) {
    if (!registry.listRoutes().some((x) => x.routeId === r.routeId)) {
      registry.registerRoute({
        ...r,
        schemaVersion: 1,
        surface: 'operator',
        reauthRequired: true,
        version: 1,
      });
    }
  }
  for (const p of panels) {
    if (!registry.listPanels().some((x) => x.panelId === p.panelId)) {
      registry.registerPanel({
        ...p,
        schemaVersion: 1,
        moduleName: 'astral',
        surface: 'operator',
        reauthRequired: true,
        version: 1,
        entryRef: p.panelId,
      });
    }
  }
  return registry;
}

export const registerAstralPanes = registerAstralOperatorPanels;
export const registerAstralPanels = registerAstralOperatorPanels;
export const registerAstral = registerAstralOperatorPanels;
