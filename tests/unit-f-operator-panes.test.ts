import { describe, it, expect } from 'vitest';
import http from 'node:http';
import { AddressInfo } from 'node:net';
import {
  OperatorAuthError,
  OperatorAuthGate,
  OperatorPaneRegistry,
} from '../src/reference/operator-panes';
import {
  createAstralAppServer,
  createAstralPublicServer,
} from '../src/server/index';
import { PublicStore } from '../src/domain/public';
import { AUTH_TOKEN, makePush, makeStore } from './helpers';

/**
 * Unit F — F.4 operator-origin admin route/panel registry + auth gate
 * (§4.1/§4.4/§6.17; AR-04/AR-06/AR-08 operator part; D4 carve-out).
 *
 * Inferred test-facing API (documented so the implementer can match):
 *   - OperatorPaneRegistry methods: registerRoute, registerPanel, listRoutes,
 *     listPanels, resolveRoute(path, method), renderPanel(panelId, context?);
 *     constructor accepts optional { maxRoutes, maxPanels, maxRoutesPerModule,
 *     maxPanelsPerModule, maxPathBytes, maxMethods, panelRenderer }.
 *     Refusals throw typed errors with canonical `.reason`s.
 *   - OperatorAuthGate constructor: { operatorHost, operatorOrigin,
 *     reauthFreshnessMs?, audit?, now? }.
 *     issueSession({ roles?, scopes?, token?, csrfToken?, reauthenticatedAt?,
 *     expiresAt? }) -> OperatorSession with token/csrfToken/roles/scopes.
 *     authorize({ host?, origin?, cookieHeader?, csrfToken?, surface?,
 *     reauthRequired?, requiredRoles?, requiredScopes?, now? }) -> session or
 *     throws OperatorAuthError (`.reason`).
 *     serializeCookie(session, { secure }) -> Set-Cookie-style string.
 *   - createAstralAppServer accepts operatorGate (and host options).
 *     Operator HTTP requests use:
 *       Host: operator host
 *       Origin: https://<operator host>
 *       Cookie: provident_operator_admin=<session.token>
 *       X-Provident-CSRF: <session.csrfToken>
 */

const PUBLIC_HOST = 'public.astral.test';
const APP_HOST = 'app.astral.test';
const OPERATOR_HOST = 'operator.astral.test';
const OPERATOR_ORIGIN = `https://${OPERATOR_HOST}`;

function expectReason(fn: () => unknown, allowed: string[]): Error {
  let err: unknown;
  try {
    fn();
  } catch (e) {
    err = e;
  }
  expect(err, 'expected operation to refuse').toBeInstanceOf(Error);
  const reason = (err as { reason?: string }).reason;
  expect(reason, `expected typed reason in ${allowed.join('/')}`).toBeDefined();
  expect(allowed).toContain(reason);
  return err as Error;
}

function makeRoute(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    schemaVersion: 1,
    routeId: 'astral.custom-domain',
    moduleName: 'astral',
    path: '/_operator/astral/domain',
    methods: ['GET', 'POST'],
    surface: 'operator',
    reauthRequired: true,
    version: 1,
    ...overrides,
  };
}

function makePanel(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    schemaVersion: 1,
    panelId: 'astral.custom-domain',
    routeId: 'astral.custom-domain',
    moduleName: 'astral',
    title: 'Custom domain',
    surface: 'operator',
    reauthRequired: true,
    version: 1,
    entryRef: 'astral.custom-domain',
    ...overrides,
  };
}

describe('Unit F.4 — OperatorPaneRegistry validation (AR-08)', () => {
  it('registers a valid operator route and panel and lists them', () => {
    const registry = new OperatorPaneRegistry();
    registry.registerRoute(makeRoute() as never);
    registry.registerPanel(makePanel() as never);
    const routes = registry.listRoutes();
    const panels = registry.listPanels();
    expect(routes.map((r: { routeId: string }) => r.routeId)).toContain('astral.custom-domain');
    expect(panels.map((p: { panelId: string }) => p.panelId)).toContain('astral.custom-domain');
    const resolved = registry.resolveRoute('/_operator/astral/domain', 'POST');
    expect(resolved.route.routeId).toBe('astral.custom-domain');
  });

  it('refuses non-operator surfaces and malformed routes with admin-route-invalid', () => {
    const invalidRoutes = [
      makeRoute({ surface: 'app' }),
      makeRoute({ surface: 'public' }),
      makeRoute({ surface: 'admin' }),
      makeRoute({ surface: 'mcp' }),
      makeRoute({ path: 'no-leading-slash' }),
      makeRoute({ path: '/_astral/domain' }),
      makeRoute({ path: '/_operator/../secret' }),
      makeRoute({ path: '/_operator/x?y=1' }),
      makeRoute({ path: `/_operator/${'a'.repeat(600)}` }),
      makeRoute({ methods: [] }),
      makeRoute({ methods: ['BOGUS'] }),
      makeRoute({ methods: ['get'] }),
      makeRoute({ methods: ['TRACE'] }),
      makeRoute({ routeId: '' }),
      makeRoute({ schemaVersion: 2 }),
      makeRoute({ version: 0 }),
    ];
    for (const route of invalidRoutes) {
      expectReason(() => new OperatorPaneRegistry().registerRoute(route as never), [
        'admin-route-invalid',
      ]);
    }
  });

  it('refuses duplicate routeId and path+method collisions with admin-route-collision', () => {
    const registry = new OperatorPaneRegistry();
    registry.registerRoute(makeRoute() as never);

    expectReason(() => registry.registerRoute(makeRoute() as never), [
      'admin-route-collision',
    ]);
    expectReason(
      () =>
        registry.registerRoute(
          makeRoute({ routeId: 'astral.other', path: '/_operator/astral/domain', methods: ['GET'] }) as never,
        ),
      ['admin-route-collision'],
    );
    // Registering the colliding route must not have mutated the registry.
    expect(registry.listRoutes().map((r: { routeId: string }) => r.routeId)).toEqual([
      'astral.custom-domain',
    ]);
  });

  it('refuses routes/panels beyond configured limits', () => {
    const registry = new OperatorPaneRegistry({ maxRoutes: 1 });
    registry.registerRoute(makeRoute() as never);
    expectReason(
      () =>
        registry.registerRoute(
          makeRoute({ routeId: 'astral.tls', path: '/_operator/astral/tls' }) as never,
        ),
      ['admin-route-invalid'],
    );

    const panelReg = new OperatorPaneRegistry({ maxPanels: 1 });
    panelReg.registerRoute(makeRoute() as never);
    panelReg.registerPanel(makePanel() as never);
    expectReason(
      () =>
        panelReg.registerPanel(
          makePanel({ panelId: 'astral.tls', routeId: 'astral.custom-domain', title: 'TLS' }) as never,
        ),
      ['admin-panel-invalid'],
    );
  });

  it('refuses malformed panels with admin-panel-invalid', () => {
    const invalidPanels = [
      makePanel({ surface: 'app' }),
      makePanel({ surface: 'public' }),
      makePanel({ panelId: '' }),
      makePanel({ title: '' }),
      makePanel({ routeId: '' }),
      makePanel({ schemaVersion: 2 }),
      makePanel({ version: 0 }),
      makePanel({ refreshMs: -1 }),
    ];
    for (const panel of invalidPanels) {
      const registry = new OperatorPaneRegistry();
      registry.registerRoute(makeRoute() as never);
      expectReason(() => registry.registerPanel(panel as never), ['admin-panel-invalid']);
    }
  });

  it('refuses unknown panel/route references with admin-panel-unknown/admin-route-unknown', () => {
    const registry = new OperatorPaneRegistry();
    registry.registerRoute(makeRoute() as never);
    expectReason(
      () =>
        registry.registerRoute(
          makeRoute({
            routeId: 'astral.orphan',
            path: '/_operator/astral/orphan',
            panelId: 'does-not-exist',
          }) as never,
        ),
      ['admin-panel-unknown'],
    );

    const panelReg = new OperatorPaneRegistry();
    panelReg.registerRoute(makeRoute() as never);
    expectReason(
      () => panelReg.registerPanel(makePanel({ panelId: 'p2', routeId: 'no-such-route' }) as never),
      ['admin-route-unknown'],
    );

    expectReason(
      () => new OperatorPaneRegistry().resolveRoute('/_operator/astral/missing', 'GET'),
      ['admin-route-unknown'],
    );
    expectReason(
      () => panelReg.renderPanel('no-such-panel', {}),
      ['admin-panel-unknown'],
    );
  });

  it('refuses an unreachable panel with panel-unreachable', () => {
    const registry = new OperatorPaneRegistry({
      panelRenderer: () => {
        throw new Error('panel renderer unavailable');
      },
    });
    registry.registerRoute(makeRoute() as never);
    registry.registerPanel(makePanel() as never);
    expectReason(() => registry.renderPanel('astral.custom-domain', {}), [
      'panel-unreachable',
    ]);
  });

  it('does not mutate the registry when a registration is refused', () => {
    const registry = new OperatorPaneRegistry();
    expectReason(() => registry.registerRoute(makeRoute({ surface: 'app' }) as never), [
      'admin-route-invalid',
    ]);
    expect(registry.listRoutes()).toEqual([]);
    expect(registry.listPanels()).toEqual([]);
  });
});

describe('Unit F.4 — OperatorAuthGate origin/cookie/CSRF/reauth/role/scope (AR-08)', () => {
  function makeGate(audit?: (record: unknown) => void) {
    return new OperatorAuthGate({
      operatorHost: OPERATOR_HOST,
      operatorOrigin: OPERATOR_ORIGIN,
      reauthFreshnessMs: 5 * 60_000,
      audit,
    });
  }

  function validSession(gate: OperatorAuthGate, overrides: Record<string, unknown> = {}) {
    return gate.issueSession({
      roles: ['admin'],
      scopes: ['operator:security-config'],
      ...overrides,
    });
  }

  function validRequest(session: { token: string; csrfToken: string }, extra: Record<string, unknown> = {}) {
    return {
      host: OPERATOR_HOST,
      origin: OPERATOR_ORIGIN,
      cookieHeader: `provident_operator_admin=${session.token}`,
      csrfToken: session.csrfToken,
      reauthRequired: true,
      requiredRoles: ['admin'],
      requiredScopes: ['operator:security-config'],
      ...extra,
    };
  }

  it('accepts a fresh operator session on the operator origin with cookie + CSRF + role/scope', () => {
    const gate = makeGate();
    const session = validSession(gate);
    expect(() => gate.authorize(validRequest(session) as never)).not.toThrow();
  });

  it('refuses app/public/MCP surfaces and missing/mismatched host-origin', () => {
    const gate = makeGate();
    const session = validSession(gate);
    const bad = [
      validRequest(session, { host: APP_HOST, origin: `https://${APP_HOST}` }),
      validRequest(session, { host: PUBLIC_HOST, origin: `https://${PUBLIC_HOST}` }),
      validRequest(session, { origin: `https://${APP_HOST}` }),
      validRequest(session, { host: 'evil.example' }),
      validRequest(session, { origin: undefined }),
      validRequest(session, { host: undefined }),
      validRequest(session, { surface: 'app' }),
      validRequest(session, { surface: 'public' }),
      validRequest(session, { surface: 'mcp' }),
    ];
    for (const req of bad) {
      const err = expectReason(() => gate.authorize(req as never), [
        'admin-origin-required',
        'admin-forbidden',
      ]);
      expect(err).toBeInstanceOf(OperatorAuthError);
    }
  });

  it('refuses missing/invalid admin cookie with admin-auth-required', () => {
    const gate = makeGate();
    const session = validSession(gate);
    for (const cookieHeader of [undefined, '', 'provident_operator_admin=', 'provident_operator_admin=wrong']) {
      const err = expectReason(
        () => gate.authorize(validRequest(session, { cookieHeader }) as never),
        ['admin-auth-required', 'admin-required'],
      );
      expect(err).toBeInstanceOf(OperatorAuthError);
    }
  });

  it('refuses missing or mismatched CSRF token with csrf-refused', () => {
    const gate = makeGate();
    const session = validSession(gate);
    for (const csrfToken of [undefined, '', 'wrong-csrf']) {
      const err = expectReason(
        () => gate.authorize(validRequest(session, { csrfToken }) as never),
        ['csrf-refused'],
      );
      expect(err).toBeInstanceOf(OperatorAuthError);
    }
  });

  it('refuses stale re-auth with re-auth-required', () => {
    const gate = makeGate();
    const session = validSession(gate, {
      reauthenticatedAt: Date.now() - 10 * 60_000,
    });
    const err = expectReason(() => gate.authorize(validRequest(session) as never), [
      're-auth-required',
    ]);
    expect(err).toBeInstanceOf(OperatorAuthError);
  });

  it('refuses non-operator roles and missing scopes', () => {
    const gate = makeGate();
    const noRole = validSession(gate, { roles: ['viewer'], scopes: ['operator:security-config'] });
    expectReason(() => gate.authorize(validRequest(noRole) as never), [
      'admin-required',
      'admin-auth-required',
    ]);

    const noScope = validSession(gate, { roles: ['admin'], scopes: [] });
    expectReason(() => gate.authorize(validRequest(noScope) as never), [
      'admin-required',
      'admin-auth-required',
      'forbidden',
    ]);
  });

  it('serializes the operator admin cookie with exact attributes (no Domain)', () => {
    const gate = makeGate();
    const session = validSession(gate);
    const secure = gate.serializeCookie(session, { secure: true });
    expect(secure).toContain('provident_operator_admin=');
    expect(secure).toMatch(/SameSite=Strict/i);
    expect(secure).toMatch(/HttpOnly/i);
    expect(secure).toMatch(/Path=\//);
    expect(secure).toMatch(/Secure/i);
    expect(secure).not.toMatch(/Domain=/i);

    const plain = gate.serializeCookie(session, { secure: false });
    expect(plain).toContain('provident_operator_admin=');
    expect(plain).toMatch(/SameSite=Strict/i);
    expect(plain).toMatch(/HttpOnly/i);
    expect(plain).toMatch(/Path=\//);
    expect(plain).not.toMatch(/;\s*Secure/i);
    expect(plain).not.toMatch(/Domain=/i);
  });

  it('emits audit records for permitted and refused checks without leaking token/CSRF', () => {
    const records: unknown[] = [];
    const gate = makeGate((r) => records.push(r));
    const session = validSession(gate, {
      token: 'secret-operator-token-sentinel',
      csrfToken: 'secret-csrf-sentinel',
    });
    const before = records.length;
    gate.authorize(validRequest(session) as never);
    expect(records.length).toBeGreaterThan(before);
    expectReason(() => gate.authorize(validRequest(session, { csrfToken: 'bad' }) as never), [
      'csrf-refused',
    ]);
    expect(records.length).toBeGreaterThan(before + 1);
    const serialized = JSON.stringify(records);
    expect(serialized).not.toContain('secret-operator-token-sentinel');
    expect(serialized).not.toContain('secret-csrf-sentinel');
  });
});

describe('Unit F.4 — operator HTTP routes, gating, old routes gone (AR-04/AR-08)', () => {
  function listen(server: http.Server): Promise<http.Server> {
    return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server)));
  }

  interface ReqOptions {
    method?: string;
    path: string;
    headers?: Record<string, string>;
    body?: string;
  }

  function request(
    server: http.Server,
    opts: ReqOptions,
  ): Promise<{ status: number; body: string; headers: http.IncomingHttpHeaders }> {
    return new Promise((resolve, reject) => {
      const addr = server.address() as AddressInfo;
      const req = http.request(
        {
          host: '127.0.0.1',
          port: addr.port,
          method: opts.method ?? 'GET',
          path: opts.path,
          headers: opts.headers ?? {},
        },
        (res) => {
          let data = '';
          res.on('data', (c) => (data += c));
          res.on('end', () =>
            resolve({ status: res.statusCode ?? 0, body: data, headers: res.headers }),
          );
        },
      );
      req.on('error', reject);
      if (opts.body !== undefined) req.write(opts.body);
      req.end();
    });
  }

  function makeOperatorSetup() {
    const store = makeStore();
    store.push(
      makePush({
        unitId: 'u1',
        slug: 'about',
        title: 'About',
        state: 'PUBLISHED',
        contentHash: 'h1',
        revision: 1,
      }),
    );
    const publicStore = new PublicStore();
    const gate = new OperatorAuthGate({
      operatorHost: OPERATOR_HOST,
      operatorOrigin: OPERATOR_ORIGIN,
      reauthFreshnessMs: 5 * 60_000,
    });
    const session = gate.issueSession({
      roles: ['admin'],
      scopes: ['operator:security-config'],
    });
    const headers = {
      Host: OPERATOR_HOST,
      Origin: OPERATOR_ORIGIN,
      Cookie: `provident_operator_admin=${session.token}`,
      'X-Provident-CSRF': session.csrfToken,
      Authorization: `Bearer ${AUTH_TOKEN}`,
      'Content-Type': 'application/json',
    };
    return { store, publicStore, gate, session, headers };
  }

  it('configures domain and TLS through operator-origin routes with the gate', async () => {
    const { store, publicStore, gate, headers } = makeOperatorSetup();
    const server = await listen(
      createAstralAppServer({
        authorizedTokens: [AUTH_TOKEN],
        store,
        publicStore,
        publicHost: PUBLIC_HOST,
        appHost: APP_HOST,
        operatorHost: OPERATOR_HOST,
        operatorGate: gate,
      }) as http.Server,
    );
    try {
      const domain = await request(server, {
        method: 'POST',
        path: '/_operator/astral/domain',
        headers,
        body: JSON.stringify({ domain: 'example.com' }),
      });
      expect(domain.status).toBe(200);
      expect(publicStore.getPublicStatus().domain).toBe('example.com');

      const tls = await request(server, {
        method: 'POST',
        path: '/_operator/astral/tls',
        headers,
        body: JSON.stringify({
          mode: 'native',
          listenerBound: true,
          domainBindings: [{ domain: 'example.com', selfSigned: true }],
        }),
      });
      expect(tls.status).toBe(200);
      expect(publicStore.getPublicStatus().available).toBe(true);
      expect(publicStore.getPublicStatus().tlsStatus.mode).toBe('native');

      const badDomain = await request(server, {
        method: 'POST',
        path: '/_operator/astral/domain',
        headers,
        body: JSON.stringify({ domain: 'example.com/path' }),
      });
      expect(badDomain.status).toBe(400);
    } finally {
      server.close();
    }
  });

  it('refuses operator requests without cookie, with bad CSRF, or from app/public origins', async () => {
    const { store, publicStore, gate, headers } = makeOperatorSetup();
    const server = await listen(
      createAstralAppServer({
        authorizedTokens: [AUTH_TOKEN],
        store,
        publicStore,
        publicHost: PUBLIC_HOST,
        appHost: APP_HOST,
        operatorHost: OPERATOR_HOST,
        operatorGate: gate,
      }) as http.Server,
    );
    try {
      const noCookie = await request(server, {
        method: 'POST',
        path: '/_operator/astral/domain',
        headers: { ...headers, Cookie: '' },
        body: JSON.stringify({ domain: 'example.com' }),
      });
      expect([401, 403]).toContain(noCookie.status);

      const badCsrf = await request(server, {
        method: 'POST',
        path: '/_operator/astral/domain',
        headers: { ...headers, 'X-Provident-CSRF': 'wrong' },
        body: JSON.stringify({ domain: 'example.com' }),
      });
      expect([401, 403]).toContain(badCsrf.status);

      const badOrigin = await request(server, {
        method: 'POST',
        path: '/_operator/astral/domain',
        headers: { ...headers, Origin: `https://${APP_HOST}` },
        body: JSON.stringify({ domain: 'example.com' }),
      });
      expect([401, 403]).toContain(badOrigin.status);

      const appHost = await request(server, {
        method: 'POST',
        path: '/_operator/astral/domain',
        headers: { ...headers, Host: APP_HOST, Origin: `https://${APP_HOST}` },
        body: JSON.stringify({ domain: 'example.com' }),
      });
      expect([403, 404]).toContain(appHost.status);

      expect(publicStore.getPublicStatus().domain).toBeUndefined();
    } finally {
      server.close();
    }
  });

  it('never exposes operator routes/config on the public origin or via MCP', async () => {
    const { store, publicStore, gate, headers } = makeOperatorSetup();
    const appServer = await listen(
      createAstralAppServer({
        authorizedTokens: [AUTH_TOKEN],
        store,
        publicStore,
        publicHost: PUBLIC_HOST,
        appHost: APP_HOST,
        operatorHost: OPERATOR_HOST,
        operatorGate: gate,
      }) as http.Server,
    );
    const publicServer = await listen(
      createAstralPublicServer({
        authorizedTokens: [AUTH_TOKEN],
        store,
        publicStore,
        publicHost: PUBLIC_HOST,
        appHost: APP_HOST,
        operatorHost: OPERATOR_HOST,
      }) as http.Server,
    );
    try {
      const publicOp = await request(publicServer, {
        method: 'POST',
        path: '/_operator/astral/domain',
        headers: {
          ...headers,
          Host: PUBLIC_HOST,
          Origin: `https://${PUBLIC_HOST}`,
        },
        body: JSON.stringify({ domain: 'example.com' }),
      });
      expect([401, 403, 404]).toContain(publicOp.status);
      expect(publicStore.getPublicStatus().domain).toBeUndefined();

      const publicStatus = await request(publicServer, {
        path: '/_astral/public-status',
        headers: { Host: PUBLIC_HOST, Authorization: `Bearer ${AUTH_TOKEN}` },
      });
      expect([401, 403, 404]).toContain(publicStatus.status);
      expect(publicStatus.body).not.toContain('"available"');

      const mcp = await request(appServer, {
        method: 'POST',
        path: '/_astral/mcp',
        headers: {
          Host: APP_HOST,
          Origin: `https://${APP_HOST}`,
          Authorization: `Bearer ${AUTH_TOKEN}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          tool: 'astral_set_custom_domain',
          args: { domain: 'example.com' },
        }),
      });
      expect(mcp.status).toBe(400);
      expect(mcp.body).toMatch(/not available via MCP/i);
      expect(publicStore.getPublicStatus().domain).toBeUndefined();
    } finally {
      appServer.close();
      publicServer.close();
    }
  });

  it('keeps old app-origin /_astral/domain and /_astral/tls routes at 404', async () => {
    const { store, publicStore, gate } = makeOperatorSetup();
    const server = await listen(
      createAstralAppServer({
        authorizedTokens: [AUTH_TOKEN],
        store,
        publicStore,
        publicHost: PUBLIC_HOST,
        appHost: APP_HOST,
        operatorHost: OPERATOR_HOST,
        operatorGate: gate,
      }) as http.Server,
    );
    try {
      const authHeaders = {
        Host: APP_HOST,
        Origin: `https://${APP_HOST}`,
        Authorization: `Bearer ${AUTH_TOKEN}`,
        'Content-Type': 'application/json',
      };
      const domain = await request(server, {
        method: 'POST',
        path: '/_astral/domain',
        headers: authHeaders,
        body: JSON.stringify({ domain: 'example.com' }),
      });
      expect(domain.status).toBe(404);
      const tls = await request(server, {
        method: 'POST',
        path: '/_astral/tls',
        headers: authHeaders,
        body: JSON.stringify({ mode: 'disabled' }),
      });
      expect(tls.status).toBe(404);
      expect(publicStore.getPublicStatus().available).toBe(false);
    } finally {
      server.close();
    }
  });

  it('lists registered privileged Astral panels on the operator origin (offline cache deferred)', async () => {
    const { store, publicStore, gate, headers } = makeOperatorSetup();
    const server = await listen(
      createAstralAppServer({
        authorizedTokens: [AUTH_TOKEN],
        store,
        publicStore,
        publicHost: PUBLIC_HOST,
        appHost: APP_HOST,
        operatorHost: OPERATOR_HOST,
        operatorGate: gate,
      }) as http.Server,
    );
    try {
      const res = await request(server, {
        path: '/_operator/astral/panels',
        headers,
      });
      expect(res.status).toBe(200);
      expect(res.body).toMatch(/custom[- ]domain/i);
      expect(res.body).toMatch(/tls|acme|sni/i);
      expect(res.body).toMatch(/bridge/i);
      expect(res.body).toMatch(/encrypted[- ]session/i);
      expect(res.body).toMatch(/offline[- ]cache/i);
      expect(res.body).toMatch(/deferred|unsupported/i);
    } finally {
      server.close();
    }
  });

  it('gates the operator bridge-config route on the operator origin', async () => {
    const { store, publicStore, gate, headers } = makeOperatorSetup();
    const server = await listen(
      createAstralAppServer({
        authorizedTokens: [AUTH_TOKEN],
        store,
        publicStore,
        publicHost: PUBLIC_HOST,
        appHost: APP_HOST,
        operatorHost: OPERATOR_HOST,
        operatorGate: gate,
      }) as http.Server,
    );
    try {
      const unauth = await request(server, {
        method: 'POST',
        path: '/_operator/astral/bridge-config',
        headers: { ...headers, Cookie: '' },
        body: JSON.stringify({}),
      });
      expect([401, 403]).toContain(unauth.status);
    } finally {
      server.close();
    }
  });
});
