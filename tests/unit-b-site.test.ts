import { describe, it, expect } from 'vitest';
import { SiteStore } from '../src/domain/site';
import { makePush, makeStore } from './helpers';

/**
 * Unit B — §5.7 site-level home + navigation.
 *
 * A site-level home lists the PUBLISHED units (their titles/slugs) and the
 * navigation links between them. This is the minimal business-site shell
 * (home + nav over published content).
 *
 * Happy-path states covered:
 *   - getHome lists PUBLISHED units with their titles/slugs
 *   - getHome orders PUBLISHED units by monotonic revision ascending
 *   - getHome provides navigation links over the published content
 *   - getHome reflects the configured site title
 *   - getHome with no PUBLISHED units -> empty units + nav
 *   - setConfig/getConfig round-trip the site config
 *
 * Fail-states covered:
 *   - getHome excludes DRAFT / UNPUBLISHED / DELETED units (only PUBLISHED)
 */
describe('Unit B — site-level home + navigation (§5.7)', () => {
  describe('getHome', () => {
    it('lists PUBLISHED units with their titles and slugs', () => {
      const store = makeStore();
      store.push(
        makePush({ unitId: 'a', slug: 'about', title: 'About', state: 'PUBLISHED', contentHash: 'h1', revision: 1 }),
      );
      store.push(
        makePush({ unitId: 'b', slug: 'contact', title: 'Contact', state: 'PUBLISHED', contentHash: 'h2', revision: 2 }),
      );
      const home = new SiteStore(store).getHome();
      expect(home.units).toEqual([
        { slug: 'about', title: 'About' },
        { slug: 'contact', title: 'Contact' },
      ]);
    });

    it('orders PUBLISHED units by monotonic revision ascending', () => {
      const store = makeStore();
      store.push(
        makePush({ unitId: 'b', slug: 'b', title: 'B', state: 'PUBLISHED', contentHash: 'h1', revision: 2 }),
      );
      store.push(
        makePush({ unitId: 'a', slug: 'a', title: 'A', state: 'PUBLISHED', contentHash: 'h2', revision: 1 }),
      );
      const home = new SiteStore(store).getHome();
      expect(home.units.map((u) => u.slug)).toEqual(['a', 'b']);
    });

    it('provides navigation links over the published content', () => {
      const store = makeStore();
      store.push(
        makePush({ unitId: 'a', slug: 'about', title: 'About', state: 'PUBLISHED', contentHash: 'h1', revision: 1 }),
      );
      store.push(
        makePush({ unitId: 'b', slug: 'contact', title: 'Contact', state: 'PUBLISHED', contentHash: 'h2', revision: 2 }),
      );
      const home = new SiteStore(store).getHome();
      expect(home.nav.map((l) => l.slug)).toEqual(['about', 'contact']);
    });

    it('excludes DRAFT / UNPUBLISHED / DELETED units (only PUBLISHED)', () => {
      const store = makeStore();
      store.push(
        makePush({ unitId: 'a', slug: 'pub', title: 'Pub', state: 'PUBLISHED', contentHash: 'h1', revision: 1 }),
      );
      store.push(
        makePush({ unitId: 'b', slug: 'draft', title: 'Draft', state: 'DRAFT', contentHash: 'h2', revision: 2 }),
      );
      store.push(
        makePush({ unitId: 'c', slug: 'unpub', title: 'Unpub', state: 'PUBLISHED', contentHash: 'h3', revision: 3 }),
      );
      store.unpublish('c');
      store.push(
        makePush({ unitId: 'd', slug: 'del', title: 'Del', state: 'PUBLISHED', contentHash: 'h4', revision: 4 }),
      );
      store.delete('d');
      const home = new SiteStore(store).getHome();
      expect(home.units.map((u) => u.slug)).toEqual(['pub']);
      expect(home.nav.map((l) => l.slug)).toEqual(['pub']);
    });

    it('reflects the configured site title', () => {
      const store = makeStore();
      store.push(
        makePush({ unitId: 'a', slug: 'about', title: 'About', state: 'PUBLISHED', contentHash: 'h1', revision: 1 }),
      );
      const site = new SiteStore(store, { title: 'Acme Corp' });
      expect(site.getHome().title).toBe('Acme Corp');
    });

    it('returns empty units and nav when there are no PUBLISHED units', () => {
      const store = makeStore();
      const home = new SiteStore(store).getHome();
      expect(home.units).toEqual([]);
      expect(home.nav).toEqual([]);
    });
  });

  describe('setConfig / getConfig', () => {
    it('round-trips the site config', () => {
      const store = makeStore();
      const site = new SiteStore(store);
      const cfg = site.setConfig({ title: 'Acme Corp', nav: [{ slug: 'about', title: 'About' }] });
      expect(cfg.title).toBe('Acme Corp');
      expect(site.getConfig().title).toBe('Acme Corp');
      expect(site.getConfig().nav).toEqual([{ slug: 'about', title: 'About' }]);
    });
  });
});
