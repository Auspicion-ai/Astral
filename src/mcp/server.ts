/**
 * Astral — Unit D MCP surface (§5.9).
 *
 * Wraps the Unit A/B/C domain stores (`HostedUnitStore`, `AssetStore`,
 * `SiteStore`, `GraphEditor`, `PublicStore`) and exposes the 13 provisional MCP
 * tools. The 3 GUI-only security-config carve-outs (§7.8) have NO MCP tool and
 * fail with `McpToolNotAvailableError` ("not available via MCP").
 *
 * Each tool wraps the existing domain method and surfaces its behavior
 * (including fail-states: unknown unit → error, stale push → error,
 * path-traversal → error, etc.). `astral_push_graph` / `astral_edit_graph`
 * return the resulting `HostedUnit` (not the `PushResult`).
 *
 * Adversarial hardening (Unit D pass):
 *   - H1 (§7.12): a missing/non-object `graph` arg is rejected with a typed
 *     `MalformedGraphError` BEFORE hashing (previously a raw `TypeError` from
 *     `hashGraph(undefined)`).
 *   - H3 (§5.9): per-tool required-arg presence/type checks run before
 *     dispatch, so a missing/misnamed required arg (e.g. `unitId` instead of
 *     `unit_id`) yields a clear `McpArgumentError` instead of a misleading
 *     domain error.
 *   - H4: a non-string `title` and a non-object `config` are rejected with
 *     `McpArgumentError` rather than stored as-is.
 *   - H5 (§7.8): the carve-out list and the public-serving tool are
 *     single-sourced from `public.ts` (`GUI_ONLY_SECURITY_CONFIG_TOOLS`,
 *     `MCP_PUBLIC_SERVING_TOOLS`) instead of being re-declared here.
 */
import { AssetStore } from '../domain/assets';
import { GraphEditor, hashGraph } from '../domain/editor';
import { ScopedCredentialVerifier, ScopedCredential } from '../reference/credentials';
import {
  GUI_ONLY_SECURITY_CONFIG_TOOLS,
  MCP_PUBLIC_SERVING_TOOLS,
  PublicStore,
} from '../domain/public';
import { SiteStore, SiteConfig } from '../domain/site';
import { HostedUnitStore } from '../domain/store';
import {
  HostedUnit,
  MalformedGraphError,
  ProvidentGraph,
  PushRequest,
} from '../domain/types';

/** Thrown when an MCP call targets a GUI-only security-config tool (§7.8). */
export class McpToolNotAvailableError extends Error {
  constructor(message = 'Tool not available via MCP') {
    super(message);
    this.name = 'McpToolNotAvailableError';
  }
}

/** Thrown when an MCP call names an unknown tool. */
export class UnknownMcpToolError extends Error {
  constructor(message = 'Unknown MCP tool') {
    super(message);
    this.name = 'UnknownMcpToolError';
  }
}

/**
 * Thrown when an MCP call supplies a missing, misnamed, or type-invalid
 * required argument (H3, §5.9). Distinct from the domain errors so a caller
 * that passes `unitId` instead of `unit_id` gets a clear validation error
 * rather than a misleading `UnitNotFoundError`.
 */
export class McpArgumentError extends Error {
  constructor(message = 'Invalid MCP argument') {
    super(message);
    this.name = 'McpArgumentError';
  }
}

/**
 * The 12 management MCP tools (§5.9). The public-serving tool is single-sourced
 * from `MCP_PUBLIC_SERVING_TOOLS` in `public.ts` (H5).
 */
const MCP_MANAGEMENT_TOOLS: readonly string[] = [
  'astral_list_units',
  'astral_get_unit',
  'astral_publish_unit',
  'astral_unpublish_unit',
  'astral_delete_unit',
  'astral_update_metadata',
  'astral_push_graph',
  'astral_upload_asset',
  'astral_list_assets',
  'astral_set_site_config',
  'astral_get_site_config',
  'astral_edit_graph',
];

/** The 13 provisional MCP tools (§5.9): management + single-sourced public-serving. */
const MCP_TOOLS: readonly string[] = [...MCP_MANAGEMENT_TOOLS, ...MCP_PUBLIC_SERVING_TOOLS];

/** Options for constructing an `AstralMcpServer`. */
export interface AstralMcpServerOptions {
  store?: HostedUnitStore;
  assetStore?: AssetStore;
  siteStore?: SiteStore;
  publicStore?: PublicStore;
  graphEditor?: GraphEditor;
  authToken?: string;
  authorizedCredentials?: ScopedCredential[];
  credentialVerifier?: ScopedCredentialVerifier;
}

/** The MCP server wrapping the domain stores (§5.9). */
export class AstralMcpServer {
  private readonly store: HostedUnitStore;
  private readonly assetStore: AssetStore;
  private readonly siteStore: SiteStore;
  private readonly publicStore: PublicStore;
  private readonly graphEditor: GraphEditor;
  private readonly authToken?: string;

  constructor(options: AstralMcpServerOptions = {}) {
    this.store = options.store ?? new HostedUnitStore();
    this.assetStore = options.assetStore ?? new AssetStore(this.store);
    this.siteStore = options.siteStore ?? new SiteStore(this.store);
    this.publicStore = options.publicStore ?? new PublicStore();
    this.graphEditor =
      options.graphEditor ?? new GraphEditor(this.store, { authToken: options.authToken });
    this.authToken = options.authToken;
  }

  /** §5.9 — the 13 provisional MCP tools (no carve-outs). */
  listTools(): string[] {
    return [...MCP_TOOLS];
  }

  /** §5.9 — dispatch an MCP tool call, returning the raw tool result. */
  callTool(name: string, args: Record<string, unknown> = {}): unknown {
    if (GUI_ONLY_SECURITY_CONFIG_TOOLS.includes(name)) {
      throw new McpToolNotAvailableError();
    }
    const spec = TOOL_ARG_SPECS[name];
    if (spec) {
      validateArgs(args, spec);
    }
    switch (name) {
      case 'astral_list_units':
        return this.store.list();
      case 'astral_get_unit':
        return this.store.get(args.unit_id as string);
      case 'astral_publish_unit':
        return this.store.publish(args.unit_id as string);
      case 'astral_unpublish_unit':
        return this.store.unpublish(args.unit_id as string);
      case 'astral_delete_unit':
        return this.store.delete(args.unit_id as string);
      case 'astral_update_metadata':
        return this.store.updateMetadata(args.unit_id as string, {
          slug: args.slug as string | undefined,
          title: args.title as string | undefined,
        });
      case 'astral_push_graph':
        return this.pushGraph(args);
      case 'astral_upload_asset':
        return this.assetStore.uploadAsset(
          args.unit_id as string,
          args.asset_path as string,
          args.content as string,
          { contentType: args.content_type as string | undefined },
        );
      case 'astral_list_assets':
        return this.assetStore.listAssets(args.unit_id as string);
      case 'astral_set_site_config':
        return this.siteStore.setConfig(args.config as SiteConfig);
      case 'astral_get_site_config':
        return this.siteStore.getConfig();
      case 'astral_edit_graph':
        assertGraphObject(args.graph);
        return this.graphEditor.editGraph(
          args.unit_id as string,
          args.graph as ProvidentGraph,
        ).unit;
      case 'astral_get_public_status':
        return this.publicStore.getPublicStatus();
      default:
        throw new UnknownMcpToolError();
    }
  }

  /** §5.2 — push a graph through the store ingestion, returning the unit. */
  private pushGraph(args: Record<string, unknown>): HostedUnit {
    // H1 (§7.12) — validate the graph is a non-null object BEFORE hashing so a
    // missing `graph` arg yields a typed `MalformedGraphError`, not a raw
    // `TypeError` from `hashGraph(undefined)`.
    assertGraphObject(args.graph);
    const graph = args.graph as ProvidentGraph;
    const contentHash =
      args.content_hash !== undefined
        ? (args.content_hash as string)
        : hashGraph(graph);
    const req: PushRequest = {
      schemaVersion: (args.schema_version as string) ?? 'provident-graph/1',
      unitId: args.unit_id as string,
      graph,
      state: (args.state as 'PUBLISHED' | 'DRAFT') ?? 'DRAFT',
      contentHash,
      revision: args.revision as number,
      slug: args.slug as string | undefined,
      title: args.title as string | undefined,
      visibility: args.visibility as 'public' | 'authenticated' | undefined,
      sourceTool: args.source_tool as string,
      authToken: this.authToken,
    };
    return this.store.push(req).unit;
  }
}

/** A required-arg type constraint for the per-tool schema (H3). */
type ArgType = 'string' | 'number' | 'plain-object';

/** A single required/optional argument spec. */
interface ArgSpec {
  required?: boolean;
  type?: ArgType;
}

/** True for a non-null, non-array object (a "plain" object). */
function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/**
 * H3 (§5.9) — validate a tool's required/typed args before dispatch. A missing
 * or misnamed required arg (e.g. `unitId` instead of `unit_id`) throws a clear
 * `McpArgumentError` instead of surfacing a misleading domain error.
 */
function validateArgs(args: Record<string, unknown>, spec: Record<string, ArgSpec>): void {
  for (const [name, s] of Object.entries(spec)) {
    const v = args[name];
    if (s.required && v === undefined) {
      throw new McpArgumentError(`Missing required argument "${name}"`);
    }
    if (v === undefined) continue;
    if (s.type === 'string' && typeof v !== 'string') {
      throw new McpArgumentError(`Argument "${name}" must be a string`);
    }
    if (s.type === 'number' && typeof v !== 'number') {
      throw new McpArgumentError(`Argument "${name}" must be a number`);
    }
    if (s.type === 'plain-object' && !isPlainObject(v)) {
      throw new McpArgumentError(`Argument "${name}" must be a plain object`);
    }
  }
}

/**
 * H1 (§7.12) — assert a graph arg is a non-null object before hashing. The
 * store performs the deeper nodes/edges shape validation; this only guards the
 * hashing step against a missing/non-object graph.
 */
function assertGraphObject(graph: unknown): asserts graph is ProvidentGraph {
  if (!isPlainObject(graph)) {
    throw new MalformedGraphError();
  }
}

const UNIT_ID: ArgSpec = { required: true, type: 'string' };

/** Per-tool required/typed argument schemas (H3, §5.9). */
const TOOL_ARG_SPECS: Record<string, Record<string, ArgSpec>> = {
  astral_get_unit: { unit_id: UNIT_ID },
  astral_publish_unit: { unit_id: UNIT_ID },
  astral_unpublish_unit: { unit_id: UNIT_ID },
  astral_delete_unit: { unit_id: UNIT_ID },
  astral_update_metadata: { unit_id: UNIT_ID, title: { type: 'string' } },
  astral_push_graph: {
    unit_id: UNIT_ID,
    revision: { required: true, type: 'number' },
    source_tool: { required: true, type: 'string' },
    title: { type: 'string' },
    content_hash: { type: 'string' },
    state: { type: 'string' },
  },
  // asset_path/content are presence-required only: the asset store already
  // validates their types and throws a typed `InvalidAssetError` (pinned by
  // unit-d-mcp tests), so a missing arg yields McpArgumentError here while a
  // non-string value keeps its existing InvalidAssetError.
  astral_upload_asset: {
    unit_id: UNIT_ID,
    asset_path: { required: true },
    content: { required: true },
  },
  astral_list_assets: { unit_id: UNIT_ID },
  astral_set_site_config: { config: { required: true, type: 'plain-object' } },
  astral_edit_graph: { unit_id: UNIT_ID },
};
