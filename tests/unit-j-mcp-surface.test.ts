import { describe, it, expect } from 'vitest';
import { createServer } from 'node:http';
import { AddressInfo } from 'node:net';
import {
  AstralMcpServer,
  McpArgumentError,
  UnknownMcpToolError,
} from '../src/mcp/server';
import { handleMcpRequest, JsonRpcMessage } from '../src/mcp/protocol';
import { AssetStore } from '../src/domain/assets';
import { hashGraph } from '../src/domain/hash';
import { SiteStore } from '../src/domain/site';
import { HostedUnitStore } from '../src/domain/store';
import {
  MalformedPushError,
  UnitNotFoundError,
} from '../src/domain/types';
import {
  ToolExposureConflictError,
  ToolMetadataMalformedError,
} from '../src/reference/exposure';
import { createAstralServer } from '../src/server';
import { AUTH_TOKEN, makeGraph, makeStore } from './helpers';

/**
 * Unit J — unified provisional 15-tool MCP surface + protocol filtering.
 *
 * Contract refs: astral-revision-unit-contracts.md Unit J; astral.md
 * §4.5/§6.7; astral-mvp-design §5.9/§7.8; review AR-02/AR-11; Unit E push
 * signature (state/content_hash); Unit G presentation store; Unit I bridge
 * service.
 *
 * Covers:
 *  - AstralMcpServer.listTools() is exactly the 15 provisional tools;
 *    astral_edit_graph is absent and direct-calls as unknown;
 *  - security-config carve-out tools are omitted and direct-call with the
 *    same UnknownMcpToolError as an unknown tool (reason 'tool-unknown');
 *  - new tools map to presentationStore / bridgeService / publicStore;
 *  - push carries/honors state and verifies optional content_hash;
 *  - metadata option validation rejects malformed/conflicting records;
 *  - JSON-RPC tools/list has 15 schemas including the new tools; tools/call
 *    hidden/unknown errors are byte-identical; no "not available via MCP";
 *  - POST /mcp and POST /_astral/mcp are auth-gated on the app server.
 */

const EXPECTED_15 = [
  'astral_list_units',
  'astral_get_unit',
  'astral_publish_unit',
  'astral_unpublish_unit',
  'astral_delete_unit',
  'astral_update_metadata',
  'astral_set_public_presentation',
  'astral_get_public_presentation',
  'astral_push_graph',
  'astral_upload_asset',
  'astral_list_assets',
  'astral_set_site_config',
  'astral_get_site_config',
  'astral_get_public_status',
  'astral_bridge_status',
];

const HIDDEN_SECURITY_TOOLS = [
  'astral_set_custom_domain',
  'astral_configure_tls',
  'astral_configure_bridge',
  'astral_configure_offline_cache',
];

function makePresentationStore() {
  let stored: Record<string, any> | undefined;
  const setCalls: unknown[] = [];
  return {
    setCalls,
    setPresentation(a: any, b?: any) {
      setCalls.push([a, b]);
      const unitId = typeof a === 'string' ? a : a?.unitId;
      const presentation = typeof a === 'string' ? b : a;
      stored = {
        schemaVersion: 1,
        unitId,
        mode: 'stage-only',
        version: 1,
        updatedAt: '2026-12-23T00:00:00.000Z',
        ...(presentation && typeof presentation === 'object' ? presentation : {}),
      };
      return stored;
    },
    getPresentation(unitId: string) {
      return stored && stored.unitId === unitId ? stored : undefined;
    },
  };
}

function makeBridgeStatus() {
  return {
    bridgeId: 'bridge-1',
    state: 'disconnected',
    target: { targetId: 'astral', kind: 'provident-app' },
    encryptedSession: false,
  };
}

function makeMcp(overrides: Record<string, unknown> = {}) {
  const store = overrides.store ?? makeStore();
  const assetStore = new AssetStore(store as HostedUnitStore);
  const siteStore = new SiteStore(store);
  const presentationStore = makePresentationStore();
  const bridgeService = { getStatus: () => makeBridgeStatus() };
  const publicStatus = {
    publicHost: 'public.example.com',
    domain: 'public.example.com',
    available: true,
    tlsStatus: {
      mode: 'native',
      active: true,
      listenerBound: true,
      domains: [
        { domain: 'public.example.com', certificateRef: 'vault://tls/public', state: 'active' },
      ],
    },
  };
  const publicStore = { getPublicStatus: () => publicStatus };
  const mcp = new AstralMcpServer({
    store,
    assetStore,
    siteStore,
    publicStore: publicStore as any,
    presentationStore: presentationStore as any,
    bridgeService: bridgeService as any,
    authToken: AUTH_TOKEN,
    ...overrides,
  });
  return {
    mcp,
    store,
    assetStore,
    siteStore,
    presentationStore,
    bridgeService,
    publicStore,
    publicStatus,
  };
}

function call(
  mcp: AstralMcpServer,
  method: string,
  params?: unknown,
  id: number = 1,
): JsonRpcMessage | null {
  return handleMcpRequest(mcp, { jsonrpc: '2.0', id, method, params });
}

function pushUnit(
  mcp: AstralMcpServer,
  overrides: Record<string, unknown> = {},
): any {
  const graph = makeGraph();
  return mcp.callTool('astral_push_graph', {
    schema_version: 'provident-graph/1',
    unit_id: 'unit-1',
    graph,
    revision: 1,
    state: 'PUBLISHED',
    slug: 'home',
    title: 'Home',
    source_tool: 'astrographer',
    ...overrides,
  });
}

function expectUnknown(fn: () => unknown): UnknownMcpToolError {
  let err: unknown;
  try {
    fn();
  } catch (e) {
    err = e;
  }
  expect(err).toBeInstanceOf(UnknownMcpToolError);
  expect((err as any).reason).toBe('tool-unknown');
  return err as UnknownMcpToolError;
}

describe('Unit J — AstralMcpServer 15-tool surface', () => {
  it('lists exactly the 15 provisional tools with no duplicates', () => {
    const { mcp } = makeMcp();
    const tools = mcp.listTools();
    expect(tools).toHaveLength(15);
    expect([...tools].sort()).toEqual([...EXPECTED_15].sort());
    expect(new Set(tools).size).toBe(tools.length);
  });

  it('omits astral_edit_graph from the list and direct-calls it as unknown', () => {
    const { mcp } = makeMcp();
    expect(mcp.listTools()).not.toContain('astral_edit_graph');
    const err = expectUnknown(() =>
      mcp.callTool('astral_edit_graph', { unit_id: 'unit-1', graph: makeGraph() }),
    );
    expect(err.message).not.toMatch(/not available via MCP/i);
  });

  it('omits security-config tools from the list and direct-calls them as unknown', () => {
    const { mcp } = makeMcp();
    for (const name of HIDDEN_SECURITY_TOOLS) {
      expect(mcp.listTools()).not.toContain(name);
      expectUnknown(() => mcp.callTool(name, {}));
    }
  });

  it('returns the same UnknownMcpToolError for hidden and unknown tools', () => {
    const { mcp } = makeMcp();
    const hidden = expectUnknown(() =>
      mcp.callTool('astral_configure_tls', { mode: 'native' }),
    );
    const unknown = expectUnknown(() =>
      mcp.callTool('astral_totally_unknown', {}),
    );
    expect(hidden.message).toBe(unknown.message);
    expect(hidden.name).toBe(unknown.name);
    expect(JSON.stringify(hidden)).not.toMatch(/not available via MCP/i);
  });

  it('validates toolMetadata with malformed/conflicting records refused (no partial registration)', () => {
    const base = makeMcp();
    expect(
      () =>
        new AstralMcpServer({
          store: base.store,
          assetStore: base.assetStore,
          siteStore: base.siteStore,
          publicStore: base.publicStore as any,
          authToken: AUTH_TOKEN,
          toolMetadata: [
            {
              schemaVersion: 1,
              toolName: 'astral_list_units',
              mcpExposed: true,
              guiOnly: true,
              adminOnly: false,
            },
          ],
        } as any),
    ).toThrow(ToolExposureConflictError);

    expect(
      () =>
        new AstralMcpServer({
          store: base.store,
          assetStore: base.assetStore,
          siteStore: base.siteStore,
          publicStore: base.publicStore as any,
          authToken: AUTH_TOKEN,
          toolMetadata: [{ toolName: 'astral_list_units' }],
        } as any),
    ).toThrow(ToolMetadataMalformedError);
  });
});

describe('Unit J — new MCP tool mappings', () => {
  it('maps astral_set_public_presentation to presentationStore and returns the Unit', () => {
    const { mcp, presentationStore } = makeMcp();
    pushUnit(mcp);
    const presentation = {
      schemaVersion: 1,
      unitId: 'unit-1',
      mode: 'stage-only',
      version: 1,
      updatedAt: '2026-12-23T00:00:00.000Z',
    };
    const result = mcp.callTool('astral_set_public_presentation', {
      unit_id: 'unit-1',
      presentation,
    }) as any;
    expect(result).toMatchObject({ unitId: 'unit-1', state: 'PUBLISHED' });
    expect(presentationStore.setCalls.length).toBe(1);
  });

  it('maps astral_get_public_presentation to presentationStore', () => {
    const { mcp, presentationStore } = makeMcp();
    pushUnit(mcp);
    const presentation = {
      schemaVersion: 1,
      unitId: 'unit-1',
      mode: 'minimal',
      version: 1,
      updatedAt: '2026-12-23T00:00:00.000Z',
      themeTokens: { accentColor: '#112233' },
    };
    mcp.callTool('astral_set_public_presentation', {
      unit_id: 'unit-1',
      presentation,
    });
    const got = mcp.callTool('astral_get_public_presentation', {
      unit_id: 'unit-1',
    }) as any;
    expect(presentationStore.getPresentation('unit-1')).toMatchObject({
      unitId: 'unit-1',
      mode: 'minimal',
    });
    expect(got).toMatchObject({ unitId: 'unit-1', mode: 'minimal' });
  });

  it('refuses public-presentation tools for an unknown unit id', () => {
    const { mcp } = makeMcp();
    expect(() =>
      mcp.callTool('astral_get_public_presentation', { unit_id: 'missing' }),
    ).toThrow(UnitNotFoundError);
    expect(() =>
      mcp.callTool('astral_set_public_presentation', {
        unit_id: 'missing',
        presentation: { schemaVersion: 1, unitId: 'missing', mode: 'stage-only' },
      }),
    ).toThrow(UnitNotFoundError);
  });

  it('maps astral_get_public_status to publicStore.getPublicStatus()', () => {
    const { mcp, publicStatus } = makeMcp();
    expect(mcp.callTool('astral_get_public_status', {})).toEqual(publicStatus);
  });

  it('maps astral_bridge_status to bridgeService.getStatus()', () => {
    const { mcp } = makeMcp();
    const status = mcp.callTool('astral_bridge_status', {}) as any;
    expect(status).toEqual(makeBridgeStatus());
    expect(status).not.toHaveProperty('schemaVersion');
    expect(status.state).toBe('disconnected');
  });

  it('propagates a bridgeService failure (no fabricated connected status)', () => {
    const bridgeService = {
      getStatus() {
        const err = new Error('bridge-target-unknown') as Error & { reason?: string };
        err.reason = 'bridge-target-unknown';
        throw err;
      },
    };
    const { mcp } = makeMcp({ bridgeService });
    let err: unknown;
    try {
      mcp.callTool('astral_bridge_status', {});
    } catch (e) {
      err = e;
    }
    expect(err).toBeInstanceOf(Error);
    expect((err as any).reason).toBe('bridge-target-unknown');
  });
});

describe('Unit J — push signature (Unit E state/content_hash)', () => {
  it('honors state on create and derives content_hash when omitted', () => {
    const { mcp } = makeMcp();
    const unit = pushUnit(mcp, { unit_id: 'published-1', state: 'PUBLISHED', slug: 'pub' });
    expect(unit.state).toBe('PUBLISHED');
    expect(unit.revision).toBe(1);
    expect(unit.contentHash).toBe(hashGraph(makeGraph()));
  });

  it('accepts a matching supplied content_hash', () => {
    const { mcp } = makeMcp();
    const hash = hashGraph(makeGraph());
    const unit = pushUnit(mcp, { content_hash: hash });
    expect(unit.contentHash).toBe(hash);
  });

  it('rejects a supplied content_hash mismatch with no mutation', () => {
    const { mcp } = makeMcp();
    let err: unknown;
    try {
      pushUnit(mcp, { content_hash: 'not-the-real-hash' });
    } catch (e) {
      err = e;
    }
    expect(err).toBeInstanceOf(MalformedPushError);
    expect((err as any).reason).toMatch(/content-hash-mismatch|value-not-admitted/);
  });

  it('does not leave a unit behind after a content_hash mismatch', () => {
    const { mcp } = makeMcp();
    expect(() => pushUnit(mcp, { content_hash: 'deadbeef' })).toThrow(MalformedPushError);
    expect(mcp.callTool('astral_list_units', {})).toEqual([]);
  });

  it('requires a valid state when present', () => {
    const { mcp } = makeMcp();
    expect(() => pushUnit(mcp, { state: 'UNPUBLISHED' })).toThrow();
    expect(mcp.callTool('astral_list_units', {})).toEqual([]);
  });
});

describe('Unit J — MCP protocol tools/list and tools/call', () => {
  it('tools/list returns exactly the 15 tools with input schemas', () => {
    const { mcp } = makeMcp();
    const res = call(mcp, 'tools/list');
    const tools = (res?.result as { tools: { name: string; inputSchema: any }[] }).tools;
    expect(tools).toHaveLength(15);
    expect([...tools.map((t) => t.name)].sort()).toEqual([...EXPECTED_15].sort());
    for (const t of tools) {
      expect(t.inputSchema).toBeTypeOf('object');
      expect(t.inputSchema.type).toBe('object');
    }
    const names = tools.map((t) => t.name);
    expect(names).not.toContain('astral_edit_graph');
    for (const hidden of HIDDEN_SECURITY_TOOLS) {
      expect(names).not.toContain(hidden);
    }
  });

  it('tools/list includes schemas for the new presentation/status/bridge tools', () => {
    const { mcp } = makeMcp();
    const res = call(mcp, 'tools/list');
    const tools = (res?.result as { tools: { name: string; inputSchema: any }[] }).tools;
    const byName = new Map(tools.map((t) => [t.name, t]));
    const setPres = byName.get('astral_set_public_presentation')!;
    expect(setPres.inputSchema.properties).toHaveProperty('unit_id');
    expect(setPres.inputSchema.properties).toHaveProperty('presentation');
    expect(setPres.inputSchema.required).toEqual(expect.arrayContaining(['unit_id', 'presentation']));

    const getPres = byName.get('astral_get_public_presentation')!;
    expect(getPres.inputSchema.properties).toHaveProperty('unit_id');

    const bridge = byName.get('astral_bridge_status')!;
    expect(bridge.inputSchema).toMatchObject({ type: 'object' });

    const push = byName.get('astral_push_graph')!;
    expect(push.inputSchema.properties).toHaveProperty('state');
    expect(push.inputSchema.properties).toHaveProperty('content_hash');
  });

  it('tools/call on a hidden security-config tool and an unknown tool returns the identical JSON-RPC error', () => {
    const { mcp } = makeMcp();
    const hidden = call(mcp, 'tools/call', {
      name: 'astral_set_custom_domain',
      arguments: { domain: 'example.com' },
    });
    const unknown = call(mcp, 'tools/call', {
      name: 'astral_no_such_tool',
      arguments: {},
    });
    expect(hidden?.error).toBeDefined();
    expect(unknown?.error).toBeDefined();
    expect(hidden?.error).toEqual(unknown?.error);
    expect(hidden?.result).toBeUndefined();
    expect(hidden?.error?.code).toBe(-32602);
    expect(hidden?.error?.message).toMatch(/unknown tool/i);
    expect(JSON.stringify(hidden)).not.toMatch(/not available via MCP/i);
    expect(JSON.stringify(hidden)).not.toMatch(/gui[- ]only/i);
  });

  it('tools/call on astral_edit_graph returns the same unknown-tool error', () => {
    const { mcp } = makeMcp();
    const edit = call(mcp, 'tools/call', {
      name: 'astral_edit_graph',
      arguments: { unit_id: 'u1', graph: makeGraph() },
    });
    const unknown = call(mcp, 'tools/call', {
      name: 'astral_unknown_tool',
      arguments: {},
    });
    expect(edit?.error).toEqual(unknown?.error);
    expect(edit?.result).toBeUndefined();
  });

  it('tools/call invokes a new tool and returns a text content block', () => {
    const { mcp } = makeMcp();
    const res = call(mcp, 'tools/call', {
      name: 'astral_bridge_status',
      arguments: {},
    });
    const content = (res?.result as { content: { type: string; text: string }[] }).content;
    expect(content[0].type).toBe('text');
    expect(JSON.parse(content[0].text)).toEqual(makeBridgeStatus());
  });

  it('tools/call on astral_get_public_status returns the read-only status', () => {
    const { mcp, publicStatus } = makeMcp();
    const res = call(mcp, 'tools/call', {
      name: 'astral_get_public_status',
      arguments: {},
    });
    const content = (res?.result as { content: { text: string }[] }).content;
    expect(JSON.parse(content[0].text)).toEqual(publicStatus);
  });

  it('requires the new tools to reject missing required arguments with a typed MCP argument error', () => {
    const { mcp } = makeMcp();
    let err: unknown;
    try {
      mcp.callTool('astral_get_public_presentation', {});
    } catch (e) {
      err = e;
    }
    expect(err).toBeInstanceOf(McpArgumentError);
  });
});

describe('Unit J — HTTP MCP endpoints are auth-gated and non-enumerating', () => {
  function startServer(): Promise<{ server: ReturnType<typeof createServer>; port: number }> {
    return new Promise((resolve) => {
      const server = createAstralServer({ authorizedTokens: [AUTH_TOKEN] });
      server.listen(0, '127.0.0.1', () => {
        const { port } = server.address() as AddressInfo;
        resolve({ server, port });
      });
    });
  }

  async function post(
    port: number,
    path: string,
    body: unknown,
    token?: string,
  ): Promise<{ status: number; body: any }> {
    const res = await fetch(`http://127.0.0.1:${port}${path}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(body),
    });
    const text = await res.text();
    return { status: res.status, body: text ? JSON.parse(text) : null };
  }

  it('rejects unauthenticated POST /mcp and POST /_astral/mcp with 401', async () => {
    const { server, port } = await startServer();
    try {
      const a = await post(port, '/mcp', { jsonrpc: '2.0', id: 1, method: 'tools/list' });
      expect(a.status).toBe(401);
      const b = await post(port, '/_astral/mcp', { tool: 'astral_list_units', args: {} });
      expect(b.status).toBe(401);
    } finally {
      server.close();
    }
  });

  it('serves exactly 15 tools from POST /mcp tools/list with a valid token', async () => {
    const { server, port } = await startServer();
    try {
      const res = await post(
        port,
        '/mcp',
        { jsonrpc: '2.0', id: 1, method: 'tools/list' },
        AUTH_TOKEN,
      );
      expect(res.status).toBe(200);
      const tools = res.body.result.tools as { name: string }[];
      expect(tools).toHaveLength(15);
      expect(tools.map((t) => t.name)).not.toContain('astral_edit_graph');
    } finally {
      server.close();
    }
  });

  it('maps hidden and unknown tools to the same HTTP MCP error (no carve-out leak)', async () => {
    const { server, port } = await startServer();
    try {
      const hidden = await post(
        port,
        '/_astral/mcp',
        { tool: 'astral_configure_bridge', args: {} },
        AUTH_TOKEN,
      );
      const unknown = await post(
        port,
        '/_astral/mcp',
        { tool: 'astral_not_a_tool', args: {} },
        AUTH_TOKEN,
      );
      expect(hidden.status).toBe(unknown.status);
      expect(hidden.body).toEqual(unknown.body);
      expect(JSON.stringify(hidden.body)).not.toMatch(/not available via MCP/i);
    } finally {
      server.close();
    }
  });

  it('maps hidden and unknown tools to the same JSON-RPC error over POST /mcp', async () => {
    const { server, port } = await startServer();
    try {
      const hidden = await post(
        port,
        '/mcp',
        { jsonrpc: '2.0', id: 7, method: 'tools/call', params: { name: 'astral_set_custom_domain', arguments: {} } },
        AUTH_TOKEN,
      );
      const unknown = await post(
        port,
        '/mcp',
        { jsonrpc: '2.0', id: 7, method: 'tools/call', params: { name: 'astral_not_a_tool', arguments: {} } },
        AUTH_TOKEN,
      );
      expect(hidden.status).toBe(200);
      expect(hidden.body.error).toEqual(unknown.body.error);
      expect(hidden.body.result).toBeUndefined();
      expect(JSON.stringify(hidden.body)).not.toMatch(/not available via MCP/i);
    } finally {
      server.close();
    }
  });

  it('dispatches astral_bridge_status and astral_get_public_status over /_astral/mcp', async () => {
    const { server, port } = await startServer();
    try {
      const status = await post(
        port,
        '/_astral/mcp',
        { tool: 'astral_get_public_status', args: {} },
        AUTH_TOKEN,
      );
      expect(status.status).toBe(200);
      expect(status.body.result).toHaveProperty('available');

      const bridge = await post(
        port,
        '/_astral/mcp',
        { tool: 'astral_bridge_status', args: {} },
        AUTH_TOKEN,
      );
      expect(bridge.status).toBe(200);
      expect(bridge.body.result).toHaveProperty('state');
      expect(bridge.body.result).not.toHaveProperty('schemaVersion');
    } finally {
      server.close();
    }
  });
});
