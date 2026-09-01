import { describe, it, expect } from 'vitest';
import http from 'node:http';
import { AddressInfo } from 'node:net';
import {
  AstralMcpServer,
  McpArgumentError,
  McpToolNotAvailableError,
} from '../src/mcp/server';
import {
  GUI_ONLY_SECURITY_CONFIG_TOOLS,
  MCP_PUBLIC_SERVING_TOOLS,
} from '../src/domain/public';
import { SiteStore } from '../src/domain/site';
import { HostedUnitStore } from '../src/domain/store';
import {
  DeletedUnitPushError,
  MalformedGraphError,
  StalePushError,
  UnsupportedSchemaVersionError,
} from '../src/domain/types';
import { createAstralServer } from '../src/server/index';
import { AUTH_TOKEN, makeGraph, makeStore } from './helpers';

/**
 * Unit D — adversarial-fix pass (H1–H6).
 *
 * Regression tests for the six host findings fixed in the Unit D MCP surface:
 *   - H1 (§7.12): a missing `graph` arg to astral_push_graph / astral_edit_graph
 *     throws a typed `MalformedGraphError` (not a raw `TypeError` from hashing).
 *   - H2 (§5.9 parity): astral_set/get_site_config have a GUI/HTTP route
 *     (`GET`/`POST /_astral/site-config`), auth-gated like the other routes.
 *   - H3 (§5.9 signatures): missing/misnamed required args yield a clear
 *     `McpArgumentError` instead of a misleading domain error.
 *   - H4: non-string `title` and non-object `config` are rejected.
 *   - H5 (§7.8): the MCP tool set is derived from the single source in
 *     `public.ts` (`GUI_ONLY_SECURITY_CONFIG_TOOLS`, `MCP_PUBLIC_SERVING_TOOLS`).
 *   - H6: push/edit fail-states map to distinct HTTP statuses (409 stale /
 *     deleted, 400 malformed / unsupported).
 */

/** Build an MCP server over a fresh store pre-authorized for AUTH_TOKEN. */
function makeMcp(options?: { store?: HostedUnitStore }): AstralMcpServer {
  const store = options?.store ?? makeStore();
  return new AstralMcpServer({
    store,
    authToken: AUTH_TOKEN,
  });
}

/** Push a unit into the store directly (bypassing MCP) to seed state. */
function seedUnit(store: HostedUnitStore, overrides: Record<string, unknown> = {}): void {
  store.push({
    schemaVersion: 'provident-graph/1',
    unitId: 'seed-1',
    graph: makeGraph(),
    state: 'DRAFT',
    contentHash: 'seed-hash',
    revision: 1,
    sourceTool: 'astrographer',
    authToken: AUTH_TOKEN,
    ...overrides,
  } as never);
}

// --- HTTP helpers (mirror unit-d-server.test.ts) ---

function startServer(siteStore?: SiteStore): Promise<http.Server> {
  const server = createAstralServer({
    authorizedTokens: [AUTH_TOKEN],
    siteStore,
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve(server));
  });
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
    if (opts.body !== undefined) {
      req.write(opts.body);
    }
    req.end();
  });
}

const auth = { Authorization: `Bearer ${AUTH_TOKEN}` };

function mcpCall(
  server: http.Server,
  tool: string,
  args: unknown,
): Promise<{ status: number; body: string }> {
  return request(server, {
    method: 'POST',
    path: '/_astral/mcp',
    headers: { ...auth, 'Content-Type': 'application/json' },
    body: JSON.stringify({ tool, args }),
  });
}

describe('H1 — omitted graph arg throws MalformedGraphError (§7.12)', () => {
  it('astral_push_graph with no graph arg throws MalformedGraphError', () => {
    const mcp = makeMcp();
    expect(() =>
      mcp.callTool('astral_push_graph', {
        schema_version: 'provident-graph/1',
        unit_id: 'pushed-1',
        revision: 1,
        source_tool: 'astrographer',
      }),
    ).toThrow(MalformedGraphError);
  });

  it('astral_edit_graph with no graph arg throws MalformedGraphError', () => {
    const mcp = makeMcp();
    expect(() => mcp.callTool('astral_edit_graph', { unit_id: 'edited-1' })).toThrow(
      MalformedGraphError,
    );
  });

  it('astral_push_graph with a non-object graph arg throws MalformedGraphError', () => {
    const mcp = makeMcp();
    expect(() =>
      mcp.callTool('astral_push_graph', {
        schema_version: 'provident-graph/1',
        unit_id: 'pushed-1',
        graph: 'not-a-graph',
        revision: 1,
        source_tool: 'astrographer',
      }),
    ).toThrow(MalformedGraphError);
  });
});

describe('H2 — GUI site-config routes (§5.9 parity)', () => {
  it('GET /_astral/site-config returns the default (empty) config', async () => {
    const server = await startServer();
    try {
      const res = await request(server, { path: '/_astral/site-config', headers: auth });
      expect(res.status).toBe(200);
      expect(JSON.parse(res.body)).toEqual({});
    } finally {
      server.close();
    }
  });

  it('POST /_astral/site-config sets the config and GET reflects it', async () => {
    const server = await startServer();
    try {
      const post = await request(server, {
        method: 'POST',
        path: '/_astral/site-config',
        headers: { ...auth, 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: 'My Site', nav: [{ slug: 'about' }] }),
      });
      expect(post.status).toBe(200);
      expect(JSON.parse(post.body).title).toBe('My Site');

      const get = await request(server, { path: '/_astral/site-config', headers: auth });
      expect(JSON.parse(get.body).title).toBe('My Site');
      expect(JSON.parse(get.body).nav).toEqual([{ slug: 'about' }]);
    } finally {
      server.close();
    }
  });

  it('rejects an unauthenticated site-config request with 401 (§5.3)', async () => {
    const server = await startServer();
    try {
      const res = await request(server, { path: '/_astral/site-config' });
      expect(res.status).toBe(401);
    } finally {
      server.close();
    }
  });

  it('rejects a non-object site-config body with 400', async () => {
    const server = await startServer();
    try {
      const res = await request(server, {
        method: 'POST',
        path: '/_astral/site-config',
        headers: { ...auth, 'Content-Type': 'application/json' },
        body: JSON.stringify('abc'),
      });
      expect(res.status).toBe(400);
    } finally {
      server.close();
    }
  });
});

describe('H3 — MCP required-arg validation (§5.9 signatures)', () => {
  it('rejects a misnamed required arg (unitId instead of unit_id)', () => {
    const mcp = makeMcp();
    expect(() => mcp.callTool('astral_get_unit', { unitId: 'x' })).toThrow(McpArgumentError);
  });

  it('rejects a missing required arg', () => {
    const mcp = makeMcp();
    expect(() => mcp.callTool('astral_get_unit', {})).toThrow(McpArgumentError);
  });

  it('rejects a missing unit_id on astral_push_graph', () => {
    const mcp = makeMcp();
    expect(() =>
      mcp.callTool('astral_push_graph', {
        schema_version: 'provident-graph/1',
        graph: makeGraph(),
        revision: 1,
        source_tool: 'astrographer',
      }),
    ).toThrow(McpArgumentError);
  });

  it('rejects a non-string unit_id on astral_get_unit', () => {
    const mcp = makeMcp();
    expect(() => mcp.callTool('astral_get_unit', { unit_id: 42 })).toThrow(McpArgumentError);
  });

  it('rejects a missing revision on astral_push_graph', () => {
    const mcp = makeMcp();
    expect(() =>
      mcp.callTool('astral_push_graph', {
        schema_version: 'provident-graph/1',
        unit_id: 'pushed-1',
        graph: makeGraph(),
        source_tool: 'astrographer',
      }),
    ).toThrow(McpArgumentError);
  });
});

describe('H4 — malformed title/config rejected', () => {
  it('rejects a non-string title on astral_update_metadata', () => {
    const store = makeStore();
    seedUnit(store);
    const mcp = makeMcp({ store });
    expect(() =>
      mcp.callTool('astral_update_metadata', { unit_id: 'seed-1', title: 123 }),
    ).toThrow(McpArgumentError);
  });

  it('rejects a non-object config on astral_set_site_config', () => {
    const mcp = makeMcp();
    expect(() => mcp.callTool('astral_set_site_config', { config: 'abc' })).toThrow(
      McpArgumentError,
    );
  });

  it('rejects a non-string title on astral_push_graph', () => {
    const mcp = makeMcp();
    expect(() =>
      mcp.callTool('astral_push_graph', {
        schema_version: 'provident-graph/1',
        unit_id: 'pushed-1',
        graph: makeGraph(),
        revision: 1,
        source_tool: 'astrographer',
        title: 123,
      }),
    ).toThrow(McpArgumentError);
  });

  it('domain store rejects a non-string title on updateMetadata', () => {
    const store = makeStore();
    seedUnit(store);
    expect(() => store.updateMetadata('seed-1', { title: 123 as never })).toThrow();
  });

  it('domain store rejects a non-object config on setConfig', () => {
    const site = new SiteStore(makeStore());
    expect(() => site.setConfig('abc' as never)).toThrow();
  });
});

describe('H5 — MCP tool set derived from the single source (§7.8)', () => {
  it('listTools includes every MCP_PUBLIC_SERVING_TOOLS tool', () => {
    const mcp = makeMcp();
    const tools = mcp.listTools();
    for (const t of MCP_PUBLIC_SERVING_TOOLS) {
      expect(tools).toContain(t);
    }
  });

  it('listTools excludes every GUI_ONLY_SECURITY_CONFIG_TOOLS tool', () => {
    const mcp = makeMcp();
    const tools = mcp.listTools();
    for (const t of GUI_ONLY_SECURITY_CONFIG_TOOLS) {
      expect(tools).not.toContain(t);
    }
  });

  it('rejects every GUI_ONLY_SECURITY_CONFIG_TOOLS tool via MCP', () => {
    const mcp = makeMcp();
    for (const t of GUI_ONLY_SECURITY_CONFIG_TOOLS) {
      expect(() => mcp.callTool(t, {})).toThrow(McpToolNotAvailableError);
    }
  });
});

describe('H6 — distinct push/edit fail-state statuses', () => {
  it('maps StalePushError to 409', async () => {
    const server = await startServer();
    try {
      await mcpCall(server, 'astral_push_graph', {
        schema_version: 'provident-graph/1',
        unit_id: 'u',
        graph: makeGraph(),
        revision: 2,
        source_tool: 'astrographer',
      });
      const res = await mcpCall(server, 'astral_push_graph', {
        schema_version: 'provident-graph/1',
        unit_id: 'u',
        graph: makeGraph({ nodes: [{ id: 'n2', type: 'text', content: 'x' }] }),
        revision: 1,
        source_tool: 'astrographer',
      });
      expect(res.status).toBe(409);
      expect(JSON.parse(res.body).error).toMatch(/stale/i);
    } finally {
      server.close();
    }
  });

  it('maps MalformedGraphError to 400', async () => {
    const server = await startServer();
    try {
      const res = await mcpCall(server, 'astral_push_graph', {
        schema_version: 'provident-graph/1',
        unit_id: 'u',
        graph: { nodes: 'bad', edges: [] },
        revision: 1,
        source_tool: 'astrographer',
      });
      expect(res.status).toBe(400);
      expect(JSON.parse(res.body).error).toMatch(/graph/i);
    } finally {
      server.close();
    }
  });

  it('maps UnsupportedSchemaVersionError to 400', async () => {
    const server = await startServer();
    try {
      const res = await mcpCall(server, 'astral_push_graph', {
        schema_version: 'provident-graph/2',
        unit_id: 'u',
        graph: makeGraph(),
        revision: 1,
        source_tool: 'astrographer',
      });
      expect(res.status).toBe(400);
      expect(JSON.parse(res.body).error).toMatch(/schema/i);
    } finally {
      server.close();
    }
  });

  it('maps DeletedUnitPushError to 409', async () => {
    const server = await startServer();
    try {
      await mcpCall(server, 'astral_push_graph', {
        schema_version: 'provident-graph/1',
        unit_id: 'u',
        graph: makeGraph(),
        revision: 1,
        source_tool: 'astrographer',
      });
      await mcpCall(server, 'astral_delete_unit', { unit_id: 'u' });
      const res = await mcpCall(server, 'astral_push_graph', {
        schema_version: 'provident-graph/1',
        unit_id: 'u',
        graph: makeGraph(),
        revision: 2,
        source_tool: 'astrographer',
      });
      expect(res.status).toBe(409);
      expect(JSON.parse(res.body).error).toMatch(/deleted/i);
    } finally {
      server.close();
    }
  });
});
