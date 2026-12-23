import { createHash } from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AssetStore } from '../src/domain/assets';
import { GraphEditor, hashGraph as editorHashGraph } from '../src/domain/editor';
import { canonicalStringify, hashGraph } from '../src/domain/hash';
import { HostedUnitStore } from '../src/domain/store';
import {
  DeletedUnitPushError,
  DuplicateSlugError,
  MalformedPushError,
  PageNotFoundError,
  ProvidentGraph,
  PushRequest,
  StalePushError,
  SUPPORTED_SCHEMA_VERSION,
  UnitNotFoundError,
} from '../src/domain/types';
import { AUTH_TOKEN, makeGraph, makeStore } from './helpers';

/**
 * Unit E — E.2 canonical hash + revision-authoritative push precedence.
 *
 * Contract refs: astral.md §4.2, §6.1–§6.3, §6.10–§6.11; astral-mvp §5.2,
 * §7.1–§7.3, §7.11–§7.12; AR-01/AR-07; unit contracts E.2.
 */

const T1 = '2026-01-01T00:00:00.000Z';
const T2 = '2026-01-01T00:01:00.000Z';

afterEach(() => {
  vi.useRealTimers();
});

function graphV2(): ProvidentGraph {
  return {
    nodes: [{ id: 'n2', type: 'text', content: 'changed' }],
    edges: [],
  };
}

/**
 * Build a canonical push. `contentHash` defaults to `hashGraph(graph)`; pass
 * `omitHash: true` to omit the field and exercise store-side derivation.
 */
function makeCanonicalPush(overrides: Record<string, unknown> = {}): PushRequest {
  const { omitHash, ...rest } = overrides;
  const graph = (rest.graph as ProvidentGraph | undefined) ?? makeGraph();
  const req: Record<string, unknown> = {
    schemaVersion: SUPPORTED_SCHEMA_VERSION,
    unitId: 'u1',
    graph,
    state: 'DRAFT',
    revision: 1,
    sourceTool: 'astrographer',
    authToken: AUTH_TOKEN,
    ...rest,
  };
  if (omitHash !== true && !('contentHash' in rest)) {
    req.contentHash = hashGraph(graph);
  }
  return req as unknown as PushRequest;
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

describe('Unit E — canonical hash (src/domain/hash + editor re-export)', () => {
  it('canonicalStringify sorts object keys recursively and emits compact JSON', () => {
    const graph = {
      nodes: [
        {
          id: 'n1',
          type: 'text',
          content: 'hi',
          props: { b: 2, a: 1 },
        },
      ],
      edges: [],
    };
    expect(canonicalStringify(graph)).toBe(
      '{"edges":[],"nodes":[{"content":"hi","id":"n1","props":{"a":1,"b":2},"type":"text"}]}',
    );
  });

  it('hashGraph is key-order independent and equals SHA-256 of canonical JSON', () => {
    const a = {
      nodes: [
        {
          id: 'n1',
          type: 'text',
          content: 'hi',
          props: { b: 2, a: 1 },
        },
      ],
      edges: [],
    };
    const b = {
      edges: [],
      nodes: [
        {
          props: { a: 1, b: 2 },
          content: 'hi',
          type: 'text',
          id: 'n1',
        },
      ],
    };
    expect(hashGraph(a)).toBe(hashGraph(b));
    expect(hashGraph(a)).toBe(
      createHash('sha256').update(canonicalStringify(a)).digest('hex'),
    );
    expect(hashGraph(a)).toMatch(/^[0-9a-f]{64}$/);
  });

  it('editor.ts re-exports the same hashGraph (GAP-7 preserved)', () => {
    const graph = makeGraph();
    expect(editorHashGraph(graph)).toBe(hashGraph(graph));
  });
});

describe('Unit E — content hash derivation and verification', () => {
  it('derives the content hash from the canonical graph when omitted', () => {
    const store = makeStore();
    const graph = makeGraph();
    const res = store.push(makeCanonicalPush({ omitHash: true, graph }));
    expect(res.outcome).toBe('created');
    expect(res.unit.contentHash).toBe(hashGraph(graph));
  });

  it('accepts a supplied content hash matching the canonical graph (key-order independent)', () => {
    const store = makeStore();
    const canonicalGraph = {
      nodes: [{ id: 'n1', type: 'text', content: 'hello' }],
      edges: [],
    };
    const reorderedGraph = {
      edges: [],
      nodes: [{ content: 'hello', type: 'text', id: 'n1' }],
    } as ProvidentGraph;
    const res = store.push(
      makeCanonicalPush({
        graph: reorderedGraph,
        contentHash: hashGraph(canonicalGraph),
      }),
    );
    expect(res.outcome).toBe('created');
    expect(res.unit.contentHash).toBe(hashGraph(canonicalGraph));
  });

  it('rejects a supplied content hash mismatch with no unit created', () => {
    const store = makeStore();
    expectRefusal(
      () => store.push(makeCanonicalPush({ contentHash: 'not-the-canonical-hash' })),
      MalformedPushError,
      'content-hash-mismatch',
    );
    expect(store.list()).toEqual([]);
  });

  it('rejects a content hash mismatch on an existing unit with no mutation/timestamp change', () => {
    vi.useFakeTimers();
    const store = makeStore();
    vi.setSystemTime(new Date(T1));
    store.push(makeCanonicalPush({ unitId: 'u1', revision: 1 }));
    const before = store.get('u1');

    vi.setSystemTime(new Date(T2));
    expectRefusal(
      () =>
        store.push(
          makeCanonicalPush({
            unitId: 'u1',
            revision: 5,
            graph: graphV2(),
            contentHash: 'wrong-hash',
          }),
        ),
      MalformedPushError,
      'content-hash-mismatch',
    );
    expect(store.get('u1')).toEqual(before);
  });
});

describe('Unit E — push precedence (AR-01)', () => {
  it('new unit honors pushed state DRAFT and PUBLISHED', () => {
    const store = makeStore();
    const draft = store.push(makeCanonicalPush({ unitId: 'd', state: 'DRAFT' }));
    const published = store.push(
      makeCanonicalPush({ unitId: 'p', state: 'PUBLISHED' }),
    );
    expect(draft.unit.state).toBe('DRAFT');
    expect(published.unit.state).toBe('PUBLISHED');
  });

  it('exact replay of current (unitId, revision, contentHash) with absent metadata is a no-op with no timestamp/revision/state change', () => {
    vi.useFakeTimers();
    const store = makeStore();
    vi.setSystemTime(new Date(T1));
    const first = store.push(
      makeCanonicalPush({ unitId: 'u1', state: 'DRAFT', revision: 1 }),
    );
    const before = first.unit;
    expect(before.pushedAt).toBe(T1);

    vi.setSystemTime(new Date(T2));
    const replay = store.push(
      makeCanonicalPush({ unitId: 'u1', state: 'PUBLISHED', revision: 1 }),
    );
    expect(replay.outcome).toBe('noop');
    expect(replay.unit.state).toBe('DRAFT');
    expect(replay.unit.revision).toBe(1);
    expect(replay.unit.contentHash).toBe(before.contentHash);
    expect(replay.unit.pushedAt).toBe(T1);
    expect(store.get('u1')).toEqual(before);
  });

  it('exact replay with identical explicit slug/title is a no-op and keeps timestamp/revision', () => {
    vi.useFakeTimers();
    const store = makeStore();
    vi.setSystemTime(new Date(T1));
    const first = store.push(
      makeCanonicalPush({
        unitId: 'u1',
        slug: 'about',
        title: 'About',
        revision: 2,
      }),
    );
    const before = first.unit;

    vi.setSystemTime(new Date(T2));
    const replay = store.push(
      makeCanonicalPush({
        unitId: 'u1',
        slug: 'about',
        title: 'About',
        revision: 2,
      }),
    );
    expect(replay.outcome).toBe('noop');
    expect(replay.unit).toEqual(before);
    expect(replay.unit.pushedAt).toBe(T1);
  });

  it('exact triple with differing metadata at the same revision is stale with no mutation', () => {
    vi.useFakeTimers();
    const store = makeStore();
    vi.setSystemTime(new Date(T1));
    store.push(
      makeCanonicalPush({
        unitId: 'u1',
        slug: 'old',
        title: 'Old',
        revision: 3,
      }),
    );
    const before = store.get('u1');

    vi.setSystemTime(new Date(T2));
    expectRefusal(
      () =>
        store.push(
          makeCanonicalPush({
            unitId: 'u1',
            slug: 'new',
            title: 'Old',
            revision: 3,
          }),
        ),
      StalePushError,
      'stale-push',
    );
    expect(store.get('u1')).toEqual(before);
  });

  it('equal revision with a different content hash is stale', () => {
    const store = makeStore();
    store.push(makeCanonicalPush({ unitId: 'u1', revision: 5 }));
    expectRefusal(
      () => store.push(makeCanonicalPush({ unitId: 'u1', graph: graphV2(), revision: 5 })),
      StalePushError,
      'stale-push',
    );
  });

  it('lower revision with a different content hash is stale', () => {
    const store = makeStore();
    store.push(makeCanonicalPush({ unitId: 'u1', revision: 5 }));
    expectRefusal(
      () => store.push(makeCanonicalPush({ unitId: 'u1', graph: graphV2(), revision: 4 })),
      StalePushError,
      'stale-push',
    );
  });

  it('same content hash with a lower revision is stale', () => {
    const store = makeStore();
    store.push(makeCanonicalPush({ unitId: 'u1', revision: 5 }));
    expectRefusal(
      () => store.push(makeCanonicalPush({ unitId: 'u1', revision: 4 })),
      StalePushError,
      'stale-push',
    );
  });

  it('metadata-only change at equal or lower revision is stale', () => {
    const store = makeStore();
    store.push(
      makeCanonicalPush({
        unitId: 'u1',
        slug: 'old',
        title: 'Old',
        revision: 5,
      }),
    );
    const before = store.get('u1');

    expectRefusal(
      () =>
        store.push(
          makeCanonicalPush({
            unitId: 'u1',
            slug: 'new',
            revision: 5,
          }),
        ),
      StalePushError,
      'stale-push',
    );
    expectRefusal(
      () =>
        store.push(
          makeCanonicalPush({
            unitId: 'u1',
            title: 'Newer',
            revision: 4,
          }),
        ),
      StalePushError,
      'stale-push',
    );
    expect(store.get('u1')).toEqual(before);
  });

  it('higher revision with the same hash and absent metadata advances revision only with outcome noop', () => {
    vi.useFakeTimers();
    const store = makeStore();
    vi.setSystemTime(new Date(T1));
    const first = store.push(
      makeCanonicalPush({
        unitId: 'u1',
        state: 'DRAFT',
        slug: 'about',
        title: 'About',
        revision: 1,
      }),
    );
    const before = first.unit;

    vi.setSystemTime(new Date(T2));
    const advanced = store.push(
      makeCanonicalPush({ unitId: 'u1', state: 'PUBLISHED', revision: 4 }),
    );
    expect(advanced.outcome).toBe('noop');
    expect(advanced.unit.revision).toBe(4);
    expect(advanced.unit.contentHash).toBe(before.contentHash);
    expect(advanced.unit.slug).toBe('about');
    expect(advanced.unit.title).toBe('About');
    expect(advanced.unit.state).toBe('DRAFT');
    expect(advanced.unit.pushedAt).toBe(T1);
    expect(store.get('u1').revision).toBe(4);
  });

  it('higher revision with the same hash and identical explicit metadata advances revision only with outcome noop', () => {
    const store = makeStore();
    store.push(
      makeCanonicalPush({
        unitId: 'u1',
        slug: 'about',
        title: 'About',
        revision: 1,
      }),
    );
    const advanced = store.push(
      makeCanonicalPush({
        unitId: 'u1',
        slug: 'about',
        title: 'About',
        revision: 3,
      }),
    );
    expect(advanced.outcome).toBe('noop');
    expect(advanced.unit.revision).toBe(3);
    expect(advanced.unit.slug).toBe('about');
    expect(advanced.unit.title).toBe('About');
  });

  it('higher revision with the same hash and changed metadata updates metadata, bumps revision, keeps state and graph', () => {
    const store = makeStore();
    store.push(
      makeCanonicalPush({
        unitId: 'u1',
        state: 'PUBLISHED',
        slug: 'old',
        title: 'Old',
        revision: 1,
      }),
    );
    const before = store.get('u1');
    const updated = store.push(
      makeCanonicalPush({
        unitId: 'u1',
        state: 'DRAFT',
        slug: 'new',
        title: 'New',
        revision: 2,
      }),
    );
    expect(updated.outcome).toBe('updated');
    expect(updated.unit.revision).toBe(2);
    expect(updated.unit.contentHash).toBe(before.contentHash);
    expect(updated.unit.slug).toBe('new');
    expect(updated.unit.title).toBe('New');
    expect(updated.unit.state).toBe('PUBLISHED');
    expect(updated.unit.graph).toEqual(before.graph);
  });

  it('higher revision with a different hash replaces graph/contentHash, applies metadata, bumps revision, and keeps DRAFT state', () => {
    const store = makeStore();
    store.push(
      makeCanonicalPush({
        unitId: 'u1',
        state: 'DRAFT',
        slug: 'old',
        title: 'Old',
        revision: 1,
      }),
    );
    const v2 = graphV2();
    const updated = store.push(
      makeCanonicalPush({
        unitId: 'u1',
        state: 'PUBLISHED',
        slug: 'new',
        title: 'New',
        graph: v2,
        revision: 2,
      }),
    );
    expect(updated.outcome).toBe('updated');
    expect(updated.unit.revision).toBe(2);
    expect(updated.unit.state).toBe('DRAFT');
    expect(updated.unit.graph).toEqual(v2);
    expect(updated.unit.contentHash).toBe(hashGraph(v2));
    expect(updated.unit.slug).toBe('new');
    expect(updated.unit.title).toBe('New');
  });

  it('higher revision with a different hash keeps PUBLISHED state and preserves absent metadata', () => {
    const store = makeStore();
    store.push(
      makeCanonicalPush({
        unitId: 'u1',
        state: 'PUBLISHED',
        slug: 'about',
        title: 'About',
        revision: 1,
      }),
    );
    const v2 = graphV2();
    const updated = store.push(
      makeCanonicalPush({
        unitId: 'u1',
        state: 'DRAFT',
        graph: v2,
        revision: 2,
      }),
    );
    expect(updated.outcome).toBe('updated');
    expect(updated.unit.state).toBe('PUBLISHED');
    expect(updated.unit.slug).toBe('about');
    expect(updated.unit.title).toBe('About');
    expect(updated.unit.graph).toEqual(v2);
  });

  it('rejects a duplicate slug on a higher-revision update with no mutation', () => {
    const store = makeStore();
    store.push(
      makeCanonicalPush({
        unitId: 'a',
        state: 'PUBLISHED',
        slug: 'x',
        revision: 1,
      }),
    );
    store.push(
      makeCanonicalPush({
        unitId: 'b',
        state: 'PUBLISHED',
        slug: 'y',
        revision: 2,
      }),
    );
    const before = store.get('b');
    expectRefusal(
      () =>
        store.push(
          makeCanonicalPush({
            unitId: 'b',
            graph: graphV2(),
            slug: 'x',
            revision: 3,
          }),
        ),
      DuplicateSlugError,
    );
    expect(store.get('b')).toEqual(before);
  });

  it('refuses a push to a DELETED unit id and does not resurrect it', () => {
    const store = makeStore();
    store.push(makeCanonicalPush({ unitId: 'u1', state: 'PUBLISHED', revision: 1 }));
    store.delete('u1');
    expectRefusal(
      () => store.push(makeCanonicalPush({ unitId: 'u1', graph: graphV2(), revision: 2 })),
      DeletedUnitPushError,
    );
    expectRefusal(() => store.get('u1'), UnitNotFoundError);
    expectRefusal(() => store.serve('u1'), PageNotFoundError);
  });

  it('never uses wall-clock timestamps for ordering; list() orders by revision asc then unitId asc', () => {
    vi.useFakeTimers();
    const store = makeStore();
    vi.setSystemTime(new Date(T1));
    store.push(makeCanonicalPush({ unitId: 'z', revision: 10 }));
    vi.setSystemTime(new Date(T2));
    store.push(makeCanonicalPush({ unitId: 'b', revision: 2 }));
    store.push(makeCanonicalPush({ unitId: 'a', revision: 2 }));
    expect(store.list().map((u) => u.unitId)).toEqual(['a', 'b', 'z']);
  });
});

describe('Unit E — metadata revision and slug change keeps assets servable', () => {
  it('updateMetadata bumps the revision and keeps the content hash/state', () => {
    const store = makeStore();
    store.push(
      makeCanonicalPush({
        unitId: 'u1',
        state: 'PUBLISHED',
        slug: 'old',
        title: 'Old',
        revision: 1,
      }),
    );
    const before = store.get('u1');
    const updated = store.updateMetadata('u1', { slug: 'new', title: 'New' });
    expect(updated.revision).toBe(2);
    expect(updated.slug).toBe('new');
    expect(updated.title).toBe('New');
    expect(updated.state).toBe('PUBLISHED');
    expect(updated.contentHash).toBe(before.contentHash);
  });

  it('rejected metadata update leaves revision and stored metadata unchanged', () => {
    const store = makeStore();
    store.push(
      makeCanonicalPush({
        unitId: 'a',
        state: 'PUBLISHED',
        slug: 'taken',
        revision: 1,
      }),
    );
    store.push(
      makeCanonicalPush({
        unitId: 'b',
        state: 'PUBLISHED',
        slug: 'own',
        revision: 1,
      }),
    );
    const before = store.get('b');
    expectRefusal(() => store.updateMetadata('b', { slug: 'taken' }), DuplicateSlugError);
    expect(store.get('b')).toEqual(before);
  });

  it('serves previously uploaded assets after a slug change (asset lookup by unit id/current slug)', () => {
    const store = makeStore();
    store.push(
      makeCanonicalPush({
        unitId: 'u1',
        state: 'PUBLISHED',
        slug: 'old-slug',
        revision: 1,
      }),
    );
    const assets = new AssetStore(store);
    assets.uploadAsset('u1', 'logo.png', 'PNGDATA', { contentType: 'image/png' });

    const updated = store.updateMetadata('u1', { slug: 'new-slug' });
    expect(updated.slug).toBe('new-slug');
    expect(updated.revision).toBe(2);

    const served = assets.serveAsset('new-slug', 'logo.png');
    expect(served.content).toBe('PNGDATA');
    expect(served.contentType).toBe('image/png');
    expect(assets.listAssets('u1').map((a) => a.path)).toContain('logo.png');
    expectRefusal(() => assets.serveAsset('old-slug', 'logo.png'), PageNotFoundError);
  });
});

describe('Unit E — GraphEditor uses canonical hash and next revision through push ingestion', () => {
  it('stores the canonical hash and increments the revision across edits', () => {
    const store = makeStore();
    const editor = new GraphEditor(store, { authToken: AUTH_TOKEN });
    const g1 = makeGraph();
    const first = editor.editGraph('u1', g1);
    expect(first.outcome).toBe('created');
    expect(first.unit.revision).toBe(1);
    expect(first.unit.contentHash).toBe(hashGraph(g1));

    const g2 = graphV2();
    const second = editor.editGraph('u1', g2);
    expect(second.outcome).toBe('updated');
    expect(second.unit.revision).toBe(2);
    expect(second.unit.contentHash).toBe(hashGraph(g2));
  });

  it('editing to the same graph advances the revision as a no-op via the precedence rules', () => {
    const store = makeStore();
    const editor = new GraphEditor(store, { authToken: AUTH_TOKEN });
    const graph = makeGraph();
    editor.editGraph('u1', graph);
    const second = editor.editGraph('u1', graph);
    expect(second.outcome).toBe('noop');
    expect(second.unit.revision).toBe(2);
    expect(second.unit.contentHash).toBe(hashGraph(graph));
  });
});
