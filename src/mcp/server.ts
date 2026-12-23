/**
 * Astral — Unit J unified provisional 15-tool MCP surface (§5.9/§7.8, AR-02).
 *
 * Exposes exactly the 15 provisional tools, filtered via tool exposure
 * metadata. Security-configuration tools are metadata-only GUI-only entries:
 * omitted from `tools/list` and direct calls return the same non-enumerating
 * `tool-unknown` error as an unknown tool. `astral_edit_graph` is removed (the
 * editor domain/HTTP route remains).
 */
import { AssetStore, AssetContent } from '../domain/assets';
import { GraphEditor, hashGraph } from '../domain/editor';
import { ScopedCredentialVerifier, ScopedCredential } from '../reference/credentials';
import {
  BridgeStatus,
  AstralBridgeService,
  BridgeReferencePort,
  validateBridgeTarget,
  type BridgeTarget,
} from '../reference/bridge';
import {
  ToolExposureMetadata,
  UnknownMcpToolError,
  filterMcpExposedTools,
  resolveToolExposureDefaults,
  validateToolExposureMetadata,
} from '../reference/exposure';
import { PresentationStore } from '../domain/presentation';
import { PublicStore } from '../domain/public';
import { SiteStore, SiteConfig } from '../domain/site';
import { HostedUnitStore } from '../domain/store';
import {
  HostedUnit,
  MalformedGraphError,
  ProvidentGraph,
  PushRequest,
} from '../domain/types';

export { UnknownMcpToolError } from '../reference/exposure';

/** Kept for backwards-compatibility imports; no longer thrown. */
export class McpToolNotAvailableError extends Error {
  constructor(message = 'Tool not available via MCP') {
    super(message);
    this.name = 'McpToolNotAvailableError';
  }
}

/** Thrown when an MCP call supplies a missing, misnamed, or type-invalid arg. */
export class McpArgumentError extends Error {
  constructor(message = 'Invalid MCP argument') {
    super(message);
    this.name = 'McpArgumentError';
  }
}

/** The exact 15 provisional MCP tools (AR-02). */
export const MCP_15_TOOLS: readonly string[] = [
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

const SECURITY_CONFIG_TOOLS: readonly string[] = [
  'astral_set_custom_domain',
  'astral_configure_tls',
  'astral_configure_bridge',
  'astral_configure_offline_cache',
];

function builtInExposureMetadata(): ToolExposureMetadata[] {
  const exposed: ToolExposureMetadata[] = MCP_15_TOOLS.map((toolName) => ({
    schemaVersion: 1,
    toolName,
    mcpExposed: true,
    guiOnly: false,
    adminOnly: false,
    moduleName: 'astral',
  }));
  const hidden: ToolExposureMetadata[] = SECURITY_CONFIG_TOOLS.map((toolName) => ({
    schemaVersion: 1,
    toolName,
    mcpExposed: false,
    guiOnly: true,
    adminOnly: false,
    moduleName: 'astral',
    group: 'security-config',
  }));
  return [...exposed, ...hidden];
}

export interface McpBridgeService {
  getStatus(target?: BridgeTarget): BridgeStatus;
}

export interface AstralMcpServerOptions {
  store?: HostedUnitStore;
  assetStore?: AssetStore;
  siteStore?: SiteStore;
  publicStore?: PublicStore;
  presentationStore?: PresentationStore;
  bridgeService?: McpBridgeService;
  graphEditor?: GraphEditor;
  authToken?: string;
  authorizedCredentials?: ScopedCredential[];
  credentialVerifier?: ScopedCredentialVerifier;
  toolMetadata?: unknown[];
}

/** The MCP server wrapping the domain stores (§5.9/§4.5). */
export class AstralMcpServer {
  private readonly store: HostedUnitStore;
  private readonly assetStore: AssetStore;
  private readonly siteStore: SiteStore;
  private readonly publicStore: PublicStore;
  private readonly presentationStore: PresentationStore;
  private readonly bridgeService: McpBridgeService;
  private readonly graphEditor: GraphEditor;
  private readonly authToken?: string;
  private readonly toolMetadata: Map<string, ToolExposureMetadata>;
  private readonly exposedTools: string[];

  constructor(options: AstralMcpServerOptions = {}) {
    this.store = options.store ?? new HostedUnitStore();
    this.assetStore = options.assetStore ?? new AssetStore(this.store);
    this.siteStore = options.siteStore ?? new SiteStore(this.store);
    this.publicStore = options.publicStore ?? new PublicStore();
    this.presentationStore = options.presentationStore ?? new PresentationStore(this.store);
    this.bridgeService =
      options.bridgeService ??
      new AstralBridgeService(
        new BridgeReferencePort({
          bridgeId: 'astral-bridge',
          targets: [{ targetId: 'astral', kind: 'provident-app' }],
        }),
      );
    this.graphEditor =
      options.graphEditor ?? new GraphEditor(this.store, { authToken: options.authToken });
    this.authToken = options.authToken;

    const metadataList = builtInExposureMetadata();
    const byName = new Map(metadataList.map((m) => [m.toolName, m]));
    for (const entry of options.toolMetadata ?? []) {
      const validated = validateToolExposureMetadata(entry);
      byName.set(validated.toolName, validated);
    }
    for (const record of byName.values()) {
      resolveToolExposureDefaults(record, record.toolName);
    }
    this.toolMetadata = byName;
    this.exposedTools = filterMcpExposedTools([...byName.values()]).map((t) => t.toolName);
  }

  /** §5.9 — the exposed MCP tools after exposure-metadata filtering. */
  listTools(): string[] {
    return [...this.exposedTools];
  }

  /** §5.9 — dispatch an MCP tool call, returning the raw tool result. */
  callTool(name: string, args: Record<string, unknown> = {}): unknown {
    if (!this.exposedTools.includes(name)) {
      throw new UnknownMcpToolError();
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
          visibility: args.visibility as 'public' | 'authenticated' | undefined,
        });
      case 'astral_set_public_presentation': {
        const unitId = args.unit_id as string;
        this.store.get(unitId);
        this.presentationStore.setPresentation(
          unitId,
          args.presentation as Record<string, unknown>,
        );
        return this.store.get(unitId);
      }
      case 'astral_get_public_presentation': {
        const unitId = args.unit_id as string;
        this.store.get(unitId);
        return this.presentationStore.getPresentation(unitId);
      }
      case 'astral_push_graph':
        return this.pushGraph(args);
      case 'astral_upload_asset':
        return this.assetStore.uploadAsset(
          args.unit_id as string,
          args.asset_path as string,
          args.content as AssetContent,
          {
            contentType: args.content_type as string | undefined,
            expectedVersion: args.expected_version as number | undefined,
          },
        );
      case 'astral_list_assets':
        return this.assetStore.listAssets(args.unit_id as string);
      case 'astral_set_site_config':
        return this.siteStore.setConfig(args.config as SiteConfig);
      case 'astral_get_site_config':
        return this.siteStore.getConfig();
      case 'astral_get_public_status':
        return this.publicStore.getPublicStatus();
      case 'astral_bridge_status': {
        const target =
          args.target !== undefined
            ? validateBridgeTarget(args.target)
            : undefined;
        return this.bridgeService.getStatus(target);
      }
      default:
        throw new UnknownMcpToolError();
    }
  }

  /** §5.2 — push a graph through the store ingestion, returning the unit. */
  private pushGraph(args: Record<string, unknown>): HostedUnit {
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

type ArgType = 'string' | 'number' | 'plain-object';

interface ArgSpec {
  required?: boolean;
  type?: ArgType;
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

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

function assertGraphObject(graph: unknown): asserts graph is ProvidentGraph {
  if (!isPlainObject(graph)) {
    throw new MalformedGraphError();
  }
}

const UNIT_ID: ArgSpec = { required: true, type: 'string' };

const TOOL_ARG_SPECS: Record<string, Record<string, ArgSpec>> = {
  astral_get_unit: { unit_id: UNIT_ID },
  astral_publish_unit: { unit_id: UNIT_ID },
  astral_unpublish_unit: { unit_id: UNIT_ID },
  astral_delete_unit: { unit_id: UNIT_ID },
  astral_update_metadata: {
    unit_id: UNIT_ID,
    title: { type: 'string' },
    slug: { type: 'string' },
    visibility: { type: 'string' },
  },
  astral_set_public_presentation: {
    unit_id: UNIT_ID,
    presentation: { required: true, type: 'plain-object' },
  },
  astral_get_public_presentation: { unit_id: UNIT_ID },
  astral_push_graph: {
    unit_id: UNIT_ID,
    revision: { required: true, type: 'number' },
    source_tool: { required: true, type: 'string' },
    title: { type: 'string' },
    slug: { type: 'string' },
    content_hash: { type: 'string' },
    state: { type: 'string' },
  },
  astral_upload_asset: {
    unit_id: UNIT_ID,
    asset_path: { required: true },
    content: { required: true },
  },
  astral_list_assets: { unit_id: UNIT_ID },
  astral_set_site_config: { config: { required: true, type: 'plain-object' } },
};
