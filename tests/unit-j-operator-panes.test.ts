import { describe, it, expect } from 'vitest';
import * as operatorPanes from '../src/reference/operator-panes';
import {
  OperatorPaneRegistry,
  OperatorAuthGate,
  OperatorAuthError,
  OperatorSession,
} from '../src/reference/operator-panes';

/**
 * Unit J — Operator panes wiring + operator-origin gating.
 *
 * Contract refs: astral-revision-unit-contracts.md Unit J + Unit F.4
 * (`src/reference/operator-panes.ts`); astral.md §4.1.1/§4.5/§6.7;
 * astral-mvp-design §5.9/§7.8; review AR-02/AR-11; D-AST-10 / D4-CARVEOUT-SCOPE.
 *
 * Covers:
 *  - Astral privileged panels are registered in the operator registry:
 *    custom domain, TLS/ACME/SNI, Firmament bridge, E2E encrypted-session
 *    seam, deferred offline-cache (unsupported/disabled phase 1);
 *  - operator routes `/_operator/astral/{domain,tls,bridge-config}` exist and
 *    use the operator surface only (never app/public/MCP);
 *  - OperatorAuthGate accepts an operator-origin operator session with admin
 *    cookie/CSRF/fresh re-auth; refuses app-origin, public-origin, MCP origin,
 *    guest, authenticated non-operator, missing cookie, CSRF mismatch,
 *    stale re-auth, missing role/scope;
 *  - operator admin cookie is `provident_operator_admin` with
 *    `SameSite=Strict; HttpOnly; Secure under TLS; Path=/; no Domain`;
 *  - audit records exist and redact cookie/CSRF secrets;
 *  - invalid app-origin/public/MCP route or panel registrations are refused.
 *
 * NOTE: Unit F contract pins refusal reasons and shapes but not every method
 * name; the helpers below accept the canonical names (registerRoute/
 * registerPanel/listRegistrations/authorize/assertAuthorized/check) and
 * tolerate Outcome-style vs throw-style refusals.
 */

const mod: any = operatorPanes;
const OPERATOR_HOST = 'operator.example.com';
const APP_HOST = 'app.example.com';
const PUBLIC_HOST = 'public.example.com';
const ADMIN_COOKIE_VALUE = 'op-cookie-secret';
const CSRF_VALUE = 'csrf-secret';

const NOW = Date.UTC(2026, 11, 23, 12, 0, 0);

function makeSession(overrides: Record<string, unknown> = {}): any {
  return {
    schemaVersion: 1,
    kind: 'operator',
    subject: 'operator-1',
    principalRef: 'operator-1',
    role: 'operator',
    roles: ['operator'],
    scope: 'astral:admin',
    scopes: ['astral:admin', 'astral:operator'],
    authenticatedAt: NOW - 1000,
    lastReauthAt: NOW - 500,
    reauthenticatedAt: NOW - 500,
    reauthAt: NOW - 500,
    csrfToken: CSRF_VALUE,
    freshReauth: true,
    reauthValid: true,
    fresh: true,
    ...overrides,
  };
}

function staleSession(): any {
  return makeSession({
    authenticatedAt: NOW - 60 * 60 * 1000,
    lastReauthAt: NOW - 60 * 60 * 1000,
    reauthenticatedAt: NOW - 60 * 60 * 1000,
    reauthAt: NOW - 60 * 60 * 1000,
    freshReauth: false,
    reauthValid: false,
    fresh: false,
  });
}

function makeRequest(overrides: Record<string, unknown> = {}): any {
  const session = overrides.session ?? makeSession();
  const origin = overrides.origin ?? `https://${OPERATOR_HOST}`;
  const host = overrides.host ?? OPERATOR_HOST;
  return {
    surface: 'operator',
    method: 'GET',
    path: '/_operator/astral/panels',
    origin,
    host,
    requestOrigin: origin,
    requestHost: host,
    headers: {
      host,
      origin,
      cookie: `provident_operator_admin=${ADMIN_COOKIE_VALUE}`,
      'x-csrf-token': CSRF_VALUE,
      ...(overrides.headers ?? {}),
    },
    cookie: `provident_operator_admin=${ADMIN_COOKIE_VALUE}`,
    cookies: { provident_operator_admin: ADMIN_COOKIE_VALUE },
    adminCookie: `provident_operator_admin=${ADMIN_COOKIE_VALUE}`,
    csrfToken: CSRF_VALUE,
    csrf: CSRF_VALUE,
    session,
    ...overrides,
  };
}

function withOrigin(origin: string, host: string, extra: Record<string, unknown> = {}): any {
  return makeRequest({
    origin,
    host,
    requestOrigin: origin,
    requestHost: host,
    headers: {
      host,
      origin,
      cookie: `provident_operator_admin=${ADMIN_COOKIE_VALUE}`,
      'x-csrf-token': CSRF_VALUE,
    },
    ...extra,
  });
}

function pickMethod(obj: any, names: string[]): (...args: any[]) => any {
  for (const name of names) {
    if (typeof obj[name] === 'function') return obj[name].bind(obj);
  }
  throw new Error(`Operator reference object has none of the methods: ${names.join(', ')}`);
}

function gateFn(gate: any): (...args: any[]) => any {
  return pickMethod(gate, [
    'authorize',
    'assertAuthorized',
    'assertOperator',
    'check',
    'verify',
    'evaluate',
    'validate',
  ]);
}

function makeGate(options: Record<string, unknown> = {}): any {
  const session = (options.session as any) ?? makeSession();
  return new OperatorAuthGate({
    operatorHost: OPERATOR_HOST,
    operatorOrigin: `https://${OPERATOR_HOST}`,
    publicHost: PUBLIC_HOST,
    appHost: APP_HOST,
    tls: true,
    adminCookieName: 'provident_operator_admin',
    session,
    operatorSession: session,
    now: () => NOW,
    ...options,
  });
}

function gateCall(gate: any, req: any): { threw: unknown; value: any } {
  const fn = gateFn(gate);
  try {
    return { threw: null, value: fn(req) };
  } catch (e) {
    return { threw: e, value: null };
  }
}

function isRefusedValue(v: any): boolean {
  if (v === false) return true;
  return Boolean(
    v &&
      typeof v === 'object' &&
      (v.ok === false || v.allowed === false || v.authorized === false || v.status === 'refused'),
  );
}

function expectAllowed(gate: any, req: any): any {
  const r = gateCall(gate, req);
  if (r.threw) throw r.threw;
  if (isRefusedValue(r.value)) {
    throw new Error(`expected allowed, got refusal ${JSON.stringify(r.value)}`);
  }
  return r.value;
}

function expectRefusal(gate: any, req: any, reasons: string | string[]): any {
  const accepted = Array.isArray(reasons) ? reasons : [reasons];
  const r = gateCall(gate, req);
  if (r.threw) {
    expect(r.threw).toBeInstanceOf(OperatorAuthError);
    const reason = (r.threw as any).reason ?? (r.threw as any).code;
    expect(accepted).toContain(reason);
    return r.threw;
  }
  const v: any = r.value;
  if (v === false) {
    throw new Error(
      `expected OperatorAuthError with reason ${accepted.join('/')} but gate returned false without a reason`,
    );
  }
  if (v && typeof v === 'object' && isRefusedValue(v)) {
    const reason = v.reason ?? v.refusal ?? v.code;
    expect(accepted).toContain(reason);
    return v;
  }
  throw new Error(
    `expected refusal ${accepted.join('/')} but gate allowed: ${JSON.stringify(v)}`,
  );
}

async function maybe<T>(v: T | Promise<T>): Promise<T> {
  return await v;
}

function makeRegistry(): any {
  let reg: any;
  try {
    reg = new OperatorPaneRegistry({} as any);
  } catch {
    reg = new OperatorPaneRegistry();
  }
  return reg;
}

async function ensureAstralRegistered(reg: any): Promise<void> {
  const helperNames = [
    'registerAstralPanes',
    'registerAstralOperatorPanes',
    'registerAstralPanels',
    'registerAstralRoutes',
    'registerAstral',
  ];
  for (const name of helperNames) {
    if (typeof mod[name] === 'function') {
      try {
        await maybe(mod[name](reg));
      } catch {
        // Already registered by the constructor; fine.
      }
      return;
    }
  }
  if (typeof reg.registerAstralPanes === 'function') {
    try {
      await maybe(reg.registerAstralPanes());
    } catch {
      // Already registered; fine.
    }
    return;
  }
  const constant = mod.ASTRAL_OPERATOR_PANELS ?? mod.ASTRAL_PANELS ?? mod.ASTRAL_PANE_REGISTRATIONS;
  if (Array.isArray(constant)) {
    for (const item of constant) {
      try {
        if (item && typeof item === 'object' && 'panelId' in item && typeof reg.registerPanel === 'function') {
          await maybe(reg.registerPanel(item));
        } else if (item && typeof item === 'object' && 'routeId' in item && typeof reg.registerRoute === 'function') {
          await maybe(reg.registerRoute(item));
        }
      } catch {
        // Ignore duplicate registration.
      }
    }
  }
}

async function readCollections(reg: any): Promise<{ panels: any[]; routes: any[] }> {
  let panels: any[] | null = null;
  let routes: any[] | null = null;

  if (typeof reg.listRegistrations === 'function') {
    const res = await maybe(reg.listRegistrations());
    if (Array.isArray(res)) {
      panels = res;
    } else if (res && typeof res === 'object') {
      if (Array.isArray((res as any).panels)) panels = (res as any).panels;
      if (Array.isArray((res as any).routes)) routes = (res as any).routes;
    }
  }

  if (!panels) {
    for (const name of ['listPanels', 'getPanels']) {
      if (typeof reg[name] === 'function') {
        const res = await maybe(reg[name]());
        if (Array.isArray(res)) {
          panels = res;
          break;
        }
        if (res && Array.isArray((res as any).panels)) {
          panels = (res as any).panels;
          break;
        }
      }
    }
    if (!panels && Array.isArray(reg.panels)) panels = reg.panels;
  }

  if (!routes) {
    for (const name of ['listRoutes', 'getRoutes']) {
      if (typeof reg[name] === 'function') {
        const res = await maybe(reg[name]());
        if (Array.isArray(res)) {
          routes = res;
          break;
        }
        if (res && Array.isArray((res as any).routes)) {
          routes = (res as any).routes;
          break;
        }
      }
    }
    if (!routes && Array.isArray(reg.routes)) routes = reg.routes;
  }

  return { panels: panels ?? [], routes: routes ?? [] };
}

function expectRegistrationRefused(
  r: { threw: unknown; value: any },
  reasons: string[],
): void {
  if (r.threw) {
    const err: any = r.threw;
    expect(reasons).toContain(err.reason ?? err.code);
    return;
  }
  const v = r.value;
  if (v && typeof v === 'object' && (v.ok === false || v.status === 'refused')) {
    expect(reasons).toContain((v as any).reason ?? (v as any).refusal);
    return;
  }
  throw new Error(`expected registration refusal (${reasons.join('/')}), got ${JSON.stringify(v)}`);
}

async function callRegistration(
  reg: any,
  method: string,
  input: unknown,
): Promise<{ threw: unknown; value: any }> {
  const fn = reg[method];
  if (typeof fn !== 'function') {
    throw new Error(`OperatorPaneRegistry lacks ${method}`);
  }
  try {
    return { threw: null, value: await maybe(fn.call(reg, input)) };
  } catch (e) {
    return { threw: e, value: null };
  }
}

function cookieStringFor(tls: boolean): string | undefined {
  const gate = makeGate({ tls });
  const candidates: Array<[any, any[]]> = [];

  for (const name of [
    'serializeOperatorCookie',
    'serializeOperatorAdminCookie',
    'buildOperatorCookie',
    'buildOperatorCookieHeader',
    'operatorAdminCookieHeader',
    'operatorAdminCookie',
    'formatOperatorCookie',
  ]) {
    if (typeof mod[name] === 'function') {
      candidates.push([
        mod[name],
        [
          { name: 'provident_operator_admin', value: 'op-token', tls, maxAgeSec: 3600 },
          { token: 'op-token', value: 'op-token', tls, maxAgeSec: 3600 },
          ['op-token', { tls, maxAgeSec: 3600 }],
          ['op-token', tls],
        ],
      ]);
    }
  }
  for (const name of ['serializeCookie', 'cookieHeader', 'operatorCookie', 'buildAdminCookie', 'adminCookie']) {
    if (typeof gate[name] === 'function') {
      candidates.push([
        gate[name],
        [
          ['op-token', { tls, maxAgeSec: 3600 }],
          ['op-token', tls],
          [{ token: 'op-token', value: 'op-token', tls, maxAgeSec: 3600 }],
        ],
      ]);
    }
  }

  for (const [fn, argSets] of candidates) {
    for (const args of argSets) {
      try {
        const res = fn.apply(mod, Array.isArray(args) ? args : [args]);
        if (typeof res === 'string' && res.includes('provident_operator_admin')) return res;
        if (res && typeof res.header === 'string' && res.header.includes('provident_operator_admin')) {
          return res.header;
        }
        if (res && typeof res.cookie === 'string' && res.cookie.includes('provident_operator_admin')) {
          return res.cookie;
        }
      } catch {
        // Try the next invocation shape.
      }
    }
  }
  return undefined;
}

describe('Unit J — Astral operator pane registry wiring', () => {
  it('registers the privileged Astral panels for security configuration', async () => {
    const reg = makeRegistry();
    await ensureAstralRegistered(reg);
    const { panels } = await readCollections(reg);
    expect(panels.length).toBeGreaterThanOrEqual(5);
    const json = JSON.stringify(panels).toLowerCase();
    expect(json).toContain('domain');
    expect(json).toContain('tls');
    expect(json).toContain('bridge');
    expect(json).toContain('encrypted');
    expect(json).toContain('offline');
  });

  it('marks Astral panels operator-only with fresh re-auth required', async () => {
    const reg = makeRegistry();
    await ensureAstralRegistered(reg);
    const { panels } = await readCollections(reg);
    expect(panels.length).toBeGreaterThan(0);
    for (const panel of panels) {
      if (panel.surface !== undefined) expect(panel.surface).toBe('operator');
      if (panel.reauthRequired !== undefined) expect(panel.reauthRequired).toBe(true);
    }
    expect(JSON.stringify(panels)).not.toMatch(/"surface"\s*:\s*"(app|public|mcp)"/i);
  });

  it('registers the operator-only Astral config routes and never an app/public/MCP route', async () => {
    const reg = makeRegistry();
    await ensureAstralRegistered(reg);
    const { routes } = await readCollections(reg);
    const json = JSON.stringify(routes).toLowerCase();
    expect(json).toContain('/_operator/astral/domain');
    expect(json).toContain('/_operator/astral/tls');
    expect(json).toContain('/_operator/astral/bridge-config');
    for (const route of routes) {
      if (route.surface !== undefined) expect(route.surface).toBe('operator');
      if (route.path !== undefined) {
        expect(route.path).not.toMatch(/^\/mcp(\/|$)/i);
        expect(route.path).not.toMatch(/^\/_astral\//i);
        expect(route.path).not.toMatch(/^\/_operator\/(?!astral\/)/i);
      }
    }
  });

  it('marks the offline-cache panel as deferred/disabled/unsupported in phase 1', async () => {
    const reg = makeRegistry();
    await ensureAstralRegistered(reg);
    const { panels } = await readCollections(reg);
    const offline = panels.find((p) => JSON.stringify(p).toLowerCase().includes('offline'));
    expect(offline).toBeDefined();
    expect(JSON.stringify(offline).toLowerCase()).toMatch(/defer|disabled|unsupported/);
  });

  it('refuses app-origin/public/MCP route and panel registrations', async () => {
    const reg = makeRegistry();
    const badRoute = {
      schemaVersion: 1,
      routeId: 'bad-route',
      moduleName: 'astral',
      path: '/mcp',
      surface: 'app',
      methods: ['GET'],
      reauthRequired: true,
      version: 1,
    };
    expectRegistrationRefused(
      await callRegistration(reg, 'registerRoute', badRoute),
      [
        'admin-route-invalid',
        'admin-forbidden',
        'admin-origin-required',
        'admin-route-collision',
      ],
    );

    const badPanel = {
      schemaVersion: 1,
      panelId: 'bad-panel',
      moduleName: 'astral',
      path: '/mcp',
      title: 'Bad panel',
      surface: 'mcp',
      methods: ['GET'],
      reauthRequired: true,
      version: 1,
    };
    expectRegistrationRefused(
      await callRegistration(reg, 'registerPanel', badPanel),
      ['admin-panel-invalid', 'admin-forbidden', 'admin-origin-required', 'admin-route-invalid'],
    );
  });
});

describe('Unit J — OperatorAuthGate origin/session gating', () => {
  it('accepts an operator-origin operator session with cookie, CSRF, fresh re-auth and role/scope', () => {
    const gate = makeGate();
    expectAllowed(gate, makeRequest());
  });

  it('refuses app-origin attempts with admin-origin-required/admin-forbidden', () => {
    const gate = makeGate();
    expectRefusal(
      gate,
      withOrigin(`https://${APP_HOST}`, APP_HOST, { surface: 'app' }),
      ['admin-origin-required', 'admin-forbidden'],
    );
  });

  it('refuses public-origin attempts with admin-origin-required/admin-forbidden', () => {
    const gate = makeGate();
    expectRefusal(
      gate,
      withOrigin(`https://${PUBLIC_HOST}`, PUBLIC_HOST, { surface: 'public' }),
      ['admin-origin-required', 'admin-forbidden'],
    );
  });

  it('refuses MCP-origin attempts (admin panes are never MCP reachable)', () => {
    const gate = makeGate();
    expectRefusal(
      gate,
      withOrigin(`https://${APP_HOST}`, APP_HOST, {
        surface: 'mcp',
        mcp: true,
        requestOrigin: 'mcp',
        headers: {
          host: APP_HOST,
          origin: `https://${APP_HOST}`,
          cookie: `provident_operator_admin=${ADMIN_COOKIE_VALUE}`,
          'x-csrf-token': CSRF_VALUE,
        },
      }),
      ['admin-origin-required', 'admin-forbidden', 'admin-auth-required'],
    );
  });

  it('refuses a missing operator admin cookie with admin-auth-required/admin-required', () => {
    const gate = makeGate({ session: undefined, operatorSession: undefined });
    const req = makeRequest({
      cookie: undefined,
      adminCookie: undefined,
      cookies: {},
      headers: { host: OPERATOR_HOST, origin: `https://${OPERATOR_HOST}` },
    });
    expectRefusal(gate, req, ['admin-auth-required', 'admin-required', 'admin-forbidden']);
  });

  it('refuses a non-operator cookie (guest cookie) as unauthenticated', () => {
    const gate = makeGate({ session: undefined, operatorSession: undefined });
    const req = makeRequest({
      cookie: 'provident_guest_session=guest-token',
      adminCookie: 'provident_guest_session=guest-token',
      cookies: { provident_guest_session: 'guest-token' },
      headers: {
        host: OPERATOR_HOST,
        origin: `https://${OPERATOR_HOST}`,
        cookie: 'provident_guest_session=guest-token',
        'x-csrf-token': CSRF_VALUE,
      },
    });
    expectRefusal(gate, req, ['admin-auth-required', 'admin-required', 'admin-forbidden']);
  });

  it('refuses a CSRF mismatch with csrf-refused', () => {
    const gate = makeGate();
    const req = makeRequest({
      csrfToken: 'wrong-csrf',
      csrf: 'wrong-csrf',
      headers: {
        host: OPERATOR_HOST,
        origin: `https://${OPERATOR_HOST}`,
        cookie: `provident_operator_admin=${ADMIN_COOKIE_VALUE}`,
        'x-csrf-token': 'wrong-csrf',
      },
    });
    expectRefusal(gate, req, ['csrf-refused']);
  });

  it('refuses stale re-auth with re-auth-required', () => {
    const gate = makeGate({ session: staleSession(), operatorSession: staleSession() });
    expectRefusal(gate, makeRequest({ session: staleSession() }), ['re-auth-required']);
  });

  it('refuses a guest session (guest is never an operator)', () => {
    const gate = makeGate();
    const guest = makeSession({
      kind: 'guest',
      role: 'guest',
      roles: ['guest'],
      scope: 'public-projection-read',
      scopes: ['public-projection-read'],
      authorityClass: 'guest-read-only',
    });
    expectRefusal(
      gate,
      makeRequest({ session: guest }),
      ['admin-auth-required', 'admin-required', 'admin-forbidden'],
    );
  });

  it('refuses an authenticated non-operator viewer session', () => {
    const gate = makeGate();
    const viewer = makeSession({
      kind: 'viewer',
      role: 'viewer',
      roles: ['viewer'],
      scope: 'public:read',
      scopes: ['public:read'],
    });
    expectRefusal(
      gate,
      makeRequest({ session: viewer }),
      ['admin-required', 'admin-auth-required', 'admin-forbidden'],
    );
  });

  it('refuses an operator role without the required admin scope', () => {
    const gate = makeGate();
    const noScope = makeSession({
      roles: ['operator'],
      scopes: ['public:read'],
      scope: 'public:read',
    });
    expectRefusal(
      gate,
      makeRequest({ session: noScope }),
      ['admin-required', 'admin-auth-required', 'admin-forbidden'],
    );
  });
});

describe('Unit J — operator admin cookie attributes', () => {
  it('uses the canonical cookie name provident_operator_admin', () => {
    const hasName = Object.values(mod).some((v) => v === 'provident_operator_admin');
    const cookie = cookieStringFor(true);
    expect(hasName || Boolean(cookie?.includes('provident_operator_admin'))).toBe(true);
  });

  it('serializes SameSite=Strict; HttpOnly; Secure under TLS; Path=/; no Domain', () => {
    const cookie = cookieStringFor(true);
    expect(cookie).toBeDefined();
    expect(cookie!).toMatch(/provident_operator_admin=/);
    expect(cookie!).toMatch(/SameSite=Strict/i);
    expect(cookie!).toMatch(/HttpOnly/i);
    expect(cookie!).toMatch(/Secure/i);
    expect(cookie!).toMatch(/Path=\/(;|$)/i);
    expect(cookie!).not.toMatch(/Domain=/i);
  });

  it('does not mark the cookie Secure without TLS', () => {
    const cookie = cookieStringFor(false);
    expect(cookie).toBeDefined();
    expect(cookie!).not.toMatch(/;\s*Secure(;|$)/i);
  });
});

describe('Unit J — operator audit records', () => {
  it('records allowed and refused attempts without leaking cookie/CSRF secrets', () => {
    const captured: any[] = [];
    const sink = (record: any) => captured.push(record);
    const gate = makeGate({
      audit: sink,
      auditSink: sink,
      onAudit: sink,
      recordAudit: sink,
    });

    expectAllowed(gate, makeRequest());
    expectRefusal(gate, makeRequest({ csrfToken: 'wrong-csrf', csrf: 'wrong-csrf' }), [
      'csrf-refused',
    ]);

    let records: any[] = captured;
    if (records.length === 0) {
      for (const name of ['getAuditRecords', 'getAuditLog', 'listAudit', 'getAudit']) {
        if (typeof gate[name] === 'function') {
          const res = gate[name]();
          if (Array.isArray(res)) {
            records = res;
            break;
          }
        }
      }
    }
    if (records.length === 0) {
      for (const prop of ['auditLog', 'auditRecords', 'audit']) {
        if (Array.isArray(gate[prop])) {
          records = gate[prop];
          break;
        }
      }
    }

    expect(records.length).toBeGreaterThan(0);
    const serialized = JSON.stringify(records);
    expect(serialized).not.toContain(ADMIN_COOKIE_VALUE);
    expect(serialized).not.toContain(CSRF_VALUE);
    expect(serialized.toLowerCase()).toMatch(/csrf|origin|allowed|refus|operator/);
  });
});
