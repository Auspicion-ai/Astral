/**
 * Astral — MCP protocol bridge (JSON-RPC 2.0 over streamable-http).
 *
 * Exposes the `AstralMcpServer` (the revised 15-tool §5.9 surface) as a
 * standard Model Context Protocol server so an MCP client (e.g. the DeepSeek Harness
 * `dsh-mcp-client`) can connect and register the tools as native tools.
 *
 * Implements the minimal MCP surface the harness needs:
 *   - `initialize`            → protocol version + capabilities + serverInfo
 *   - `notifications/initialized` → no response (notification)
 *   - `tools/list`            → the exposed tools with JSON-Schema input schemas
 *   - `tools/call`            → invoke a tool, return an MCP text content block
 *
 * Non-exposed GUI-only security-config tools are omitted by `tools/list` and
 * direct calls return the same non-enumerating `tool-unknown` JSON-RPC error
 * as an unknown tool.
 */
import { AstralMcpServer, McpToolNotAvailableError, UnknownMcpToolError } from './server';

/** The MCP protocol version this server implements. */
export const MCP_PROTOCOL_VERSION = '2025-06-18';

/** Server identity reported by `initialize`. */
export const MCP_SERVER_INFO = { name: 'astral', version: '0.1.0' };

/** A JSON-RPC 2.0 request/response envelope. */
export interface JsonRpcMessage {
  jsonrpc: '2.0';
  id?: string | number | null;
  method?: string;
  params?: unknown;
  result?: unknown;
  error?: { code: number; message: string; data?: unknown };
}

/** A single MCP tool definition returned by `tools/list`. */
export interface McpToolDefinition {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
}

/** The MCP `tools/call` result content block. */
export interface McpContentBlock {
  type: 'text';
  text: string;
}

/**
 * Handle a single JSON-RPC 2.0 MCP request against the Astral MCP server.
 * Returns the JSON-RPC 2.0 response message, or `null` for a notification
 * (which has no response).
 */
export function handleMcpRequest(
  mcp: AstralMcpServer,
  message: JsonRpcMessage,
): JsonRpcMessage | null {
  // Notifications have no `id` and no response.
  if (message.id === undefined || message.id === null) {
    return null;
  }
  const method = message.method ?? '';
  try {
    switch (method) {
      case 'initialize':
        return respond(message.id, {
          protocolVersion: MCP_PROTOCOL_VERSION,
          capabilities: { tools: {} },
          serverInfo: MCP_SERVER_INFO,
        });
      case 'tools/list':
        return respond(message.id, { tools: listMcpTools(mcp) });
      case 'tools/call': {
        const params = (message.params ?? {}) as { name?: string; arguments?: Record<string, unknown> };
        const name = params.name ?? '';
        const args = params.arguments ?? {};
        const result = mcp.callTool(name, args);
        return respond(message.id, {
          content: [{ type: 'text', text: JSON.stringify(result) }],
        });
      }
      default:
        return respondError(message.id, -32601, `Method not found: ${method}`);
    }
  } catch (err) {
    if (err instanceof UnknownMcpToolError || err instanceof McpToolNotAvailableError) {
      return respondError(message.id, -32602, 'Unknown tool');
    }
    return respond(message.id, {
      content: [{ type: 'text', text: err instanceof Error ? err.message : 'tool call failed' }],
      isError: true,
    });
  }
}

/** Build the `tools/list` result from the Astral MCP server's tool set. */
function listMcpTools(mcp: AstralMcpServer): McpToolDefinition[] {
  return mcp.listTools().map((name) => ({
    name,
    description: TOOL_DESCRIPTIONS[name] ?? 'Astral MCP tool',
    inputSchema: TOOL_SCHEMAS[name] ?? { type: 'object', properties: {} },
  }));
}

/** A JSON-RPC 2.0 success response. */
function respond(id: string | number, result: unknown): JsonRpcMessage {
  return { jsonrpc: '2.0', id, result };
}

/** A JSON-RPC 2.0 error response. */
function respondError(id: string | number, code: number, message: string): JsonRpcMessage {
  return { jsonrpc: '2.0', id, error: { code, message } };
}

/** Human-readable descriptions for the exposed tools (§5.9/§4.5). */
const TOOL_DESCRIPTIONS: Record<string, string> = {
  astral_list_units: 'List all hosted units (non-DELETED), ordered by revision.',
  astral_get_unit: 'Get a single hosted unit by unit id.',
  astral_publish_unit: 'Publish a DRAFT or UNPUBLISHED unit.',
  astral_unpublish_unit: 'Unpublish a PUBLISHED unit.',
  astral_delete_unit: 'Delete a unit (transition to DELETED).',
  astral_update_metadata: "Update a unit's slug/title/visibility.",
  astral_set_public_presentation: 'Set a unit public presentation configuration.',
  astral_get_public_presentation: 'Get a unit public presentation configuration.',
  astral_push_graph: 'Push a Provident graph through the provident-graph/1 ingestion.',
  astral_upload_asset: 'Upload a static asset under a unit.',
  astral_list_assets: 'List the assets uploaded under a unit.',
  astral_set_site_config: 'Set the site-level home/nav config.',
  astral_get_site_config: 'Get the site-level home/nav config.',
  astral_get_public_status: 'Get the read-only public-serving status (domain + TLS).',
  astral_bridge_status: 'Get the read-only Firmament bridge status.',
};

/** JSON-Schema input schemas for the exposed tools (§5.9 signatures). */
const TOOL_SCHEMAS: Record<string, Record<string, unknown>> = {
  astral_list_units: { type: 'object', properties: {}, additionalProperties: false },
  astral_get_unit: {
    type: 'object',
    properties: { unit_id: { type: 'string' } },
    required: ['unit_id'],
    additionalProperties: false,
  },
  astral_publish_unit: {
    type: 'object',
    properties: { unit_id: { type: 'string' } },
    required: ['unit_id'],
    additionalProperties: false,
  },
  astral_unpublish_unit: {
    type: 'object',
    properties: { unit_id: { type: 'string' } },
    required: ['unit_id'],
    additionalProperties: false,
  },
  astral_delete_unit: {
    type: 'object',
    properties: { unit_id: { type: 'string' } },
    required: ['unit_id'],
    additionalProperties: false,
  },
  astral_update_metadata: {
    type: 'object',
    properties: {
      unit_id: { type: 'string' },
      slug: { type: 'string' },
      title: { type: 'string' },
      visibility: { type: 'string', enum: ['public', 'authenticated'] },
    },
    required: ['unit_id'],
    additionalProperties: false,
  },
  astral_set_public_presentation: {
    type: 'object',
    properties: {
      unit_id: { type: 'string' },
      presentation: { type: 'object' },
    },
    required: ['unit_id', 'presentation'],
    additionalProperties: false,
  },
  astral_get_public_presentation: {
    type: 'object',
    properties: { unit_id: { type: 'string' } },
    required: ['unit_id'],
    additionalProperties: false,
  },
  astral_push_graph: {
    type: 'object',
    properties: {
      schema_version: { type: 'string' },
      unit_id: { type: 'string' },
      graph: { type: 'object' },
      revision: { type: 'number' },
      state: { type: 'string', enum: ['PUBLISHED', 'DRAFT'] },
      content_hash: { type: 'string' },
      slug: { type: 'string' },
      title: { type: 'string' },
      visibility: { type: 'string', enum: ['public', 'authenticated'] },
      source_tool: { type: 'string' },
    },
    required: ['unit_id', 'graph', 'revision', 'source_tool'],
    additionalProperties: false,
  },
  astral_upload_asset: {
    type: 'object',
    properties: {
      unit_id: { type: 'string' },
      asset_path: { type: 'string' },
      content: { type: 'string' },
      content_type: { type: 'string' },
    },
    required: ['unit_id', 'asset_path', 'content'],
    additionalProperties: false,
  },
  astral_list_assets: {
    type: 'object',
    properties: { unit_id: { type: 'string' } },
    required: ['unit_id'],
    additionalProperties: false,
  },
  astral_set_site_config: {
    type: 'object',
    properties: { config: { type: 'object' } },
    required: ['config'],
    additionalProperties: false,
  },
  astral_get_site_config: { type: 'object', properties: {}, additionalProperties: false },
  astral_get_public_status: { type: 'object', properties: {}, additionalProperties: false },
  astral_bridge_status: {
    type: 'object',
    properties: { target: { type: 'object' } },
    additionalProperties: false,
  },
};
