import { describe, it, expect } from 'vitest';
import {
  ToolExposureMetadata,
  validateToolExposureMetadata,
  resolveToolExposureDefaults,
  filterMcpExposedTools,
  resolveMcpDirectCall,
  ToolMetadataMalformedError,
  ToolExposureConflictError,
  UnknownMcpToolError,
} from '../src/reference/exposure';

/**
 * Unit J — Tool exposure metadata (`src/reference/exposure.ts`).
 *
 * Contract refs: astral-revision-unit-contracts.md Unit J; astral-mvp-design
 * §5.9/§7.8; astral.md §4.5/§6.7; review AR-02/AR-11.
 *
 * Covers:
 *  - canonical metadata shape (schemaVersion 1, toolName, mcpExposed, guiOnly,
 *    adminOnly, optional fields);
 *  - legacy defaults mcpExposed:true/guiOnly:false/adminOnly:false when
 *    metadata is absent;
 *  - malformed/missing/extra/typed fields -> ToolMetadataMalformedError with
 *    reason 'tool-metadata-malformed';
 *  - contradictory mcpExposed:true + guiOnly:true/adminOnly:true ->
 *    ToolExposureConflictError with reason 'tool-exposure-conflict';
 *  - filterMcpExposedTools omits non-exposed tools without mutating input;
 *  - resolveMcpDirectCall returns exposed metadata and throws the same
 *    non-enumerating UnknownMcpToolError (reason 'tool-unknown') for
 *    hidden/non-exposed and unknown tools.
 */

function metadata(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    schemaVersion: 1,
    toolName: 'astral_list_units',
    mcpExposed: true,
    guiOnly: false,
    adminOnly: false,
    ...overrides,
  };
}

function expectThrows(fn: () => unknown, Ctor: new (...args: any[]) => Error, reason: string): Error {
  let err: unknown;
  try {
    fn();
  } catch (e) {
    err = e;
  }
  expect(err).toBeInstanceOf(Ctor);
  expect((err as any).reason).toBe(reason);
  return err as Error;
}

describe('Unit J — validateToolExposureMetadata', () => {
  it('accepts explicit metadata with the canonical required fields', () => {
    expect(() => validateToolExposureMetadata(metadata())).not.toThrow();
  });

  it('accepts the optional metadata fields', () => {
    expect(() =>
      validateToolExposureMetadata(
        metadata({
          moduleName: 'astral',
          group: 'hosting',
          scope: 'astral:read',
          description: 'List hosted units.',
          inputSchemaRef: '#/components/schemas/astral_list_units',
          invocationSource: 'mcp',
        }),
      ),
    ).not.toThrow();
  });

  it('accepts non-exposed GUI-only and admin-only records (carve-out shape)', () => {
    expect(() =>
      validateToolExposureMetadata(
        metadata({
          toolName: 'astral_set_custom_domain',
          mcpExposed: false,
          guiOnly: true,
          adminOnly: false,
        }),
      ),
    ).not.toThrow();
    expect(() =>
      validateToolExposureMetadata(
        metadata({
          toolName: 'astral_configure_tls',
          mcpExposed: false,
          guiOnly: false,
          adminOnly: true,
        }),
      ),
    ).not.toThrow();
  });

  const malformed: Array<[string, unknown]> = [
    ['null', null],
    ['a string', 'astral_list_units'],
    ['an array', []],
    ['a missing schemaVersion', (() => { const { schemaVersion, ...rest } = metadata(); return rest; })()],
    ['a missing toolName', (() => { const { toolName, ...rest } = metadata(); return rest; })()],
    ['a missing mcpExposed', (() => { const { mcpExposed, ...rest } = metadata(); return rest; })()],
    ['a missing guiOnly', (() => { const { guiOnly, ...rest } = metadata(); return rest; })()],
    ['a missing adminOnly', (() => { const { adminOnly, ...rest } = metadata(); return rest; })()],
    ['schemaVersion !== 1', metadata({ schemaVersion: 2 })],
    ['a string schemaVersion', metadata({ schemaVersion: '1' })],
    ['an empty toolName', metadata({ toolName: '' })],
    ['a non-string toolName', metadata({ toolName: 42 })],
    ['a non-boolean mcpExposed', metadata({ mcpExposed: 'true' })],
    ['a non-boolean guiOnly', metadata({ guiOnly: 0 })],
    ['a non-boolean adminOnly', metadata({ adminOnly: null })],
    ['an extra unknown field', metadata({ surprise: 'extra' })],
    ['a non-string moduleName', metadata({ moduleName: 7 })],
    ['a non-string description', metadata({ description: { text: 'x' } })],
  ];

  for (const [label, input] of malformed) {
    it(`refuses ${label} with tool-metadata-malformed`, () => {
      expectThrows(
        () => validateToolExposureMetadata(input),
        ToolMetadataMalformedError,
        'tool-metadata-malformed',
      );
    });
  }
});

describe('Unit J — exposure conflicts (§5.9 D4-CARVEOUT-SCOPE)', () => {
  it('refuses mcpExposed:true with guiOnly:true as tool-exposure-conflict', () => {
    expectThrows(
      () => validateToolExposureMetadata(metadata({ mcpExposed: true, guiOnly: true })),
      ToolExposureConflictError,
      'tool-exposure-conflict',
    );
  });

  it('refuses mcpExposed:true with adminOnly:true as tool-exposure-conflict', () => {
    expectThrows(
      () => validateToolExposureMetadata(metadata({ mcpExposed: true, adminOnly: true })),
      ToolExposureConflictError,
      'tool-exposure-conflict',
    );
  });

  it('refuses a conflicting record through resolveToolExposureDefaults', () => {
    expectThrows(
      () =>
        resolveToolExposureDefaults(
          metadata({ mcpExposed: true, guiOnly: true }),
          'astral_list_units',
        ),
      ToolExposureConflictError,
      'tool-exposure-conflict',
    );
  });
});

describe('Unit J — resolveToolExposureDefaults', () => {
  it('applies legacy defaults true/false/false when metadata is absent', () => {
    const resolved = resolveToolExposureDefaults(undefined, 'astral_list_units');
    expect(resolved).toMatchObject({
      schemaVersion: 1,
      toolName: 'astral_list_units',
      mcpExposed: true,
      guiOnly: false,
      adminOnly: false,
    });
  });

  it('preserves explicit metadata when present', () => {
    const resolved = resolveToolExposureDefaults(
      metadata({
        toolName: 'astral_set_custom_domain',
        mcpExposed: false,
        guiOnly: true,
        adminOnly: false,
      }),
      'astral_set_custom_domain',
    );
    expect(resolved).toMatchObject({
      toolName: 'astral_set_custom_domain',
      mcpExposed: false,
      guiOnly: true,
      adminOnly: false,
    });
  });

  it('carries the module name argument onto the resolved record', () => {
    const resolved = resolveToolExposureDefaults(undefined, 'astral_list_units', 'astral');
    expect(resolved.moduleName).toBe('astral');
  });

  it('refuses malformed explicit metadata as tool-metadata-malformed', () => {
    expectThrows(
      () => resolveToolExposureDefaults({ toolName: 'x' }, 'x'),
      ToolMetadataMalformedError,
      'tool-metadata-malformed',
    );
  });
});

describe('Unit J — filterMcpExposedTools', () => {
  const tools = [
    metadata({ toolName: 'astral_list_units' }) as unknown as ToolExposureMetadata,
    metadata({
      toolName: 'astral_set_custom_domain',
      mcpExposed: false,
      guiOnly: true,
    }) as unknown as ToolExposureMetadata,
    metadata({ toolName: 'astral_get_public_status' }) as unknown as ToolExposureMetadata,
    metadata({
      toolName: 'astral_configure_tls',
      mcpExposed: false,
      adminOnly: true,
    }) as unknown as ToolExposureMetadata,
  ];

  it('omits non-exposed tools and keeps exposed tools', () => {
    const filtered = filterMcpExposedTools(tools);
    expect(filtered.map((t) => t.toolName)).toEqual([
      'astral_list_units',
      'astral_get_public_status',
    ]);
  });

  it('does not mutate or drop entries from the input list', () => {
    const snapshot = tools.map((t) => ({ ...t }));
    filterMcpExposedTools(tools);
    expect(tools).toEqual(snapshot);
    expect(tools).toHaveLength(4);
  });
});

describe('Unit J — resolveMcpDirectCall', () => {
  const tools = [
    metadata({ toolName: 'astral_list_units' }) as unknown as ToolExposureMetadata,
    metadata({
      toolName: 'astral_set_custom_domain',
      mcpExposed: false,
      guiOnly: true,
    }) as unknown as ToolExposureMetadata,
    metadata({
      toolName: 'astral_configure_bridge',
      mcpExposed: false,
      adminOnly: true,
    }) as unknown as ToolExposureMetadata,
  ];

  it('returns metadata for a listed MCP-exposed tool', () => {
    const resolved = resolveMcpDirectCall(tools, 'astral_list_units');
    expect(resolved.toolName).toBe('astral_list_units');
  });

  it('refuses a non-exposed tool with non-enumerating tool-unknown', () => {
    const err = expectThrows(
      () => resolveMcpDirectCall(tools, 'astral_set_custom_domain'),
      UnknownMcpToolError,
      'tool-unknown',
    );
    expect(err.message).not.toMatch(/not available via MCP/i);
  });

  it('refuses an unknown tool with tool-unknown', () => {
    expectThrows(
      () => resolveMcpDirectCall(tools, 'astral_edit_graph'),
      UnknownMcpToolError,
      'tool-unknown',
    );
  });

  it('uses an identical error message for hidden and unknown tools (no existence leak)', () => {
    const hidden = expectThrows(
      () => resolveMcpDirectCall(tools, 'astral_configure_bridge'),
      UnknownMcpToolError,
      'tool-unknown',
    );
    const unknown = expectThrows(
      () => resolveMcpDirectCall(tools, 'astral_does_not_exist'),
      UnknownMcpToolError,
      'tool-unknown',
    );
    expect(hidden.message).toBe(unknown.message);
    expect(hidden.name).toBe(unknown.name);
  });
});
