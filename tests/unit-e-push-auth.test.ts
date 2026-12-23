import { describe, expect, it } from 'vitest';
import http from 'node:http';
import { AddressInfo } from 'node:net';
import { hashGraph } from '../src/domain/hash';
import { HostedUnitStore } from '../src/domain/store';
import { createAstralServer } from '../src/server/index';
import {
  InsufficientPushScopeError,
  ProvidentGraph,
  PushRequest,
  SUPPORTED_SCHEMA_VERSION,
  UnauthorizedPushError,
  UnitNotFoundError,
} from '../src/domain/types';
import { AUTH_TOKEN, makeGraph, makeStore } from './helpers';

/**
 * Unit E — E.1 scoped push credentials (transport-only authority) and server
 * push auth mapping.
 *
 * Contract refs: astral.md §4.2, §6.2, §6.3; AR-07; unit contracts E.1/E.2.
 * Error map on POST /_astral/push: 401 auth, 403 scope, 409 stale/deleted,
 * 400 malformed/schema/graph.
 */

const SCOPED_TOKEN = 'scoped-push-token';
const SCOPED_CRED = {
  token: SCOPED_TOKEN,
  toolId: 'astrographer',
  scopes: ['astral:push'],
};

function graphV2(): ProvidentGraph {
  return {
    nodes: [{ id: 'n2', type: 'text', content: 'changed' }],
    edges: [],
  };
}

function makeCanonicalPush(overrides: Record<string, unknown> = {}): PushRequest {
  const graph = (overrides.graph as ProvidentGraph | undefined) ?? makeGraph();
  const req: Record<string, unknown> = {
    schemaVersion: SUPPORTED_SCHEMA_VERSION,
    unitId: 'u1',
    graph,
    state: 'DRAFT',
    revision: 1,
    sourceTool: 'astrographer',
    authToken: AUTH_TOKEN,
    ...overrides,
  };
  if (!('contentHash' in overrides)) {
    req.contentHash = hashGraph(graph);
  }
  return req as unknown as PushRequest;
}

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

describe('Unit E — HostedUnitStore scoped push auth', () => {
  it('rejects a push with no credential token (no mutation)', () => {
    const store = makeStore();
    expectRefusal(
      () => store.push(makeCanonicalPush({ authToken: undefined })),
      UnauthorizedPushError,
      'auth-required',
    );
    expect(store.list()).toEqual([]);
  });

  it('rejects a push with an unknown credential token (no mutation)', () => {
    const store = makeStore();
    expectRefusal(
      () => store.push(makeCanonicalPush({ authToken: 'not-a-known-tool' })),
      UnauthorizedPushError,
      'auth-required',
    );
    expect(store.list()).toEqual([]);
  });

  it('maps legacy authorizedTokens to full legacy push credential for harness compatibility', () => {
    const store = makeStore();
    const res = store.push(
      makeCanonicalPush({
        authToken: AUTH_TOKEN,
        sourceTool: 'astrographer',
      }),
    );
    expect(res.outcome).toBe('created');
    expect(res.unit.sourceTool).toBe('astrographer');
  });

  it('accepts a scoped credential with astral:push and matching source_tool', () => {
    const store = new HostedUnitStore({ authorizedCredentials: [SCOPED_CRED] });
    const res = store.push(
      makeCanonicalPush({
        authToken: SCOPED_TOKEN,
        sourceTool: 'astrographer',
      }),
    );
    expect(res.outcome).toBe('created');
    expect(res.unit.unitId).toBe('u1');
  });

  it('rejects a credential lacking astral:push scope (scope-insufficient, no mutation)', () => {
    const readOnly = {
      token: 'read-only-token',
      toolId: 'astrographer',
      scopes: ['astral:read'],
    };
    const store = new HostedUnitStore({ authorizedCredentials: [readOnly] });
    expectRefusal(
      () =>
        store.push(
          makeCanonicalPush({
            authToken: 'read-only-token',
            sourceTool: 'astrographer',
          }),
        ),
      InsufficientPushScopeError,
      'scope-insufficient',
    );
    expect(store.list()).toEqual([]);
  });

  it('rejects an expired credential (auth-required, no mutation)', () => {
    const expired = {
      token: 'expired-token',
      toolId: 'astrographer',
      scopes: ['astral:push'],
      expiresAt: 500,
    };
    const store = new HostedUnitStore({ authorizedCredentials: [expired] });
    expectRefusal(
      () =>
        store.push(
          makeCanonicalPush({
            authToken: 'expired-token',
            sourceTool: 'astrographer',
          }),
        ),
      UnauthorizedPushError,
      'auth-required',
    );
    expect(store.list()).toEqual([]);
  });

  it('refuses a non-legacy credential whose toolId does not match supplied source_tool', () => {
    const store = new HostedUnitStore({ authorizedCredentials: [SCOPED_CRED] });
    expectRefusal(
      () =>
        store.push(
          makeCanonicalPush({
            authToken: SCOPED_TOKEN,
            sourceTool: 'emerald',
          }),
        ),
      InsufficientPushScopeError,
      'scope-insufficient',
    );
    expect(store.list()).toEqual([]);
  });

  it('never leaks the raw credential token in auth/scope error messages', () => {
    const store = new HostedUnitStore({
      authorizedCredentials: [
        { token: 'secret-wrong-scope', toolId: 'astrographer', scopes: ['astral:read'] },
      ],
    });
    let caught: unknown;
    try {
      store.push(
        makeCanonicalPush({
          authToken: 'secret-wrong-scope',
          sourceTool: 'astrographer',
        }),
      );
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeInstanceOf(InsufficientPushScopeError);
    expect((caught as Error).message).not.toContain('secret-wrong-scope');
  });
});

describe('Unit E — POST /_astral/push transport-only credential authority', () => {
  interface ReqOptions {
    method?: string;
    path: string;
    headers?: Record<string, string>;
    body?: string;
  }

  function request(
    server: http.Server,
    opts: ReqOptions,
  ): Promise<{ status: number; body: string }> {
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
          res.on('end', () => resolve({ status: res.statusCode ?? 0, body: data }));
        },
      );
      req.on('error', reject);
      if (opts.body !== undefined) req.write(opts.body);
      req.end();
    });
  }

  async function startServer(options: Record<string, unknown>): Promise<http.Server> {
    const server = createAstralServer(options as any);
    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', () => resolve());
    });
    return server;
  }

  function makeBody(overrides: Record<string, unknown> = {}): Record<string, unknown> {
    const graph = (overrides.graph as ProvidentGraph | undefined) ?? makeGraph();
    const body: Record<string, unknown> = {
      schemaVersion: SUPPORTED_SCHEMA_VERSION,
      unitId: 'u1',
      graph,
      state: 'DRAFT',
      revision: 1,
      sourceTool: 'astrographer',
      ...overrides,
    };
    if (!('contentHash' in overrides)) {
      body.contentHash = hashGraph(graph);
    }
    return body;
  }

  function pushRequest(
    server: http.Server,
    body: Record<string, unknown>,
    bearer?: string,
  ) {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (bearer !== undefined) headers.Authorization = `Bearer ${bearer}`;
    return request(server, {
      method: 'POST',
      path: '/_astral/push',
      headers,
      body: JSON.stringify(body),
    });
  }

  it('accepts a valid legacy Bearer token', async () => {
    const store = makeStore();
    const server = await startServer({ store, authorizedTokens: [AUTH_TOKEN] });
    try {
      const res = await pushRequest(server, makeBody(), AUTH_TOKEN);
      expect(res.status).toBe(200);
      const parsed = JSON.parse(res.body);
      expect(parsed.outcome).toBe('created');
      expect(store.get('u1').unitId).toBe('u1');
    } finally {
      server.close();
    }
  });

  it('accepts a valid scoped Bearer credential with matching source_tool', async () => {
    const store = new HostedUnitStore({ authorizedCredentials: [SCOPED_CRED] });
    const server = await startServer({
      store,
      authorizedCredentials: [SCOPED_CRED],
    });
    try {
      const res = await pushRequest(server, makeBody(), SCOPED_TOKEN);
      expect(res.status).toBe(200);
      expect(store.get('u1').state).toBe('DRAFT');
    } finally {
      server.close();
    }
  });

  it('ignores a wrong body authToken and uses the valid Bearer credential', async () => {
    const store = new HostedUnitStore({ authorizedCredentials: [SCOPED_CRED] });
    const server = await startServer({
      store,
      authorizedCredentials: [SCOPED_CRED],
    });
    try {
      const res = await pushRequest(
        server,
        makeBody({ authToken: 'wrong-body-token' }),
        SCOPED_TOKEN,
      );
      expect(res.status).toBe(200);
      expect(store.get('u1').unitId).toBe('u1');
    } finally {
      server.close();
    }
  });

  it('rejects a missing Bearer even when the body carries a valid authToken with 401', async () => {
    const store = new HostedUnitStore({ authorizedCredentials: [SCOPED_CRED] });
    const server = await startServer({
      store,
      authorizedCredentials: [SCOPED_CRED],
    });
    try {
      const res = await pushRequest(
        server,
        makeBody({ authToken: SCOPED_TOKEN }),
        undefined,
      );
      expect(res.status).toBe(401);
      expectRefusal(() => store.get('u1'), UnitNotFoundError);
    } finally {
      server.close();
    }
  });

  it('rejects an invalid Bearer even when the body carries a valid authToken with 401', async () => {
    const store = new HostedUnitStore({ authorizedCredentials: [SCOPED_CRED] });
    const server = await startServer({
      store,
      authorizedCredentials: [SCOPED_CRED],
    });
    try {
      const res = await pushRequest(
        server,
        makeBody({ authToken: AUTH_TOKEN }),
        'bogus-bearer',
      );
      expect(res.status).toBe(401);
      expectRefusal(() => store.get('u1'), UnitNotFoundError);
    } finally {
      server.close();
    }
  });

  it('returns 403 for a wrong-scope Bearer credential with no mutation', async () => {
    const readOnly = {
      token: 'server-read-only',
      toolId: 'astrographer',
      scopes: ['astral:read'],
    };
    const store = new HostedUnitStore({ authorizedCredentials: [readOnly] });
    const server = await startServer({
      store,
      authorizedCredentials: [readOnly],
    });
    try {
      const res = await pushRequest(server, makeBody(), 'server-read-only');
      expect(res.status).toBe(403);
      expectRefusal(() => store.get('u1'), UnitNotFoundError);
    } finally {
      server.close();
    }
  });

  it('returns 403 when source_tool does not match the credential toolId with no mutation', async () => {
    const store = new HostedUnitStore({ authorizedCredentials: [SCOPED_CRED] });
    const server = await startServer({
      store,
      authorizedCredentials: [SCOPED_CRED],
    });
    try {
      const res = await pushRequest(
        server,
        makeBody({ sourceTool: 'emerald' }),
        SCOPED_TOKEN,
      );
      expect(res.status).toBe(403);
      expectRefusal(() => store.get('u1'), UnitNotFoundError);
    } finally {
      server.close();
    }
  });

  it('returns 401 for an expired Bearer credential with no mutation', async () => {
    const expired = {
      token: 'server-expired',
      toolId: 'astrographer',
      scopes: ['astral:push'],
      expiresAt: 500,
    };
    const store = new HostedUnitStore({ authorizedCredentials: [expired] });
    const server = await startServer({
      store,
      authorizedCredentials: [expired],
    });
    try {
      const res = await pushRequest(server, makeBody(), 'server-expired');
      expect(res.status).toBe(401);
      expectRefusal(() => store.get('u1'), UnitNotFoundError);
    } finally {
      server.close();
    }
  });

  it('returns 400 for a content-hash mismatch with no mutation', async () => {
    const store = new HostedUnitStore({ authorizedCredentials: [SCOPED_CRED] });
    const server = await startServer({
      store,
      authorizedCredentials: [SCOPED_CRED],
    });
    try {
      const res = await pushRequest(
        server,
        makeBody({ contentHash: 'wrong-hash' }),
        SCOPED_TOKEN,
      );
      expect(res.status).toBe(400);
      expectRefusal(() => store.get('u1'), UnitNotFoundError);
    } finally {
      server.close();
    }
  });

  it('returns 409 for a stale push with no mutation', async () => {
    const store = new HostedUnitStore({ authorizedCredentials: [SCOPED_CRED] });
    const server = await startServer({
      store,
      authorizedCredentials: [SCOPED_CRED],
    });
    try {
      const first = await pushRequest(
        server,
        makeBody({ revision: 2 }),
        SCOPED_TOKEN,
      );
      expect(first.status).toBe(200);
      const before = store.get('u1');

      const stale = await pushRequest(
        server,
        makeBody({ graph: graphV2(), revision: 1 }),
        SCOPED_TOKEN,
      );
      expect(stale.status).toBe(409);
      expect(store.get('u1')).toEqual(before);
    } finally {
      server.close();
    }
  });
});
