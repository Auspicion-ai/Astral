import { describe, it, expect } from 'vitest';
import http from 'node:http';
import { AddressInfo } from 'node:net';
import { createAstralServer } from '../src/server/index';
import { PublicStore } from '../src/domain/public';
import { AUTH_TOKEN } from './helpers';

/**
 * Unit D — §5.9 MCP surface over HTTP.
 *
 * `createAstralServer` is extended with an auth-gated MCP dispatch endpoint:
 *   - POST /_astral/mcp   body = { tool, args? } → 200 { result } on success;
 *     error status + { error } on failure.
 *
 * The endpoint is gated by the same Bearer token as the rest of the
 * `/_astral/*` surface (§5.3). A security-config tool (§7.8) fails with a
 * "not available via MCP" error; an unknown tool is a 404; a domain error
 * (e.g. unknown unit id, §7.13) is mapped to its HTTP status.
 *
 * These tests import from `src/server/index`, which does not yet expose the
 * MCP endpoint — that is the intended red state. The Implementer must extend
 * `createAstralServer` to satisfy the API these tests reference.
 */
function startServer(publicStore?: PublicStore): Promise<http.Server> {
  const server = createAstralServer({
    authorizedTokens: [AUTH_TOKEN],
    publicStore,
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

function mcpCall(server: http.Server, tool: string, args: unknown): Promise<{ status: number; body: string }> {
  return request(server, {
    method: 'POST',
    path: '/_astral/mcp',
    headers: { ...auth, 'Content-Type': 'application/json' },
    body: JSON.stringify({ tool, args }),
  });
}

describe('Unit D — POST /_astral/mcp (§5.9)', () => {
  it('dispatches astral_list_units and returns the result', async () => {
    const server = await startServer();
    try {
      const res = await mcpCall(server, 'astral_list_units', {});
      expect(res.status).toBe(200);
      expect(JSON.parse(res.body)).toEqual({ result: [] });
    } finally {
      server.close();
    }
  });

  it('dispatches astral_get_public_status and returns the result', async () => {
    const publicStore = new PublicStore({ domain: 'example.com' });
    publicStore.configureTls({
      mode: 'native',
      listenerBound: true,
      domainBindings: [{ domain: 'example.com', selfSigned: true }],
    });
    const server = await startServer(publicStore);
    try {
      const res = await mcpCall(server, 'astral_get_public_status', {});
      expect(res.status).toBe(200);
      const parsed = JSON.parse(res.body);
      expect(parsed.result.available).toBe(true);
      expect(parsed.result.domain).toBe('example.com');
    } finally {
      server.close();
    }
  });

  it('rejects an unauthenticated MCP call with 401 (§5.3)', async () => {
    const server = await startServer();
    try {
      const res = await request(server, {
        method: 'POST',
        path: '/_astral/mcp',
        body: JSON.stringify({ tool: 'astral_list_units', args: {} }),
      });
      expect(res.status).toBe(401);
    } finally {
      server.close();
    }
  });

  it('rejects a security-config tool with the same unknown-tool error (§7.8/AR-02)', async () => {
    const server = await startServer();
    try {
      const res = await mcpCall(server, 'astral_set_custom_domain', { domain: 'example.com' });
      expect(res.status).toBe(404);
      expect(JSON.parse(res.body).error).toMatch(/unknown tool/i);
    } finally {
      server.close();
    }
  });

  it('rejects an unknown tool with 404', async () => {
    const server = await startServer();
    try {
      const res = await mcpCall(server, 'astral_bogus', {});
      expect(res.status).toBe(404);
    } finally {
      server.close();
    }
  });

  it('propagates a domain error (unknown unit id) with the mapped status (§7.13)', async () => {
    const server = await startServer();
    try {
      const res = await mcpCall(server, 'astral_get_unit', { unit_id: 'nope' });
      expect(res.status).toBe(404);
      expect(JSON.parse(res.body).error).toMatch(/unit not found/i);
    } finally {
      server.close();
    }
  });
});
