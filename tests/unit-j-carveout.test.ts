import { describe, it, expect } from 'vitest';
import {
  validateToolExposureMetadata,
  filterMcpExposedTools,
  resolveMcpDirectCall,
  ToolExposureConflictError,
  UnknownMcpToolError,
  ToolExposureMetadata,
} from '../src/reference/exposure';
import { AstralMcpServer, UnknownMcpToolError as ServerUnknownMcpToolError } from '../src/mcp/server';
import { handleMcpRequest } from '../src/mcp/protocol';
import { AssetStore } from '../src/domain/assets';
import { SiteStore } from '../src/domain/site';
import { AUTH_TOKEN, makeStore } from './helpers';

/**
 * Unit J — D4 security-configuration carve-out (§4.5/§6.7, §5.9/§7.8).
 *
 * Contract refs: astral-revision-unit-contracts.md Unit J; astral.md
 * §4.5/§6.7; astral-mvp-design §5.9/§7.8; review AR-02/AR-11;
 * D4-CARVEOUT-SCOPE / D-AST-10.
 *
 * Covers:
 *  - security-config tools carry mcpExposed:false/guiOnly:true metadata;
 *  - filter omits them from tools/list; direct calls return the same
 *    non-enumerating tool-unknown as unknown tools;
 *  - astral_configure_offline_cache is metadata-only and NOT registered in
 *    phase 1;
 *  - no MCP admin/operator route/panel tools exist;
 *  - read-only public status and bridge status remain exposed;
 *  - no "not available via MCP" leak survives in messages or JSON-RPC.
 */

const SECURITY_CONFIG_TOOLS = [
  'astral_set_custom_domain',
  'astral_configure_tls',
  'astral_configure_bridge',
  'astral_configure_offline_cache',
] as const;

const EXPOSED_15 = [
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

function carveOutMetadata(toolName: string): Record<string, unknown> {
  return {
    schemaVersion: 1,
    toolName,
    mcpExposed: false,
    guiOnly: true,
    adminOnly: false,
    moduleName: 'astral',
    group: 'security-config',
    scope: 'operator',
  };
}

function makeMcp() {
  const store = makeStore();
  const assetStore = new AssetStore(store);
  const siteStore = new SiteStore(store);
  const publicStore = {
    getPublicStatus: () => ({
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
    }),
  };
  const bridgeService = {
    getStatus: () => ({
      bridgeId: 'bridge-1',
      state: 'disconnected',
      target: { targetId: 'astral', kind: 'provident-app' },
      encryptedSession: false,
    }),
  };
  return new AstralMcpServer({
    store,
    assetStore,
    siteStore,
    publicStore: publicStore as any,
    bridgeService: bridgeService as any,
    authToken: AUTH_TOKEN,
  });
}

function expectUnknown(fn: () => unknown): Error {
  let err: unknown;
  try {
    fn();
  } catch (e) {
    err = e;
  }
  expect(err).toBeInstanceOf(UnknownMcpToolError);
  expect((err as any).reason).toBe('tool-unknown');
  return err as Error;
}

describe('Unit J — carve-out tool metadata', () => {
  for (const toolName of SECURITY_CONFIG_TOOLS) {
    it(`${toolName} validates as mcpExposed:false/guiOnly:true`, () => {
      expect(() => validateToolExposureMetadata(carveOutMetadata(toolName))).not.toThrow();
      const record = carveOutMetadata(toolName) as unknown as ToolExposureMetadata;
      expect(record.mcpExposed).toBe(false);
      expect(record.guiOnly).toBe(true);
    });

    it(`${toolName} is omitted by filterMcpExposedTools`, () => {
      const hidden = carveOutMetadata(toolName) as unknown as ToolExposureMetadata;
      const exposed = {
        schemaVersion: 1,
        toolName: 'astral_get_public_status',
        mcpExposed: true,
        guiOnly: false,
        adminOnly: false,
      } as unknown as ToolExposureMetadata;
      const filtered = filterMcpExposedTools([hidden, exposed]);
      expect(filtered.map((t) => t.toolName)).toEqual(['astral_get_public_status']);
    });

    it(`${toolName} direct-call returns tool-unknown`, () => {
      const tools = SECURITY_CONFIG_TOOLS.map(
        (name) => carveOutMetadata(name) as unknown as ToolExposureMetadata,
      );
      expectUnknown(() => resolveMcpDirectCall(tools, toolName));
    });

    it(`${toolName} contradicts mcpExposed:true`, () => {
      expect(() =>
        validateToolExposureMetadata({
          schemaVersion: 1,
          toolName,
          mcpExposed: true,
          guiOnly: true,
          adminOnly: false,
        }),
      ).toThrow(ToolExposureConflictError);
    });
  }

  it('offline-cache metadata refuses an mcpExposed:true/adminOnly:true contradiction', () => {
    expect(() =>
      validateToolExposureMetadata({
        schemaVersion: 1,
        toolName: 'astral_configure_offline_cache',
        mcpExposed: true,
        guiOnly: false,
        adminOnly: true,
      }),
    ).toThrow(ToolExposureConflictError);
  });
});

describe('Unit J — security-config carve-out on the MCP server', () => {
  it('lists exactly the 15 exposed tools and none of the security-config tools', () => {
    const mcp = makeMcp();
    const tools = mcp.listTools();
    expect(tools).toHaveLength(15);
    expect([...tools].sort()).toEqual([...EXPOSED_15].sort());
    for (const hidden of SECURITY_CONFIG_TOOLS) {
      expect(tools).not.toContain(hidden);
    }
    expect(tools).not.toContain('astral_edit_graph');
  });

  it('phase 1 does not register astral_configure_offline_cache as a tool', () => {
    const mcp = makeMcp();
    expect(mcp.listTools()).not.toContain('astral_configure_offline_cache');
    expectUnknown(() =>
      mcp.callTool('astral_configure_offline_cache', { enabled: true }),
    );
  });

  it('direct calls to every security-config tool throw the same unknown error as an unknown tool', () => {
    const mcp = makeMcp();
    const unknownErr = (() => {
      try {
        mcp.callTool('astral_not_a_real_tool', {});
      } catch (e) {
        return e as Error;
      }
      throw new Error('expected unknown-tool throw');
    })();
    expect(unknownErr).toBeInstanceOf(ServerUnknownMcpToolError);

    for (const hidden of SECURITY_CONFIG_TOOLS) {
      let err: unknown;
      try {
        mcp.callTool(hidden, {});
      } catch (e) {
        err = e;
      }
      expect(err).toBeInstanceOf(ServerUnknownMcpToolError);
      expect((err as any).reason).toBe('tool-unknown');
      expect((err as Error).message).toBe(unknownErr.message);
      expect((err as Error).message).not.toMatch(/not available via MCP/i);
    }
  });

  it('exposes no MCP tool for operator/admin panel or route management', () => {
    const mcp = makeMcp();
    const names = mcp.listTools();
    for (const forbidden of [
      'astral_list_operator_panels',
      'astral_register_admin_route',
      'astral_register_admin_panel',
      'astral_render_operator_panel',
      'astral_set_custom_domain',
      'astral_configure_tls',
      'astral_configure_bridge',
      'astral_configure_offline_cache',
    ]) {
      expect(names).not.toContain(forbidden);
    }
    const unknownErr = (() => {
      try {
        mcp.callTool('astral_list_operator_panels', {});
      } catch (e) {
        return e as any;
      }
      throw new Error('expected unknown-tool throw');
    })();
    expect(unknownErr).toBeInstanceOf(ServerUnknownMcpToolError);
    expect(unknownErr.reason).toBe('tool-unknown');
  });

  it('still exposes read-only status tools (no config write tools)', () => {
    const mcp = makeMcp();
    const tools = mcp.listTools();
    expect(tools).toContain('astral_get_public_status');
    expect(tools).toContain('astral_bridge_status');
    expect(tools).not.toContain('astral_set_custom_domain');
    expect(tools).not.toContain('astral_configure_tls');
    expect(tools).not.toContain('astral_configure_bridge');
    expect(tools).not.toContain('astral_configure_offline_cache');
  });
});

describe('Unit J — carve-out over JSON-RPC protocol', () => {
  it('tools/list omits all security-config tools', () => {
    const mcp = makeMcp();
    const res = handleMcpRequest(mcp, {
      jsonrpc: '2.0',
      id: 1,
      method: 'tools/list',
    });
    const tools = (res?.result as { tools: { name: string }[] }).tools;
    expect(tools).toHaveLength(15);
    const names = tools.map((t) => t.name);
    for (const hidden of SECURITY_CONFIG_TOOLS) {
      expect(names).not.toContain(hidden);
    }
  });

  it('tools/call on every security-config tool equals the unknown-tool JSON-RPC error', () => {
    const mcp = makeMcp();
    const unknown = handleMcpRequest(mcp, {
      jsonrpc: '2.0',
      id: 9,
      method: 'tools/call',
      params: { name: 'astral_unknown_tool', arguments: {} },
    });
    expect(unknown?.error?.code).toBe(-32602);
    expect(unknown?.result).toBeUndefined();

    for (const hidden of SECURITY_CONFIG_TOOLS) {
      const res = handleMcpRequest(mcp, {
        jsonrpc: '2.0',
        id: 9,
        method: 'tools/call',
        params: { name: hidden, arguments: {} },
      });
      expect(res?.error).toEqual(unknown?.error);
      expect(res?.result).toBeUndefined();
      expect(JSON.stringify(res)).not.toMatch(/not available via MCP/i);
      expect(JSON.stringify(res)).not.toMatch(/security|gui[- ]only|carve/i);
    }
  });

  it('never returns an isError "not available via MCP" content block for hidden tools', () => {
    const mcp = makeMcp();
    for (const hidden of SECURITY_CONFIG_TOOLS) {
      const res = handleMcpRequest(mcp, {
        jsonrpc: '2.0',
        id: 3,
        method: 'tools/call',
        params: { name: hidden, arguments: {} },
      });
      expect((res?.result as any)?.isError).toBeUndefined();
      expect(res?.error).toBeDefined();
      expect(JSON.stringify(res)).not.toMatch(/not available via MCP/i);
    }
  });
});
