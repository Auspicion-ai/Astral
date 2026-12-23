import { describe, expect, it } from 'vitest';
import { hashGraph } from '../src/domain/hash';
import { HostedUnitStore } from '../src/domain/store';
import {
  InsufficientPushScopeError,
  MalformedPushError,
  ProvidentGraph,
  StalePushError,
  UnauthorizedPushError,
  UnitNotFoundError,
} from '../src/domain/types';
import { AstralMcpServer } from '../src/mcp/server';
import { ScopedCredentialVerifier } from '../src/reference/credentials';
import { AUTH_TOKEN, makeGraph, makeStore } from './helpers';

/**
 * Unit E — MCP astral_push_graph: state default/validation, content_hash
 * verification/derivation, and scoped credential enforcement (AR-01/AR-07).
 */

const SCOPED_TOKEN = 'mcp-scoped-push-token';
const SCOPED_CRED = {
  token: SCOPED_TOKEN,
  toolId: 'astrographer',
  scopes: ['astral:push'],
};

function graphV2(): ProvidentGraph {
  return {
    nodes: [{ id: 'n2', type: 'text', content: 'changed' }],
    edges: [],
  };
}

function pushArgs(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  const { omitContentHash, ...rest } = overrides;
  const graph = (rest.graph as ProvidentGraph | undefined) ?? makeGraph();
  const args: Record<string, unknown> = {
    schema_version: 'provident-graph/1',
    unit_id: 'u1',
    graph,
    revision: 1,
    source_tool: 'astrographer',
    ...rest,
  };
  if (omitContentHash !== true && !('content_hash' in rest)) {
    args.content_hash = hashGraph(graph);
  }
  return args;
}

function expectRefusal(
  fn: () => unknown,
  ctor: abstract new (...args: any[]) => Error,
  reason?: string,
): Error {
  let caught: unknown;
  try {
    fn();
  } catch (err) {
    caught = err;
  }
  expect(caught).toBeInstanceOf(ctor);
  const err = caught as Error & { reason?: string };
  if (reason !== undefined) {
    expect(err.reason).toBe(reason);
  }
  return err;
}

function makeLegacyMcp() {
  const store = makeStore();
  const mcp = new AstralMcpServer({ store, authToken: AUTH_TOKEN });
  return { store, mcp };
}

function makeScopedMcp(cred: {
  token: string;
  toolId: string;
  scopes: string[];
  expiresAt?: number;
}) {
  const store = new HostedUnitStore({ authorizedCredentials: [cred] });
  const mcp = new AstralMcpServer({
    store,
    authToken: cred.token,
    authorizedCredentials: [cred],
  });
  return { store, mcp };
}

describe('Unit E — MCP astral_push_graph state and content_hash', () => {
  it('accepts the full signature, defaults state to DRAFT, derives content_hash when omitted, and stores slug/title/source_tool', () => {
    const { mcp } = makeLegacyMcp();
    const graph = makeGraph();
    const unit = mcp.callTool(
      'astral_push_graph',
      pushArgs({
        unit_id: 'unit-signature',
        graph,
        revision: 3,
        slug: 'about',
        title: 'About Us',
        source_tool: 'astrographer',
        omitContentHash: true,
      }),
    ) as {
      unitId: string;
      state: string;
      revision: number;
      contentHash: string;
      slug: string;
      title?: string;
      sourceTool: string;
    };
    expect(unit.unitId).toBe('unit-signature');
    expect(unit.state).toBe('DRAFT');
    expect(unit.revision).toBe(3);
    expect(unit.contentHash).toBe(hashGraph(graph));
    expect(unit.slug).toBe('about');
    expect(unit.title).toBe('About Us');
    expect(unit.sourceTool).toBe('astrographer');
  });

  it('honors state PUBLISHED when present (auto-publish on create)', () => {
    const { mcp } = makeLegacyMcp();
    const unit = mcp.callTool(
      'astral_push_graph',
      pushArgs({ unit_id: 'published', state: 'PUBLISHED' }),
    ) as { state: string };
    expect(unit.state).toBe('PUBLISHED');
  });

  it('accepts a supplied content_hash that matches the canonical reordered graph', () => {
    const { mcp, store } = makeLegacyMcp();
    const canonical = {
      nodes: [{ id: 'n1', type: 'text', content: 'hello' }],
      edges: [],
    };
    const reordered = {
      edges: [],
      nodes: [{ content: 'hello', type: 'text', id: 'n1' }],
    } as ProvidentGraph;
    const unit = mcp.callTool(
      'astral_push_graph',
      pushArgs({
        unit_id: 'reordered',
        graph: reordered,
        content_hash: hashGraph(canonical),
      }),
    ) as { contentHash: string };
    expect(unit.contentHash).toBe(hashGraph(canonical));
    expect(store.get('reordered').contentHash).toBe(hashGraph(canonical));
  });

  it('rejects a supplied content_hash mismatch with MalformedPushError and no mutation', () => {
    const { mcp, store } = makeLegacyMcp();
    expectRefusal(
      () =>
        mcp.callTool(
          'astral_push_graph',
          pushArgs({ unit_id: 'bad-hash', content_hash: 'not-the-hash' }),
        ),
      MalformedPushError,
      'content-hash-mismatch',
    );
    expectRefusal(() => store.get('bad-hash'), UnitNotFoundError);
  });

  it('rejects an invalid pushed state when present with MalformedPushError and no mutation', () => {
    const { mcp, store } = makeLegacyMcp();
    expectRefusal(
      () =>
        mcp.callTool(
          'astral_push_graph',
          pushArgs({ unit_id: 'bad-state', state: 'DELETED' }),
        ),
      MalformedPushError,
    );
    expectRefusal(() => store.get('bad-state'), UnitNotFoundError);
  });

  it('propagates stale revision refusal with reason stale-push and no mutation', () => {
    const { mcp, store } = makeLegacyMcp();
    mcp.callTool('astral_push_graph', pushArgs({ unit_id: 'u1', revision: 2 }));
    const before = store.get('u1');
    expectRefusal(
      () =>
        mcp.callTool(
          'astral_push_graph',
          pushArgs({ unit_id: 'u1', graph: graphV2(), revision: 1 }),
        ),
      StalePushError,
      'stale-push',
    );
    expect(store.get('u1')).toEqual(before);
  });

  it('ignores a legacy credential toolId for source_tool matching (toolId legacy maps to full push scope)', () => {
    const { mcp } = makeLegacyMcp();
    const unit = mcp.callTool(
      'astral_push_graph',
      pushArgs({ unit_id: 'legacy-any', source_tool: 'emerald' }),
    ) as { unitId: string };
    expect(unit.unitId).toBe('legacy-any');
  });
});

describe('Unit E — MCP astral_push_graph scoped credential enforcement', () => {
  it('refuses a push when no credential is configured (auth-required, no mutation)', () => {
    const store = new HostedUnitStore({ authorizedCredentials: [SCOPED_CRED] });
    const mcp = new AstralMcpServer({ store });
    expectRefusal(
      () => mcp.callTool('astral_push_graph', pushArgs({ unit_id: 'no-cred' })),
      UnauthorizedPushError,
      'auth-required',
    );
    expectRefusal(() => store.get('no-cred'), UnitNotFoundError);
  });

  it('accepts a scoped credential configured via authorizedCredentials with matching source_tool', () => {
    const { mcp, store } = makeScopedMcp(SCOPED_CRED);
    const unit = mcp.callTool(
      'astral_push_graph',
      pushArgs({ unit_id: 'scoped-ok', source_tool: 'astrographer' }),
    ) as { unitId: string };
    expect(unit.unitId).toBe('scoped-ok');
    expect(store.get('scoped-ok').unitId).toBe('scoped-ok');
  });

  it('accepts a scoped credential supplied through the credentialVerifier seam', () => {
    const store = new HostedUnitStore({ authorizedCredentials: [SCOPED_CRED] });
    const mcp = new AstralMcpServer({
      store,
      authToken: SCOPED_TOKEN,
      authorizedCredentials: [SCOPED_CRED],
      credentialVerifier: new ScopedCredentialVerifier(SCOPED_CRED),
    });
    const unit = mcp.callTool(
      'astral_push_graph',
      pushArgs({ unit_id: 'verifier-ok', source_tool: 'astrographer' }),
    ) as { unitId: string };
    expect(unit.unitId).toBe('verifier-ok');
  });

  it('refuses a wrong-scope credential (scope-insufficient, no mutation)', () => {
    const readOnly = {
      token: 'mcp-read-only',
      toolId: 'astrographer',
      scopes: ['astral:read'],
    };
    const { mcp, store } = makeScopedMcp(readOnly);
    const err = expectRefusal(
      () => mcp.callTool('astral_push_graph', pushArgs({ unit_id: 'wrong-scope' })),
      InsufficientPushScopeError,
      'scope-insufficient',
    );
    expect(err.message).not.toContain('mcp-read-only');
    expectRefusal(() => store.get('wrong-scope'), UnitNotFoundError);
  });

  it('refuses source_tool that does not match a non-legacy credential toolId (scope-insufficient, no mutation)', () => {
    const { mcp, store } = makeScopedMcp(SCOPED_CRED);
    expectRefusal(
      () =>
        mcp.callTool(
          'astral_push_graph',
          pushArgs({ unit_id: 'mismatch', source_tool: 'emerald' }),
        ),
      InsufficientPushScopeError,
      'scope-insufficient',
    );
    expectRefusal(() => store.get('mismatch'), UnitNotFoundError);
  });

  it('refuses an expired credential (auth-required, no mutation)', () => {
    const expired = {
      token: 'mcp-expired',
      toolId: 'astrographer',
      scopes: ['astral:push'],
      expiresAt: 500,
    };
    const { mcp, store } = makeScopedMcp(expired);
    expectRefusal(
      () => mcp.callTool('astral_push_graph', pushArgs({ unit_id: 'expired' })),
      UnauthorizedPushError,
      'auth-required',
    );
    expectRefusal(() => store.get('expired'), UnitNotFoundError);
  });
});
