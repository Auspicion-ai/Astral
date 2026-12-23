/**
 * Astral — tool exposure metadata + MCP filtering (Unit J / AR-02 / D-AST-10).
 *
 * Security-configuration tools are metadata-only GUI-only entries; they are
 * omitted from `tools/list`, and direct calls return the same non-enumerating
 * `tool-unknown` error as an unknown tool.
 */
export class ToolMetadataMalformedError extends Error {
  readonly reason = 'tool-metadata-malformed';
  constructor(message = 'Malformed tool exposure metadata') {
    super(message);
    this.name = 'ToolMetadataMalformedError';
  }
}

export class ToolExposureConflictError extends Error {
  readonly reason = 'tool-exposure-conflict';
  constructor(message = 'Contradictory tool exposure metadata') {
    super(message);
    this.name = 'ToolExposureConflictError';
  }
}

export class UnknownMcpToolError extends Error {
  readonly reason = 'tool-unknown';
  constructor(message = 'Unknown MCP tool') {
    super(message);
    this.name = 'UnknownMcpToolError';
  }
}

export interface ToolExposureMetadata {
  schemaVersion: 1;
  toolName: string;
  mcpExposed: boolean;
  guiOnly: boolean;
  adminOnly: boolean;
  moduleName?: string;
  group?: string;
  scope?: string;
  description?: string;
  inputSchemaRef?: string;
  invocationSource?: string;
}

const REQUIRED_FIELDS = ['schemaVersion', 'toolName', 'mcpExposed', 'guiOnly', 'adminOnly'];
const OPTIONAL_STRING_FIELDS = [
  'moduleName',
  'group',
  'scope',
  'description',
  'inputSchemaRef',
  'invocationSource',
];
const ALLOWED_FIELDS = new Set([...REQUIRED_FIELDS, ...OPTIONAL_STRING_FIELDS]);

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

export function validateToolExposureMetadata(input: unknown): ToolExposureMetadata {
  if (!isPlainObject(input)) {
    throw new ToolMetadataMalformedError();
  }
  for (const key of Object.keys(input)) {
    if (!ALLOWED_FIELDS.has(key)) {
      throw new ToolMetadataMalformedError();
    }
  }
  if (
    input.schemaVersion !== 1 ||
    typeof input.toolName !== 'string' ||
    input.toolName.length === 0 ||
    typeof input.mcpExposed !== 'boolean' ||
    typeof input.guiOnly !== 'boolean' ||
    typeof input.adminOnly !== 'boolean'
  ) {
    throw new ToolMetadataMalformedError();
  }
  for (const key of OPTIONAL_STRING_FIELDS) {
    if (input[key] !== undefined && typeof input[key] !== 'string') {
      throw new ToolMetadataMalformedError();
    }
  }
  if (input.mcpExposed && (input.guiOnly || input.adminOnly)) {
    throw new ToolExposureConflictError();
  }
  const out: ToolExposureMetadata = {
    schemaVersion: 1,
    toolName: input.toolName,
    mcpExposed: input.mcpExposed,
    guiOnly: input.guiOnly,
    adminOnly: input.adminOnly,
  };
  for (const key of OPTIONAL_STRING_FIELDS) {
    if (input[key] !== undefined) {
      (out as unknown as Record<string, unknown>)[key] = input[key];
    }
  }
  return out;
}

export function resolveToolExposureDefaults(
  metadata: unknown,
  toolName: string,
  moduleName?: string,
): ToolExposureMetadata {
  if (metadata === undefined) {
    const out: ToolExposureMetadata = {
      schemaVersion: 1,
      toolName,
      mcpExposed: true,
      guiOnly: false,
      adminOnly: false,
    };
    if (moduleName !== undefined) out.moduleName = moduleName;
    return out;
  }
  const validated = validateToolExposureMetadata(metadata);
  if (moduleName !== undefined && validated.moduleName === undefined) {
    validated.moduleName = moduleName;
  }
  return validated;
}

export function filterMcpExposedTools(
  tools: readonly ToolExposureMetadata[],
): ToolExposureMetadata[] {
  return tools
    .filter((tool) => {
      const resolved = resolveToolExposureDefaults(tool, tool.toolName);
      return resolved.mcpExposed;
    })
    .map((tool) => ({ ...tool }));
}

export function resolveMcpDirectCall(
  tools: readonly ToolExposureMetadata[],
  toolName: string,
): ToolExposureMetadata {
  const found = tools.find((tool) => tool.toolName === toolName);
  if (!found) {
    throw new UnknownMcpToolError();
  }
  const resolved = resolveToolExposureDefaults(found, toolName);
  if (!resolved.mcpExposed) {
    throw new UnknownMcpToolError();
  }
  return resolved;
}
