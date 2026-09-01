import { describe, it, expect } from 'vitest';
import {
  AstralMcpServer,
  McpToolNotAvailableError,
  UnknownMcpToolError,
} from '../src/mcp/server';
import { AssetStore, AssetPathTraversalError, InvalidAssetError } from '../src/domain/assets';
import { GraphEditor } from '../src/domain/editor';
import { PublicStore } from '../src/domain/public';
import { SiteStore } from '../src/domain/site';
import { HostedUnitStore } from '../src/domain/store';
import {
  DeletedUnitPushError,
  DuplicateSlugError,
  InvalidStateTransitionError,
  MalformedGraphError,
  MalformedPushError,
  StalePushError,
  UnauthorizedPushError,
  UnitNotFoundError,
  UnsupportedSchemaVersionError,
} from '../src/domain/types';
import { AUTH_TOKEN, makeGraph, makeStore } from './helpers';

/**
 * Unit D — §5.9 MCP surface (D4 parity) + §7.8 security-configuration carve-out.
 *
 * The `AstralMcpServer` wraps the existing Unit A/B/C domain stores
 * (`HostedUnitStore`, `AssetStore`, `SiteStore`, `GraphEditor`, `PublicStore`)
 * and exposes the 13 provisional MCP tools. The 3 GUI-only security-config
 * carve-outs (`astral_set_custom_domain`, `astral_configure_tls`,
 * `astral_configure_bridge`) have NO MCP tool and fail with a "not available via
 * MCP" error (§7.8).
 *
 * These tests import from `src/mcp/server`, which does not exist yet — that is
 * the intended red state. The Implementer must create `src/mcp/server.ts` to
 * satisfy the API these tests reference.
 *
 * State machine / happy-path states covered per tool:
 *   - list_units: empty store; non-DELETED units ordered by revision asc,
 *     tie-broken by unit id asc (GAP-4).
 *   - get_unit: existing unit.
 *   - publish_unit: DRAFT→PUBLISHED, UNPUBLISHED→PUBLISHED, PUBLISHED→no-op.
 *   - unpublish_unit: PUBLISHED→UNPUBLISHED, DRAFT→no-op, UNPUBLISHED→no-op.
 *   - delete_unit: DRAFT→DELETED, PUBLISHED→DELETED, UNPUBLISHED→DELETED,
 *     DELETED→no-op.
 *   - update_metadata: title only, slug only, both.
 *   - push_graph: create DRAFT, create PUBLISHED (honored state), idempotent
 *     no-op (same content hash, revision advances), update (different content
 *     hash, higher revision).
 *   - upload_asset: upload returns the Asset.
 *   - list_assets: empty list; populated list.
 *   - set/get_site_config: default empty; after set.
 *   - edit_graph: create new unit; update existing unit.
 *   - get_public_status: unavailable (nothing configured); available (domain+TLS).
 *
 * Fail-states covered:
 *   - §7.1  unsupported schema version (push)
 *   - §7.2  unauthorized push (server without an auth token)
 *   - §7.3  stale push revision
 *   - §7.6  asset path-traversal (`..`, absolute path)
 *   - §7.8  security-config tools are not available via MCP
 *   - §7.9  duplicate slug (publish, update_metadata)
 *   - §7.10 invalid state transition (publish a DELETED unit)
 *   - §7.11 push/edit to a DELETED unit id
 *   - §7.12 malformed graph payload (push, edit)
 *   - §7.13 unknown unit id (get/publish/unpublish/delete/update_metadata/
 *          upload_asset/list_assets)
 *   - §7.14 TLS/domain status unavailable reported read-only
 *   - derived: invalid slug (contains "/") on update_metadata
 *   - derived: invalid asset content type / non-string content
 *   - derived: unknown MCP tool name
 */

/** Build an MCP server over a fresh store pre-authorized for AUTH_TOKEN. */
function makeMcp(options?: {
  store?: HostedUnitStore;
  assetStore?: AssetStore;
  siteStore?: SiteStore;
  publicStore?: PublicStore;
  graphEditor?: GraphEditor;
  authToken?: string;
}): AstralMcpServer {
  const store = options?.store ?? makeStore();
  const assetStore = options?.assetStore ?? new AssetStore(store);
  const siteStore = options?.siteStore ?? new SiteStore(store);
  const publicStore = options?.publicStore ?? new PublicStore();
  const graphEditor =
    options?.graphEditor ??
    new GraphEditor(store, { authToken: options?.authToken ?? AUTH_TOKEN });
  return new AstralMcpServer({
    store,
    assetStore,
    siteStore,
    publicStore,
    graphEditor,
    authToken: options?.authToken ?? AUTH_TOKEN,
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

describe('AstralMcpServer — listTools (§5.9)', () => {
  it('exposes exactly the 13 provisional MCP tools', () => {
    const mcp = makeMcp();
    const tools = mcp.listTools();
    expect(tools).toContain('astral_list_units');
    expect(tools).toContain('astral_get_unit');
    expect(tools).toContain('astral_publish_unit');
    expect(tools).toContain('astral_unpublish_unit');
    expect(tools).toContain('astral_delete_unit');
    expect(tools).toContain('astral_update_metadata');
    expect(tools).toContain('astral_push_graph');
    expect(tools).toContain('astral_upload_asset');
    expect(tools).toContain('astral_list_assets');
    expect(tools).toContain('astral_set_site_config');
    expect(tools).toContain('astral_get_site_config');
    expect(tools).toContain('astral_edit_graph');
    expect(tools).toContain('astral_get_public_status');
    expect(tools).toHaveLength(13);
  });

  it('does not expose the 3 GUI-only security-config carve-outs (§7.8)', () => {
    const mcp = makeMcp();
    const tools = mcp.listTools();
    expect(tools).not.toContain('astral_set_custom_domain');
    expect(tools).not.toContain('astral_configure_tls');
    expect(tools).not.toContain('astral_configure_bridge');
  });
});

describe('AstralMcpServer — astral_list_units (§5.3)', () => {
  it('returns an empty list for an empty store', () => {
    const mcp = makeMcp();
    expect(mcp.callTool('astral_list_units', {})).toEqual([]);
  });

  it('returns non-DELETED units ordered by revision asc, tie-broken by unit id asc', () => {
    const store = makeStore();
    store.push({
      schemaVersion: 'provident-graph/1',
      unitId: 'b',
      graph: makeGraph(),
      state: 'DRAFT',
      contentHash: 'h-b',
      revision: 2,
      sourceTool: 'astrographer',
      authToken: AUTH_TOKEN,
    });
    store.push({
      schemaVersion: 'provident-graph/1',
      unitId: 'a',
      graph: makeGraph(),
      state: 'DRAFT',
      contentHash: 'h-a',
      revision: 2,
      sourceTool: 'astrographer',
      authToken: AUTH_TOKEN,
    });
    store.push({
      schemaVersion: 'provident-graph/1',
      unitId: 'c',
      graph: makeGraph(),
      state: 'DRAFT',
      contentHash: 'h-c',
      revision: 1,
      sourceTool: 'astrographer',
      authToken: AUTH_TOKEN,
    });
    store.delete('c');
    const mcp = makeMcp({ store });
    const units = mcp.callTool('astral_list_units', {}) as Array<{ unitId: string }>;
    expect(units.map((u) => u.unitId)).toEqual(['a', 'b']);
  });
});

describe('AstralMcpServer — astral_get_unit (§5.3)', () => {
  it('returns an existing unit by id', () => {
    const store = makeStore();
    seedUnit(store);
    const mcp = makeMcp({ store });
    const unit = mcp.callTool('astral_get_unit', { unit_id: 'seed-1' }) as {
      unitId: string;
    };
    expect(unit.unitId).toBe('seed-1');
  });

  it('throws UnitNotFoundError for an unknown id (§7.13)', () => {
    const mcp = makeMcp();
    expect(() => mcp.callTool('astral_get_unit', { unit_id: 'nope' })).toThrow(
      UnitNotFoundError,
    );
  });

  it('throws UnitNotFoundError for a DELETED unit (§7.13)', () => {
    const store = makeStore();
    seedUnit(store);
    store.delete('seed-1');
    const mcp = makeMcp({ store });
    expect(() => mcp.callTool('astral_get_unit', { unit_id: 'seed-1' })).toThrow(
      UnitNotFoundError,
    );
  });
});

describe('AstralMcpServer — astral_publish_unit (§5.3)', () => {
  it('publishes a DRAFT unit', () => {
    const store = makeStore();
    seedUnit(store);
    const mcp = makeMcp({ store });
    const unit = mcp.callTool('astral_publish_unit', { unit_id: 'seed-1' }) as {
      state: string;
    };
    expect(unit.state).toBe('PUBLISHED');
  });

  it('publishes an UNPUBLISHED unit', () => {
    const store = makeStore();
    seedUnit(store);
    store.publish('seed-1');
    store.unpublish('seed-1');
    const mcp = makeMcp({ store });
    const unit = mcp.callTool('astral_publish_unit', { unit_id: 'seed-1' }) as {
      state: string;
    };
    expect(unit.state).toBe('PUBLISHED');
  });

  it('is a no-op success on an already-PUBLISHED unit', () => {
    const store = makeStore();
    seedUnit(store);
    store.publish('seed-1');
    const mcp = makeMcp({ store });
    const unit = mcp.callTool('astral_publish_unit', { unit_id: 'seed-1' }) as {
      state: string;
    };
    expect(unit.state).toBe('PUBLISHED');
  });

  it('throws UnitNotFoundError for an unknown id (§7.13)', () => {
    const mcp = makeMcp();
    expect(() => mcp.callTool('astral_publish_unit', { unit_id: 'nope' })).toThrow(
      UnitNotFoundError,
    );
  });

  it('throws DuplicateSlugError when the slug is taken (§7.9)', () => {
    const store = makeStore();
    seedUnit(store, { unitId: 'seed-1', slug: 'shared' });
    store.publish('seed-1'); // seed-1 is now PUBLISHED with slug 'shared'
    // seed-2 is DRAFT with the same slug as the PUBLISHED seed-1 — a DRAFT push
    // does not check slug availability (slug uniqueness is enforced on
    // publish/updateMetadata, §5.3), so this seed succeeds. Publishing seed-2
    // would create a duplicate slug.
    seedUnit(store, { unitId: 'seed-2', slug: 'shared' });
    const mcp = makeMcp({ store });
    expect(() => mcp.callTool('astral_publish_unit', { unit_id: 'seed-2' })).toThrow(
      DuplicateSlugError,
    );
  });

  it('throws InvalidStateTransitionError for a DELETED unit (§7.10)', () => {
    const store = makeStore();
    seedUnit(store);
    store.delete('seed-1');
    const mcp = makeMcp({ store });
    expect(() => mcp.callTool('astral_publish_unit', { unit_id: 'seed-1' })).toThrow(
      InvalidStateTransitionError,
    );
  });
});

describe('AstralMcpServer — astral_unpublish_unit (§5.3)', () => {
  it('unpublishes a PUBLISHED unit', () => {
    const store = makeStore();
    seedUnit(store);
    store.publish('seed-1');
    const mcp = makeMcp({ store });
    const unit = mcp.callTool('astral_unpublish_unit', { unit_id: 'seed-1' }) as {
      state: string;
    };
    expect(unit.state).toBe('UNPUBLISHED');
  });

  it('is a no-op success on a DRAFT unit', () => {
    const store = makeStore();
    seedUnit(store);
    const mcp = makeMcp({ store });
    const unit = mcp.callTool('astral_unpublish_unit', { unit_id: 'seed-1' }) as {
      state: string;
    };
    expect(unit.state).toBe('DRAFT');
  });

  it('is a no-op success on an UNPUBLISHED unit', () => {
    const store = makeStore();
    seedUnit(store);
    store.publish('seed-1');
    store.unpublish('seed-1');
    const mcp = makeMcp({ store });
    const unit = mcp.callTool('astral_unpublish_unit', { unit_id: 'seed-1' }) as {
      state: string;
    };
    expect(unit.state).toBe('UNPUBLISHED');
  });

  it('throws UnitNotFoundError for an unknown id (§7.13)', () => {
    const mcp = makeMcp();
    expect(() => mcp.callTool('astral_unpublish_unit', { unit_id: 'nope' })).toThrow(
      UnitNotFoundError,
    );
  });
});

describe('AstralMcpServer — astral_delete_unit (§5.3)', () => {
  it('deletes a DRAFT unit', () => {
    const store = makeStore();
    seedUnit(store);
    const mcp = makeMcp({ store });
    const unit = mcp.callTool('astral_delete_unit', { unit_id: 'seed-1' }) as {
      state: string;
    };
    expect(unit.state).toBe('DELETED');
  });

  it('deletes a PUBLISHED unit', () => {
    const store = makeStore();
    seedUnit(store);
    store.publish('seed-1');
    const mcp = makeMcp({ store });
    const unit = mcp.callTool('astral_delete_unit', { unit_id: 'seed-1' }) as {
      state: string;
    };
    expect(unit.state).toBe('DELETED');
  });

  it('deletes an UNPUBLISHED unit', () => {
    const store = makeStore();
    seedUnit(store);
    store.publish('seed-1');
    store.unpublish('seed-1');
    const mcp = makeMcp({ store });
    const unit = mcp.callTool('astral_delete_unit', { unit_id: 'seed-1' }) as {
      state: string;
    };
    expect(unit.state).toBe('DELETED');
  });

  it('is a no-op success on a DELETED unit', () => {
    const store = makeStore();
    seedUnit(store);
    store.delete('seed-1');
    const mcp = makeMcp({ store });
    const unit = mcp.callTool('astral_delete_unit', { unit_id: 'seed-1' }) as {
      state: string;
    };
    expect(unit.state).toBe('DELETED');
  });

  it('throws UnitNotFoundError for an unknown id (§7.13)', () => {
    const mcp = makeMcp();
    expect(() => mcp.callTool('astral_delete_unit', { unit_id: 'nope' })).toThrow(
      UnitNotFoundError,
    );
  });
});

describe('AstralMcpServer — astral_update_metadata (§5.3)', () => {
  it('updates the title', () => {
    const store = makeStore();
    seedUnit(store);
    const mcp = makeMcp({ store });
    const unit = mcp.callTool('astral_update_metadata', {
      unit_id: 'seed-1',
      title: 'New Title',
    }) as { title?: string };
    expect(unit.title).toBe('New Title');
  });

  it('updates the slug', () => {
    const store = makeStore();
    seedUnit(store);
    const mcp = makeMcp({ store });
    const unit = mcp.callTool('astral_update_metadata', {
      unit_id: 'seed-1',
      slug: 'new-slug',
    }) as { slug: string };
    expect(unit.slug).toBe('new-slug');
  });

  it('updates both slug and title', () => {
    const store = makeStore();
    seedUnit(store);
    const mcp = makeMcp({ store });
    const unit = mcp.callTool('astral_update_metadata', {
      unit_id: 'seed-1',
      slug: 'new-slug',
      title: 'New Title',
    }) as { slug: string; title?: string };
    expect(unit.slug).toBe('new-slug');
    expect(unit.title).toBe('New Title');
  });

  it('throws UnitNotFoundError for an unknown id (§7.13)', () => {
    const mcp = makeMcp();
    expect(() =>
      mcp.callTool('astral_update_metadata', { unit_id: 'nope', title: 'x' }),
    ).toThrow(UnitNotFoundError);
  });

  it('throws DuplicateSlugError when the new slug is taken (§7.9)', () => {
    const store = makeStore();
    seedUnit(store, { unitId: 'seed-1', slug: 'one' });
    seedUnit(store, { unitId: 'seed-2', slug: 'two' });
    const mcp = makeMcp({ store });
    expect(() =>
      mcp.callTool('astral_update_metadata', { unit_id: 'seed-2', slug: 'one' }),
    ).toThrow(DuplicateSlugError);
  });

  it('throws UnitNotFoundError for a DELETED unit', () => {
    const store = makeStore();
    seedUnit(store);
    store.delete('seed-1');
    const mcp = makeMcp({ store });
    expect(() =>
      mcp.callTool('astral_update_metadata', { unit_id: 'seed-1', title: 'x' }),
    ).toThrow(UnitNotFoundError);
  });

  it('throws MalformedPushError for an invalid slug (contains "/")', () => {
    const store = makeStore();
    seedUnit(store);
    const mcp = makeMcp({ store });
    expect(() =>
      mcp.callTool('astral_update_metadata', { unit_id: 'seed-1', slug: 'a/b' }),
    ).toThrow(MalformedPushError);
  });
});

describe('AstralMcpServer — astral_push_graph (§5.2)', () => {
  it('creates a new DRAFT unit', () => {
    const mcp = makeMcp();
    const unit = mcp.callTool('astral_push_graph', {
      schema_version: 'provident-graph/1',
      unit_id: 'pushed-1',
      graph: makeGraph(),
      revision: 1,
      source_tool: 'astrographer',
    }) as { unitId: string; state: string };
    expect(unit.unitId).toBe('pushed-1');
    expect(unit.state).toBe('DRAFT');
  });

  it('creates a new PUBLISHED unit (honored state, auto-publish)', () => {
    const mcp = makeMcp();
    const unit = mcp.callTool('astral_push_graph', {
      schema_version: 'provident-graph/1',
      unit_id: 'pushed-1',
      graph: makeGraph(),
      revision: 1,
      source_tool: 'astrographer',
      state: 'PUBLISHED',
    }) as { state: string };
    expect(unit.state).toBe('PUBLISHED');
  });

  it('is an idempotent no-op on the same content hash, advancing the revision', () => {
    const mcp = makeMcp();
    const first = mcp.callTool('astral_push_graph', {
      schema_version: 'provident-graph/1',
      unit_id: 'pushed-1',
      graph: makeGraph(),
      revision: 1,
      source_tool: 'astrographer',
    }) as { contentHash: string; revision: number };
    const second = mcp.callTool('astral_push_graph', {
      schema_version: 'provident-graph/1',
      unit_id: 'pushed-1',
      graph: makeGraph(),
      revision: 2,
      source_tool: 'astrographer',
    }) as { contentHash: string; revision: number };
    // Same content hash → no content change, but the higher revision advances.
    expect(second.contentHash).toBe(first.contentHash);
    expect(second.revision).toBe(2);
  });

  it('updates an existing unit on a different content hash with a higher revision', () => {
    const mcp = makeMcp();
    mcp.callTool('astral_push_graph', {
      schema_version: 'provident-graph/1',
      unit_id: 'pushed-1',
      graph: makeGraph(),
      revision: 1,
      source_tool: 'astrographer',
    });
    const updated = mcp.callTool('astral_push_graph', {
      schema_version: 'provident-graph/1',
      unit_id: 'pushed-1',
      graph: makeGraph({ nodes: [{ id: 'n2', type: 'text', content: 'changed' }] }),
      revision: 2,
      source_tool: 'astrographer',
    }) as { revision: number; graph: { nodes: Array<{ id: string }> } };
    expect(updated.revision).toBe(2);
    expect(updated.graph.nodes[0].id).toBe('n2');
  });

  it('throws UnsupportedSchemaVersionError for an unsupported schema version (§7.1)', () => {
    const mcp = makeMcp();
    expect(() =>
      mcp.callTool('astral_push_graph', {
        schema_version: 'provident-graph/2',
        unit_id: 'pushed-1',
        graph: makeGraph(),
        revision: 1,
        source_tool: 'astrographer',
      }),
    ).toThrow(UnsupportedSchemaVersionError);
  });

  it('throws UnauthorizedPushError when the server has no auth token (§7.2)', () => {
    const store = makeStore();
    const mcp = new AstralMcpServer({ store });
    expect(() =>
      mcp.callTool('astral_push_graph', {
        schema_version: 'provident-graph/1',
        unit_id: 'pushed-1',
        graph: makeGraph(),
        revision: 1,
        source_tool: 'astrographer',
      }),
    ).toThrow(UnauthorizedPushError);
  });

  it('throws StalePushError for a stale revision (§7.3)', () => {
    const mcp = makeMcp();
    mcp.callTool('astral_push_graph', {
      schema_version: 'provident-graph/1',
      unit_id: 'pushed-1',
      graph: makeGraph(),
      revision: 2,
      source_tool: 'astrographer',
    });
    expect(() =>
      mcp.callTool('astral_push_graph', {
        schema_version: 'provident-graph/1',
        unit_id: 'pushed-1',
        graph: makeGraph({ nodes: [{ id: 'n2', type: 'text', content: 'changed' }] }),
        revision: 1,
        source_tool: 'astrographer',
      }),
    ).toThrow(StalePushError);
  });

  it('throws DeletedUnitPushError when pushing to a DELETED unit (§7.11)', () => {
    const store = makeStore();
    seedUnit(store);
    store.delete('seed-1');
    const mcp = makeMcp({ store });
    expect(() =>
      mcp.callTool('astral_push_graph', {
        schema_version: 'provident-graph/1',
        unit_id: 'seed-1',
        graph: makeGraph(),
        revision: 2,
        source_tool: 'astrographer',
      }),
    ).toThrow(DeletedUnitPushError);
  });

  it('throws MalformedGraphError for a malformed graph (§7.12)', () => {
    const mcp = makeMcp();
    expect(() =>
      mcp.callTool('astral_push_graph', {
        schema_version: 'provident-graph/1',
        unit_id: 'pushed-1',
        graph: { nodes: 'not-an-array', edges: [] },
        revision: 1,
        source_tool: 'astrographer',
      }),
    ).toThrow(MalformedGraphError);
  });
});

describe('AstralMcpServer — astral_upload_asset (§5.6)', () => {
  it('uploads an asset and returns it', () => {
    const store = makeStore();
    seedUnit(store);
    const mcp = makeMcp({ store });
    const asset = mcp.callTool('astral_upload_asset', {
      unit_id: 'seed-1',
      asset_path: 'img/logo.png',
      content: 'PNGDATA',
      content_type: 'image/png',
    }) as { path: string; content: string };
    expect(asset.path).toBe('img/logo.png');
    expect(asset.content).toBe('PNGDATA');
  });

  it('throws UnitNotFoundError for an unknown unit (§7.13)', () => {
    const mcp = makeMcp();
    expect(() =>
      mcp.callTool('astral_upload_asset', {
        unit_id: 'nope',
        asset_path: 'a.png',
        content: 'x',
      }),
    ).toThrow(UnitNotFoundError);
  });

  it('throws AssetPathTraversalError for a ".." path (§7.6)', () => {
    const store = makeStore();
    seedUnit(store);
    const mcp = makeMcp({ store });
    expect(() =>
      mcp.callTool('astral_upload_asset', {
        unit_id: 'seed-1',
        asset_path: '../secret',
        content: 'x',
      }),
    ).toThrow(AssetPathTraversalError);
  });

  it('throws AssetPathTraversalError for an absolute path (§7.6)', () => {
    const store = makeStore();
    seedUnit(store);
    const mcp = makeMcp({ store });
    expect(() =>
      mcp.callTool('astral_upload_asset', {
        unit_id: 'seed-1',
        asset_path: '/etc/passwd',
        content: 'x',
      }),
    ).toThrow(AssetPathTraversalError);
  });

  it('throws InvalidAssetError for an unsupported content type', () => {
    const store = makeStore();
    seedUnit(store);
    const mcp = makeMcp({ store });
    expect(() =>
      mcp.callTool('astral_upload_asset', {
        unit_id: 'seed-1',
        asset_path: 'a.bin',
        content: 'x',
        content_type: 'application/x-evil',
      }),
    ).toThrow(InvalidAssetError);
  });

  it('throws InvalidAssetError for non-string content', () => {
    const store = makeStore();
    seedUnit(store);
    const mcp = makeMcp({ store });
    expect(() =>
      mcp.callTool('astral_upload_asset', {
        unit_id: 'seed-1',
        asset_path: 'a.png',
        content: 12345,
      }),
    ).toThrow(InvalidAssetError);
  });
});

describe('AstralMcpServer — astral_list_assets (§5.6)', () => {
  it('returns an empty list for a unit with no assets', () => {
    const store = makeStore();
    seedUnit(store);
    const mcp = makeMcp({ store });
    expect(mcp.callTool('astral_list_assets', { unit_id: 'seed-1' })).toEqual([]);
  });

  it('returns the uploaded assets for a unit', () => {
    const store = makeStore();
    seedUnit(store);
    const mcp = makeMcp({ store });
    mcp.callTool('astral_upload_asset', {
      unit_id: 'seed-1',
      asset_path: 'a.png',
      content: 'x',
    });
    const assets = mcp.callTool('astral_list_assets', { unit_id: 'seed-1' }) as Array<{
      path: string;
    }>;
    expect(assets.map((a) => a.path)).toEqual(['a.png']);
  });

  it('throws UnitNotFoundError for an unknown unit (§7.13)', () => {
    const mcp = makeMcp();
    expect(() => mcp.callTool('astral_list_assets', { unit_id: 'nope' })).toThrow(
      UnitNotFoundError,
    );
  });
});

describe('AstralMcpServer — astral_set_site_config / astral_get_site_config (§5.7)', () => {
  it('sets the site config and returns it', () => {
    const mcp = makeMcp();
    const config = mcp.callTool('astral_set_site_config', {
      config: { title: 'My Site', nav: [{ slug: 'home' }] },
    }) as { title?: string };
    expect(config.title).toBe('My Site');
  });

  it('gets the default (empty) site config', () => {
    const mcp = makeMcp();
    expect(mcp.callTool('astral_get_site_config', {})).toEqual({});
  });

  it('gets the configured site config after a set', () => {
    const mcp = makeMcp();
    mcp.callTool('astral_set_site_config', { config: { title: 'My Site' } });
    const config = mcp.callTool('astral_get_site_config', {}) as { title?: string };
    expect(config.title).toBe('My Site');
  });
});

describe('AstralMcpServer — astral_edit_graph (§5.5)', () => {
  it('creates a new unit via the editor', () => {
    const mcp = makeMcp();
    const unit = mcp.callTool('astral_edit_graph', {
      unit_id: 'edited-1',
      graph: makeGraph(),
    }) as { unitId: string; state: string };
    expect(unit.unitId).toBe('edited-1');
    expect(unit.state).toBe('DRAFT');
  });

  it('updates an existing unit via the editor', () => {
    const mcp = makeMcp();
    mcp.callTool('astral_edit_graph', { unit_id: 'edited-1', graph: makeGraph() });
    const updated = mcp.callTool('astral_edit_graph', {
      unit_id: 'edited-1',
      graph: makeGraph({ nodes: [{ id: 'n2', type: 'text', content: 'v2' }] }),
    }) as { revision: number; graph: { nodes: Array<{ id: string }> } };
    expect(updated.revision).toBe(2);
    expect(updated.graph.nodes[0].id).toBe('n2');
  });

  it('throws DeletedUnitPushError when editing a DELETED unit (§7.11)', () => {
    const store = makeStore();
    seedUnit(store);
    store.delete('seed-1');
    const mcp = makeMcp({ store });
    expect(() =>
      mcp.callTool('astral_edit_graph', { unit_id: 'seed-1', graph: makeGraph() }),
    ).toThrow(DeletedUnitPushError);
  });

  it('throws UnauthorizedPushError when the server has no auth token (§7.2)', () => {
    const store = makeStore();
    const mcp = new AstralMcpServer({ store });
    expect(() =>
      mcp.callTool('astral_edit_graph', { unit_id: 'edited-1', graph: makeGraph() }),
    ).toThrow(UnauthorizedPushError);
  });

  it('throws MalformedGraphError for a malformed graph (§7.12)', () => {
    const mcp = makeMcp();
    expect(() =>
      mcp.callTool('astral_edit_graph', {
        unit_id: 'edited-1',
        graph: { nodes: 'bad', edges: [] },
      }),
    ).toThrow(MalformedGraphError);
  });
});

describe('AstralMcpServer — astral_get_public_status (§5.8, §5.9)', () => {
  it('reports the unavailable status read-only when nothing is configured (§7.14)', () => {
    const mcp = makeMcp();
    const status = mcp.callTool('astral_get_public_status', {}) as {
      available: boolean;
    };
    expect(status.available).toBe(false);
  });

  it('reports the available status when domain + TLS are configured', () => {
    const publicStore = new PublicStore({ domain: 'example.com' });
    publicStore.configureTls('lets-encrypt');
    const mcp = makeMcp({ publicStore });
    const status = mcp.callTool('astral_get_public_status', {}) as {
      available: boolean;
      domain?: string;
    };
    expect(status.available).toBe(true);
    expect(status.domain).toBe('example.com');
  });
});

describe('AstralMcpServer — §7.8 security-configuration carve-out', () => {
  it('throws McpToolNotAvailableError for astral_set_custom_domain', () => {
    const mcp = makeMcp();
    expect(() =>
      mcp.callTool('astral_set_custom_domain', { domain: 'example.com' }),
    ).toThrow(McpToolNotAvailableError);
  });

  it('throws McpToolNotAvailableError for astral_configure_tls', () => {
    const mcp = makeMcp();
    expect(() => mcp.callTool('astral_configure_tls', { mode: 'lets-encrypt' })).toThrow(
      McpToolNotAvailableError,
    );
  });

  it('throws McpToolNotAvailableError for astral_configure_bridge', () => {
    const mcp = makeMcp();
    expect(() => mcp.callTool('astral_configure_bridge', {})).toThrow(
      McpToolNotAvailableError,
    );
  });

  it('throws an error whose message matches "not available via MCP"', () => {
    const mcp = makeMcp();
    try {
      mcp.callTool('astral_set_custom_domain', { domain: 'example.com' });
      expect.unreachable('should have thrown');
    } catch (err) {
      expect((err as Error).message).toMatch(/not available via MCP/i);
    }
  });
});

describe('AstralMcpServer — unknown tool', () => {
  it('throws UnknownMcpToolError for an unknown tool name', () => {
    const mcp = makeMcp();
    expect(() => mcp.callTool('astral_bogus', {})).toThrow(UnknownMcpToolError);
  });
});
