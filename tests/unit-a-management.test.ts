import { describe, it, expect } from 'vitest';
import { makeStore, makePush } from './helpers';
import {
  DuplicateSlugError,
  InvalidStateTransitionError,
  MalformedPushError,
  PageNotFoundError,
  UnitNotFoundError,
} from '../src/domain/types';

/**
 * Unit A — §5.3 management surface + §5.4 serving.
 *
 * Management happy-path states covered:
 *   - list() returns all non-DELETED units, ordered by monotonic revision (ascending)
 *   - get(unitId) returns the unit (with graph)
 *   - publish(DRAFT) -> PUBLISHED
 *   - publish(UNPUBLISHED) -> PUBLISHED
 *   - publish(PUBLISHED) -> no-op success, stays PUBLISHED
 *   - unpublish(PUBLISHED) -> UNPUBLISHED
 *   - unpublish(DRAFT) -> no-op success, stays DRAFT
 *   - unpublish(UNPUBLISHED) -> no-op success, stays UNPUBLISHED
 *   - unpublish(DELETED) -> no-op success, stays DELETED
 *   - delete(DRAFT) -> DELETED
 *   - delete(PUBLISHED) -> DELETED
 *   - delete(UNPUBLISHED) -> DELETED
 *   - delete(DELETED) -> no-op success, stays DELETED
 *   - updateMetadata title change
 *   - updateMetadata slug change
 *
 * Management fail-states covered:
 *   - §7.10 publish(DELETED) -> InvalidStateTransitionError
 *   - §7.13 get(unknown) -> UnitNotFoundError
 *   - §7.13 publish(unknown) -> UnitNotFoundError
 *   - §7.13 unpublish(unknown) -> UnitNotFoundError
 *   - §7.13 delete(unknown) -> UnitNotFoundError
 *   - §7.13 updateMetadata(unknown) -> UnitNotFoundError
 *   - §7.9 updateMetadata to a duplicate slug -> DuplicateSlugError
 *   - §7.9 publish creating a duplicate slug -> DuplicateSlugError
 *   - get(DELETED) -> UnitNotFoundError (not recoverable through the normal surface)
 *   - list() excludes DELETED units
 *
 * Serving states covered:
 *   - serve(PUBLISHED slug) -> returns the unit
 *   - serve(DRAFT slug) -> PageNotFoundError (§7.7)
 *   - serve(UNPUBLISHED slug) -> PageNotFoundError (§7.7)
 *   - serve(DELETED slug) -> PageNotFoundError (§7.7)
 *   - serve(absent slug) -> PageNotFoundError (§7.7)
 */
describe('Unit A — management surface (§5.3)', () => {
  describe('list / get', () => {
    it('list() returns all non-DELETED units ordered by monotonic revision (ascending)', () => {
      const store = makeStore();
      store.push(makePush({ unitId: 'a', contentHash: 'h1', revision: 1 }));
      store.push(makePush({ unitId: 'b', contentHash: 'h2', revision: 2 }));
      store.push(makePush({ unitId: 'c', contentHash: 'h3', revision: 3 }));
      expect(store.list().map((u) => u.unitId)).toEqual(['a', 'b', 'c']);
    });

    it('list() excludes DELETED units', () => {
      const store = makeStore();
      store.push(makePush({ unitId: 'a', contentHash: 'h1', revision: 1 }));
      store.push(makePush({ unitId: 'b', contentHash: 'h2', revision: 2 }));
      store.delete('b');
      expect(store.list().map((u) => u.unitId)).toEqual(['a']);
    });

    it('list() tie-breaks equal revisions by unit id ascending (GAP-4 resolved)', () => {
      const store = makeStore();
      store.push(makePush({ unitId: 'b', contentHash: 'h1', revision: 1 }));
      store.push(makePush({ unitId: 'a', contentHash: 'h2', revision: 1 }));
      store.push(makePush({ unitId: 'c', contentHash: 'h3', revision: 1 }));
      expect(store.list().map((u) => u.unitId)).toEqual(['a', 'b', 'c']);
    });

    it('get(unitId) returns the unit with its graph', () => {
      const store = makeStore();
      store.push(makePush({ unitId: 'u1', contentHash: 'h1', revision: 1 }));
      const unit = store.get('u1');
      expect(unit.unitId).toBe('u1');
      expect(unit.graph).toBeDefined();
    });
  });

  describe('publish', () => {
    it('publish(DRAFT) transitions to PUBLISHED', () => {
      const store = makeStore();
      store.push(makePush({ unitId: 'u1', state: 'DRAFT', contentHash: 'h1', revision: 1 }));
      expect(store.publish('u1').state).toBe('PUBLISHED');
    });

    it('publish(UNPUBLISHED) transitions to PUBLISHED', () => {
      const store = makeStore();
      store.push(makePush({ unitId: 'u1', state: 'PUBLISHED', contentHash: 'h1', revision: 1 }));
      store.unpublish('u1');
      expect(store.publish('u1').state).toBe('PUBLISHED');
    });

    it('publish(PUBLISHED) is a no-op success', () => {
      const store = makeStore();
      store.push(makePush({ unitId: 'u1', state: 'PUBLISHED', contentHash: 'h1', revision: 1 }));
      expect(store.publish('u1').state).toBe('PUBLISHED');
    });
  });

  describe('unpublish', () => {
    it('unpublish(PUBLISHED) transitions to UNPUBLISHED', () => {
      const store = makeStore();
      store.push(makePush({ unitId: 'u1', state: 'PUBLISHED', contentHash: 'h1', revision: 1 }));
      expect(store.unpublish('u1').state).toBe('UNPUBLISHED');
    });

    it('unpublish(DRAFT) is a no-op success', () => {
      const store = makeStore();
      store.push(makePush({ unitId: 'u1', state: 'DRAFT', contentHash: 'h1', revision: 1 }));
      expect(store.unpublish('u1').state).toBe('DRAFT');
    });

    it('unpublish(UNPUBLISHED) is a no-op success', () => {
      const store = makeStore();
      store.push(makePush({ unitId: 'u1', state: 'PUBLISHED', contentHash: 'h1', revision: 1 }));
      store.unpublish('u1');
      expect(store.unpublish('u1').state).toBe('UNPUBLISHED');
    });

    it('unpublish(DELETED) is a no-op success', () => {
      const store = makeStore();
      store.push(makePush({ unitId: 'u1', state: 'PUBLISHED', contentHash: 'h1', revision: 1 }));
      store.delete('u1');
      expect(store.unpublish('u1').state).toBe('DELETED');
    });
  });

  describe('delete', () => {
    it('delete(DRAFT) transitions to DELETED', () => {
      const store = makeStore();
      store.push(makePush({ unitId: 'u1', state: 'DRAFT', contentHash: 'h1', revision: 1 }));
      expect(store.delete('u1').state).toBe('DELETED');
    });

    it('delete(PUBLISHED) transitions to DELETED', () => {
      const store = makeStore();
      store.push(makePush({ unitId: 'u1', state: 'PUBLISHED', contentHash: 'h1', revision: 1 }));
      expect(store.delete('u1').state).toBe('DELETED');
    });

    it('delete(UNPUBLISHED) transitions to DELETED', () => {
      const store = makeStore();
      store.push(makePush({ unitId: 'u1', state: 'PUBLISHED', contentHash: 'h1', revision: 1 }));
      store.unpublish('u1');
      expect(store.delete('u1').state).toBe('DELETED');
    });

    it('delete(DELETED) is a no-op success', () => {
      const store = makeStore();
      store.push(makePush({ unitId: 'u1', state: 'PUBLISHED', contentHash: 'h1', revision: 1 }));
      store.delete('u1');
      expect(store.delete('u1').state).toBe('DELETED');
    });
  });

  describe('updateMetadata', () => {
    it('updateMetadata changes the title', () => {
      const store = makeStore();
      store.push(makePush({ unitId: 'u1', title: 'Old', contentHash: 'h1', revision: 1 }));
      expect(store.updateMetadata('u1', { title: 'New Title' }).title).toBe('New Title');
    });

    it('updateMetadata changes the slug', () => {
      const store = makeStore();
      store.push(makePush({ unitId: 'u1', slug: 'old', contentHash: 'h1', revision: 1 }));
      expect(store.updateMetadata('u1', { slug: 'new-slug' }).slug).toBe('new-slug');
    });
  });

  describe('fail-states', () => {
    it('publish(DELETED) is rejected as an invalid transition (§7.10)', () => {
      const store = makeStore();
      store.push(makePush({ unitId: 'u1', state: 'PUBLISHED', contentHash: 'h1', revision: 1 }));
      store.delete('u1');
      expect(() => store.publish('u1')).toThrow(InvalidStateTransitionError);
    });

    it('get(unknown) is rejected (§7.13)', () => {
      const store = makeStore();
      expect(() => store.get('nope')).toThrow(UnitNotFoundError);
    });

    it('publish(unknown) is rejected (§7.13)', () => {
      const store = makeStore();
      expect(() => store.publish('nope')).toThrow(UnitNotFoundError);
    });

    it('unpublish(unknown) is rejected (§7.13)', () => {
      const store = makeStore();
      expect(() => store.unpublish('nope')).toThrow(UnitNotFoundError);
    });

    it('delete(unknown) is rejected (§7.13)', () => {
      const store = makeStore();
      expect(() => store.delete('nope')).toThrow(UnitNotFoundError);
    });

    it('updateMetadata(unknown) is rejected (§7.13)', () => {
      const store = makeStore();
      expect(() => store.updateMetadata('nope', { title: 'x' })).toThrow(UnitNotFoundError);
    });

    it('updateMetadata to a slug held by another non-DELETED unit is rejected (§7.9)', () => {
      const store = makeStore();
      store.push(makePush({ unitId: 'a', slug: 'x', state: 'PUBLISHED', contentHash: 'h1', revision: 1 }));
      store.push(makePush({ unitId: 'b', slug: 'y', state: 'DRAFT', contentHash: 'h2', revision: 2 }));
      expect(() => store.updateMetadata('b', { slug: 'x' })).toThrow(DuplicateSlugError);
    });

    it('publish creating a duplicate slug is rejected (§7.9)', () => {
      const store = makeStore();
      store.push(makePush({ unitId: 'a', slug: 'x', state: 'PUBLISHED', contentHash: 'h1', revision: 1 }));
      // §7.9 scopes slug-uniqueness enforcement to publish/updateMetadata, so a push
      // may create a DRAFT unit with a duplicate slug; publishing it must be rejected.
      store.push(makePush({ unitId: 'b', slug: 'x', state: 'DRAFT', contentHash: 'h2', revision: 2 }));
      expect(() => store.publish('b')).toThrow(DuplicateSlugError);
    });

    it('get(DELETED) is not found (not recoverable through the normal surface)', () => {
      const store = makeStore();
      store.push(makePush({ unitId: 'u1', state: 'PUBLISHED', contentHash: 'h1', revision: 1 }));
      store.delete('u1');
      expect(() => store.get('u1')).toThrow(UnitNotFoundError);
    });
  });

  describe('adversarial regression — management validation', () => {
    it('updateMetadata on a DELETED unit is rejected (§5.1)', () => {
      const store = makeStore();
      store.push(makePush({ unitId: 'u1', state: 'PUBLISHED', contentHash: 'h1', revision: 1 }));
      store.delete('u1');
      expect(() => store.updateMetadata('u1', { title: 'x' })).toThrow(UnitNotFoundError);
    });

    it('updateMetadata rejects an empty/whitespace slug (§5.4)', () => {
      const store = makeStore();
      store.push(makePush({ unitId: 'u1', contentHash: 'h1', revision: 1 }));
      expect(() => store.updateMetadata('u1', { slug: '   ' })).toThrow(MalformedPushError);
    });

    it('updateMetadata rejects a reserved underscore-prefixed slug (§5.4)', () => {
      const store = makeStore();
      store.push(makePush({ unitId: 'u1', contentHash: 'h1', revision: 1 }));
      expect(() => store.updateMetadata('u1', { slug: '_private' })).toThrow(MalformedPushError);
    });

    it('returns copies so external mutation does not affect the store (§5.3)', () => {
      const store = makeStore();
      store.push(
        makePush({ unitId: 'u1', slug: 'about', state: 'PUBLISHED', contentHash: 'h1', revision: 1 }),
      );
      const got = store.get('u1');
      got.state = 'DELETED';
      got.slug = 'hacked';
      expect(store.get('u1').state).toBe('PUBLISHED');
      expect(store.get('u1').slug).toBe('about');

      const listed = store.list()[0];
      listed.state = 'DELETED';
      expect(store.list()[0].state).toBe('PUBLISHED');

      const served = store.serve('about');
      served.slug = 'hacked';
      expect(store.serve('about').slug).toBe('about');

      const published = store.publish('u1');
      published.state = 'DELETED';
      expect(store.get('u1').state).toBe('PUBLISHED');
    });
  });
});

describe('Unit A — serving (§5.4)', () => {
  it('serves a PUBLISHED unit at its slug', () => {
    const store = makeStore();
    store.push(makePush({ unitId: 'u1', slug: 'about', state: 'PUBLISHED', contentHash: 'h1', revision: 1 }));
    const unit = store.serve('about');
    expect(unit.unitId).toBe('u1');
    expect(unit.state).toBe('PUBLISHED');
  });

  it('returns page-not-found for a DRAFT unit (§7.7)', () => {
    const store = makeStore();
    store.push(makePush({ unitId: 'u1', slug: 'about', state: 'DRAFT', contentHash: 'h1', revision: 1 }));
    expect(() => store.serve('about')).toThrow(PageNotFoundError);
  });

  it('returns page-not-found for an UNPUBLISHED unit (§7.7)', () => {
    const store = makeStore();
    store.push(makePush({ unitId: 'u1', slug: 'about', state: 'PUBLISHED', contentHash: 'h1', revision: 1 }));
    store.unpublish('u1');
    expect(() => store.serve('about')).toThrow(PageNotFoundError);
  });

  it('returns page-not-found for a DELETED unit (§7.7)', () => {
    const store = makeStore();
    store.push(makePush({ unitId: 'u1', slug: 'about', state: 'PUBLISHED', contentHash: 'h1', revision: 1 }));
    store.delete('u1');
    expect(() => store.serve('about')).toThrow(PageNotFoundError);
  });

  it('returns page-not-found for an absent slug (§7.7)', () => {
    const store = makeStore();
    expect(() => store.serve('does-not-exist')).toThrow(PageNotFoundError);
  });
});
