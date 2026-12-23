import { describe, it, expect } from 'vitest';
import { makeStore, makePush } from './helpers';
import {
  DeletedUnitPushError,
  DuplicateSlugError,
  MalformedGraphError,
  MalformedPushError,
  PageNotFoundError,
  ProvidentGraph,
  StalePushError,
  UnauthorizedPushError,
  UnitNotFoundError,
  UnsupportedSchemaVersionError,
} from '../src/domain/types';

/**
 * Unit A — §5.2 Provident-graph push ingestion.
 *
 * Happy-path states covered:
 *   - new unit id, pushed PUBLISHED  -> created PUBLISHED (auto-publish)
 *   - new unit id, pushed DRAFT      -> created DRAFT
 *   - new unit id, no slug           -> slug derived from unit id
 *   - new unit id, with slug/title   -> slug/title stored
 *   - same unit id + same contentHash -> no-op success (idempotent), no state/timestamp change
 *   - same unit id + diff contentHash + higher revision -> updated, revision bumped, state unchanged (DRAFT stays DRAFT)
 *   - same unit id + diff contentHash + higher revision -> updated, state unchanged (PUBLISHED stays PUBLISHED)
 *
 * Fail-states covered:
 *   - §7.1 unsupported schema version -> UnsupportedSchemaVersionError
 *   - §7.2 unauthenticated push (no token) -> UnauthorizedPushError
 *   - §7.2 unauthenticated push (unknown token) -> UnauthorizedPushError
 *   - §7.3 stale revision (equal) -> StalePushError
 *   - §7.3 stale revision (lower) -> StalePushError
 *   - §7.11 push to DELETED unit id -> DeletedUnitPushError (not resurrected)
 *   - §7.12 malformed graph (null) -> MalformedGraphError
 *   - §7.12 malformed graph (nodes not an array) -> MalformedGraphError
 */
describe('Unit A — push ingestion (§5.2)', () => {
  describe('create', () => {
    it('creates a new unit PUBLISHED when the pushed state is PUBLISHED (auto-publish)', () => {
      const store = makeStore();
      const res = store.push(
        makePush({ unitId: 'u1', state: 'PUBLISHED', contentHash: 'h1', revision: 1 }),
      );
      expect(res.outcome).toBe('created');
      expect(res.unit.unitId).toBe('u1');
      expect(res.unit.state).toBe('PUBLISHED');
    });

    it('creates a new unit DRAFT when the pushed state is DRAFT', () => {
      const store = makeStore();
      const res = store.push(
        makePush({ unitId: 'u1', state: 'DRAFT', contentHash: 'h1', revision: 1 }),
      );
      expect(res.outcome).toBe('created');
      expect(res.unit.state).toBe('DRAFT');
    });

    it('derives the slug from the unit id when no slug is supplied', () => {
      const store = makeStore();
      const res = store.push(makePush({ unitId: 'u1', contentHash: 'h1', revision: 1 }));
      expect(res.unit.slug).toBe('u1');
    });

    it('stores the supplied slug and title', () => {
      const store = makeStore();
      const res = store.push(
        makePush({ unitId: 'u1', slug: 'about', title: 'About Us', contentHash: 'h1', revision: 1 }),
      );
      expect(res.unit.slug).toBe('about');
      expect(res.unit.title).toBe('About Us');
    });
  });

  describe('idempotency / update', () => {
    it('re-pushing the same unit id + same content hash is a no-op with no state/timestamp change', () => {
      const store = makeStore();
      const first = store.push(
        makePush({ unitId: 'u1', state: 'DRAFT', contentHash: 'h1', revision: 1 }),
      );
      const before = first.unit;
      const second = store.push(
        makePush({ unitId: 'u1', state: 'DRAFT', contentHash: 'h1', revision: 1 }),
      );
      expect(second.outcome).toBe('noop');
      expect(second.unit.state).toBe(before.state);
      expect(second.unit.pushedAt).toBe(before.pushedAt);
      expect(second.unit.revision).toBe(before.revision);
      expect(second.unit.contentHash).toBe(before.contentHash);
    });

    it('updates on different content hash + higher revision, bumping revision and keeping a DRAFT unit DRAFT', () => {
      const store = makeStore();
      store.push(makePush({ unitId: 'u1', state: 'DRAFT', contentHash: 'h1', revision: 1 }));
      const updated = store.push(
        makePush({ unitId: 'u1', state: 'PUBLISHED', contentHash: 'h2', revision: 2 }),
      );
      expect(updated.outcome).toBe('updated');
      expect(updated.unit.state).toBe('DRAFT'); // pushed state ignored on update
      expect(updated.unit.revision).toBe(2);
      expect(updated.unit.contentHash).not.toBe('h1');
      expect(updated.unit.contentHash).toMatch(/^[0-9a-f]{64}$/);
    });

    it('updates on different content hash + higher revision, keeping a PUBLISHED unit PUBLISHED', () => {
      const store = makeStore();
      store.push(makePush({ unitId: 'u1', state: 'PUBLISHED', contentHash: 'h1', revision: 1 }));
      const updated = store.push(
        makePush({ unitId: 'u1', state: 'DRAFT', contentHash: 'h2', revision: 2 }),
      );
      expect(updated.outcome).toBe('updated');
      expect(updated.unit.state).toBe('PUBLISHED'); // pushed state ignored on update
    });

    it('applies a pusher-supplied slug/title on update (GAP-2 resolved)', () => {
      const store = makeStore();
      store.push(makePush({ unitId: 'u1', slug: 'old', title: 'Old', contentHash: 'h1', revision: 1 }));
      const updated = store.push(
        makePush({ unitId: 'u1', slug: 'new', title: 'New', contentHash: 'h2', revision: 2 }),
      );
      expect(updated.outcome).toBe('updated');
      expect(updated.unit.slug).toBe('new');
      expect(updated.unit.title).toBe('New');
    });

    it('rejects an update whose pusher-supplied slug is held by another non-DELETED unit (GAP-2, §5.3)', () => {
      const store = makeStore();
      store.push(makePush({ unitId: 'a', slug: 'x', state: 'PUBLISHED', contentHash: 'h1', revision: 1 }));
      store.push(makePush({ unitId: 'b', slug: 'y', contentHash: 'h2', revision: 2 }));
      expect(() =>
        store.push(makePush({ unitId: 'b', slug: 'x', contentHash: 'h3', revision: 3 })),
      ).toThrow(DuplicateSlugError);
    });
  });

  describe('fail-states', () => {
    it('rejects an unsupported schema version (§7.1)', () => {
      const store = makeStore();
      expect(() => store.push(makePush({ schemaVersion: 'provident-graph/2' }))).toThrow(
        UnsupportedSchemaVersionError,
      );
    });

    it('rejects an unauthenticated push with no token (§7.2)', () => {
      const store = makeStore();
      expect(() => store.push(makePush({ authToken: undefined }))).toThrow(
        UnauthorizedPushError,
      );
    });

    it('rejects an unauthenticated push with an unknown token (§7.2)', () => {
      const store = makeStore();
      expect(() => store.push(makePush({ authToken: 'not-a-known-tool' }))).toThrow(
        UnauthorizedPushError,
      );
    });

    it('rejects a stale push with an equal revision (§7.3)', () => {
      const store = makeStore();
      store.push(makePush({ unitId: 'u1', contentHash: 'h1', revision: 5 }));
      expect(() =>
        store.push(makePush({ unitId: 'u1', contentHash: 'h2', revision: 5 })),
      ).toThrow(StalePushError);
    });

    it('rejects a stale push with a lower revision (§7.3)', () => {
      const store = makeStore();
      store.push(makePush({ unitId: 'u1', contentHash: 'h1', revision: 5 }));
      expect(() =>
        store.push(makePush({ unitId: 'u1', contentHash: 'h2', revision: 4 })),
      ).toThrow(StalePushError);
    });

    it('rejects a push to a DELETED unit id and does not resurrect it (§7.11)', () => {
      const store = makeStore();
      store.push(makePush({ unitId: 'u1', state: 'PUBLISHED', contentHash: 'h1', revision: 1 }));
      store.delete('u1');
      expect(() =>
        store.push(makePush({ unitId: 'u1', contentHash: 'h2', revision: 2 })),
      ).toThrow(DeletedUnitPushError);
      // not resurrected: still not recoverable and not served
      expect(() => store.get('u1')).toThrow(UnitNotFoundError);
      expect(() => store.serve('u1')).toThrow(PageNotFoundError);
    });

    it('rejects a malformed graph that is null (§7.12)', () => {
      const store = makeStore();
      expect(() =>
        store.push(makePush({ graph: null as unknown as ProvidentGraph })),
      ).toThrow(MalformedGraphError);
    });

    it('rejects a malformed graph whose nodes is not an array (§7.12)', () => {
      const store = makeStore();
      expect(() =>
        store.push(makePush({ graph: { nodes: 'nope' } as unknown as ProvidentGraph })),
      ).toThrow(MalformedGraphError);
    });
  });

  describe('adversarial regression — push validation', () => {
    it('rejects a PUBLISHED push whose slug is held by another PUBLISHED unit (§5.3)', () => {
      const store = makeStore();
      store.push(makePush({ unitId: 'a', slug: 'x', state: 'PUBLISHED', contentHash: 'h1', revision: 1 }));
      expect(() =>
        store.push(makePush({ unitId: 'b', slug: 'x', state: 'PUBLISHED', contentHash: 'h2', revision: 2 })),
      ).toThrow(DuplicateSlugError);
    });

    it('rejects a PUBLISHED push whose slug is held by a DRAFT unit (§5.3)', () => {
      const store = makeStore();
      store.push(makePush({ unitId: 'a', slug: 'x', state: 'DRAFT', contentHash: 'h1', revision: 1 }));
      expect(() =>
        store.push(makePush({ unitId: 'b', slug: 'x', state: 'PUBLISHED', contentHash: 'h2', revision: 2 })),
      ).toThrow(DuplicateSlugError);
    });

    it('rejects a push with state DELETED (§5.2)', () => {
      const store = makeStore();
      expect(() => store.push(makePush({ state: 'DELETED' as never }))).toThrow(MalformedPushError);
    });

    it('rejects a push with an unknown state (§5.2)', () => {
      const store = makeStore();
      expect(() => store.push(makePush({ state: 'FOO' as never }))).toThrow(MalformedPushError);
    });

    it('rejects a push with a NaN revision (§5.2)', () => {
      const store = makeStore();
      expect(() => store.push(makePush({ revision: NaN }))).toThrow(MalformedPushError);
    });

    it('rejects a push with a negative revision (§5.2)', () => {
      const store = makeStore();
      expect(() => store.push(makePush({ revision: -1 }))).toThrow(MalformedPushError);
    });

    it('rejects a push with a non-integer revision (§5.2)', () => {
      const store = makeStore();
      expect(() => store.push(makePush({ revision: 1.5 }))).toThrow(MalformedPushError);
    });

    it('rejects a push with an empty unitId (§5.2)', () => {
      const store = makeStore();
      expect(() => store.push(makePush({ unitId: '' }))).toThrow(MalformedPushError);
    });

    it('rejects a push with an undefined unitId (§5.2)', () => {
      const store = makeStore();
      expect(() => store.push(makePush({ unitId: undefined as never }))).toThrow(MalformedPushError);
    });

    it('rejects a malformed graph whose edges is not an array (§7.12)', () => {
      const store = makeStore();
      expect(() =>
        store.push(makePush({ graph: { nodes: [], edges: 'nope' } as unknown as ProvidentGraph })),
      ).toThrow(MalformedGraphError);
    });

    it('rejects a malformed graph containing a null node (§7.12)', () => {
      const store = makeStore();
      expect(() =>
        store.push(makePush({ graph: { nodes: [null], edges: [] } as unknown as ProvidentGraph })),
      ).toThrow(MalformedGraphError);
    });

    it('rejects a push with an empty/whitespace slug (§5.4)', () => {
      const store = makeStore();
      expect(() => store.push(makePush({ slug: '   ' }))).toThrow(MalformedPushError);
    });

    it('rejects a push with a reserved underscore-prefixed slug (§5.4)', () => {
      const store = makeStore();
      expect(() => store.push(makePush({ slug: '_private' }))).toThrow(MalformedPushError);
    });

    it('rejects a push with a slug containing "/" (GAP-3 resolved, §5.4)', () => {
      const store = makeStore();
      expect(() => store.push(makePush({ slug: 'a/b' }))).toThrow(MalformedPushError);
    });

    it('advances the stored revision on the idempotent no-op path when a higher revision is pushed (§5.2)', () => {
      const store = makeStore();
      store.push(makePush({ unitId: 'u1', contentHash: 'h1', revision: 1 }));
      const res = store.push(makePush({ unitId: 'u1', contentHash: 'h1', revision: 5 }));
      expect(res.outcome).toBe('noop');
      expect(res.unit.revision).toBe(5);
      expect(store.get('u1').revision).toBe(5);
    });

    it('returns a copy so external mutation does not affect the store (§5.3)', () => {
      const store = makeStore();
      const res = store.push(
        makePush({ unitId: 'u1', state: 'PUBLISHED', contentHash: 'h1', revision: 1 }),
      );
      res.unit.state = 'DELETED';
      res.unit.slug = 'hacked';
      res.unit.graph.nodes.push({ id: 'x', type: 'text' });
      const stored = store.get('u1');
      expect(stored.state).toBe('PUBLISHED');
      expect(stored.slug).toBe('u1');
      expect(stored.graph.nodes).toHaveLength(1);
    });
  });
});
