import { describe, it, expect } from 'vitest';
import { GraphEditor } from '../src/domain/editor';
import { DeletedUnitPushError, ProvidentGraph } from '../src/domain/types';
import { AUTH_TOKEN, makeGraph, makeStore } from './helpers';

/**
 * Unit B — §5.5 in-app Provident-graph editor (authoring path).
 *
 * A thin in-app editor that produces a Provident graph and pushes it through
 * the same `provident-graph/1` ingestion (§5.2), reusing the pinned state
 * machine and idempotency. It is standalone (D2); its output is pushed through
 * the existing push ingestion.
 *
 * Happy-path states covered:
 *   - editGraph creates a new DRAFT unit by default (authoring)
 *   - editGraph can create a PUBLISHED unit (state honored on create)
 *   - editGraph stores a supplied slug/title
 *   - editGraph output is stored in the underlying store (§5.5)
 *   - editGraph to the same graph -> no-op (idempotency, §5.2)
 *   - editGraph to a different graph -> updated, revision bumps (§5.2)
 *
 * Fail-states covered:
 *   - §7.11 editGraph on a DELETED unit id -> DeletedUnitPushError (reuses the
 *     pinned state machine; the DELETED unit is not resurrected)
 */
describe('Unit B — in-app Provident-graph editor (§5.5)', () => {
  it('creates a new DRAFT unit by default (authoring path)', () => {
    const store = makeStore();
    const editor = new GraphEditor(store, { authToken: AUTH_TOKEN });
    const res = editor.editGraph('u1', makeGraph());
    expect(res.outcome).toBe('created');
    expect(res.unit.unitId).toBe('u1');
    expect(res.unit.state).toBe('DRAFT');
  });

  it('can create a PUBLISHED unit when state is requested', () => {
    const store = makeStore();
    const editor = new GraphEditor(store, { authToken: AUTH_TOKEN });
    const res = editor.editGraph('u1', makeGraph(), { state: 'PUBLISHED' });
    expect(res.unit.state).toBe('PUBLISHED');
  });

  it('stores a supplied slug and title', () => {
    const store = makeStore();
    const editor = new GraphEditor(store, { authToken: AUTH_TOKEN });
    const res = editor.editGraph('u1', makeGraph(), { slug: 'about', title: 'About' });
    expect(res.unit.slug).toBe('about');
    expect(res.unit.title).toBe('About');
  });

  it('output is stored in the underlying store (§5.5)', () => {
    const store = makeStore();
    const editor = new GraphEditor(store, { authToken: AUTH_TOKEN });
    editor.editGraph('u1', makeGraph(), { slug: 'about' });
    expect(store.get('u1').slug).toBe('about');
  });

  it('editing to the same graph is a no-op (idempotency, §5.2)', () => {
    const store = makeStore();
    const editor = new GraphEditor(store, { authToken: AUTH_TOKEN });
    const g = makeGraph();
    editor.editGraph('u1', g);
    const second = editor.editGraph('u1', g);
    expect(second.outcome).toBe('noop');
  });

  it('editing to a different graph updates the unit and bumps the revision (§5.2)', () => {
    const store = makeStore();
    const editor = new GraphEditor(store, { authToken: AUTH_TOKEN });
    editor.editGraph('u1', makeGraph());
    const updated = editor.editGraph(
      'u1',
      makeGraph({ nodes: [{ id: 'n2', type: 'text', content: 'bye' }] }),
    );
    expect(updated.outcome).toBe('updated');
    expect(updated.unit.revision).toBeGreaterThan(1);
  });

  it('rejects editing a DELETED unit id (reuses the pinned state machine, §7.11)', () => {
    const store = makeStore();
    const editor = new GraphEditor(store, { authToken: AUTH_TOKEN });
    editor.editGraph('u1', makeGraph(), { state: 'PUBLISHED' });
    store.delete('u1');
    expect(() => editor.editGraph('u1', makeGraph())).toThrow(DeletedUnitPushError);
    // not resurrected
    expect(() => store.get('u1')).toThrow();
  });
});
