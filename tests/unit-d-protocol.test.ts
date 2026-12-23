/**
 * Unit D — MCP protocol bridge tests.
 *
 * Verifies the standard MCP protocol endpoint (JSON-RPC 2.0 over
 * streamable-http) that wraps the `AstralMcpServer` for external MCP clients
 * (e.g. the DeepSeek Harness `dsh-mcp-client`).
 */
import { describe, it, expect } from 'vitest';
import { createServer } from 'node:http';
import { AddressInfo } from 'node:net';
import { AstralMcpServer } from '../src/mcp/server';
import {
  handleMcpRequest,
  JsonRpcMessage,
  MCP_PROTOCOL_VERSION,
  MCP_SERVER_INFO,
} from '../src/mcp/protocol';
import { createAstralServer } from '../src/server';

const AUTH_TOKEN = 'test-token';

function makeMcp(): AstralMcpServer {
  return new AstralMcpServer({ authToken: AUTH_TOKEN });
}

function call(mcp: AstralMcpServer, method: string, params?: unknown, id: number = 1): JsonRpcMessage | null {
  return handleMcpRequest(mcp, { jsonrpc: '2.0', id, method, params });
}

describe('MCP protocol — handleMcpRequest', () => {
  it('initialize returns the protocol version, capabilities, and serverInfo', () => {
    const res = call(makeMcp(), 'initialize', { protocolVersion: '2025-06-18' });
    expect(res?.result).toMatchObject({
      protocolVersion: MCP_PROTOCOL_VERSION,
      capabilities: { tools: {} },
      serverInfo: MCP_SERVER_INFO,
    });
  });

  it('tools/list returns exactly the 15 revised tools with input schemas', () => {
    const res = call(makeMcp(), 'tools/list');
    const tools = (res?.result as { tools: { name: string; inputSchema: unknown }[] }).tools;
    expect(tools).toHaveLength(15);
    const names = tools.map((t) => t.name);
    expect(names).toContain('astral_list_units');
    expect(names).toContain('astral_get_public_status');
    // The 3 GUI-only carve-outs are NOT listed.
    expect(names).not.toContain('astral_set_custom_domain');
    expect(names).not.toContain('astral_configure_tls');
    expect(names).not.toContain('astral_configure_bridge');
    expect(names).not.toContain('astral_edit_graph');
    // Every tool has an input schema.
    for (const t of tools) {
      expect(t.inputSchema).toBeTypeOf('object');
    }
  });

  it('tools/call invokes a tool and returns a text content block', () => {
    const mcp = makeMcp();
    const res = call(mcp, 'tools/call', { name: 'astral_list_units', arguments: {} });
    const content = (res?.result as { content: { type: string; text: string }[] }).content;
    expect(content[0].type).toBe('text');
    expect(JSON.parse(content[0].text)).toEqual([]);
  });

  it('tools/call on a security-config tool returns the same JSON-RPC unknown-tool error', () => {
    const res = call(makeMcp(), 'tools/call', { name: 'astral_set_custom_domain', arguments: {} });
    expect(res?.result).toBeUndefined();
    expect(res?.error?.code).toBe(-32602);
    expect(res?.error?.message).toMatch(/unknown tool/i);
  });

  it('tools/call on an unknown tool returns a JSON-RPC error', () => {
    const res = call(makeMcp(), 'tools/call', { name: 'astral_nope', arguments: {} });
    expect(res?.error?.code).toBe(-32602);
  });

  it('an unknown method returns a JSON-RPC method-not-found error', () => {
    const res = call(makeMcp(), 'bogus_method');
    expect(res?.error?.code).toBe(-32601);
  });

  it('a notification (no id) returns null (no response)', () => {
    const res = handleMcpRequest(makeMcp(), {
      jsonrpc: '2.0',
      method: 'notifications/initialized',
    });
    expect(res).toBeNull();
  });
});

describe('MCP protocol — POST /mcp HTTP endpoint', () => {
  function startServer(): Promise<{ server: ReturnType<typeof createServer>; port: number }> {
    return new Promise((resolve) => {
      const server = createAstralServer({ authorizedTokens: [AUTH_TOKEN] });
      server.listen(0, () => {
        const { port } = server.address() as AddressInfo;
        resolve({ server, port });
      });
    });
  }

  async function post(port: number, path: string, body: unknown, token?: string): Promise<{ status: number; body: unknown }> {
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

  it('is auth-gated (401 without a Bearer token)', async () => {
    const { server, port } = await startServer();
    try {
      const res = await post(port, '/mcp', { jsonrpc: '2.0', id: 1, method: 'tools/list' });
      expect(res.status).toBe(401);
    } finally {
      server.close();
    }
  });

  it('serves tools/list over HTTP with a valid token', async () => {
    const { server, port } = await startServer();
    try {
      const res = await post(
        port,
        '/mcp',
        { jsonrpc: '2.0', id: 1, method: 'tools/list' },
        AUTH_TOKEN,
      );
      expect(res.status).toBe(200);
      const tools = (res.body as { result: { tools: unknown[] } }).result.tools;
      expect(tools).toHaveLength(15);
    } finally {
      server.close();
    }
  });

  it('serves tools/call over HTTP and returns the tool result', async () => {
    const { server, port } = await startServer();
    try {
      const res = await post(
        port,
        '/mcp',
        { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'astral_get_public_status', arguments: {} } },
        AUTH_TOKEN,
      );
      expect(res.status).toBe(200);
      const result = (res.body as { result: { content: { text: string }[] } }).result;
      expect(JSON.parse(result.content[0].text)).toMatchObject({ available: false });
    } finally {
      server.close();
    }
  });

  it('serves GET /mcp as an SSE stream (text/event-stream)', async () => {
    const { server, port } = await startServer();
    try {
      const res = await fetch(`http://127.0.0.1:${port}/mcp`, {
        headers: { Authorization: `Bearer ${AUTH_TOKEN}`, Accept: 'text/event-stream' },
      });
      expect(res.status).toBe(200);
      expect(res.headers.get('content-type')).toMatch(/text\/event-stream/);
      // The stream stays open; read the initial connection comment.
      const reader = res.body?.getReader();
      const { value } = (await reader?.read()) ?? { value: undefined };
      expect(new TextDecoder().decode(value)).toContain(': connected');
      reader?.cancel();
    } finally {
      server.close();
    }
  });

  it('returns a mcp-session-id header on initialize', async () => {
    const { server, port } = await startServer();
    try {
      const res = await fetch(`http://127.0.0.1:${port}/mcp`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${AUTH_TOKEN}`,
        },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18' } }),
      });
      expect(res.status).toBe(200);
      expect(res.headers.get('mcp-session-id')).toBeTruthy();
    } finally {
      server.close();
    }
  });
});
