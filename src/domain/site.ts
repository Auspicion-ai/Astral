/**
 * Astral — Unit B site-level home + navigation (§5.7).
 *
 * A site-level home lists the PUBLISHED units (their titles/slugs) and the
 * navigation links between them — the minimal business-site shell.
 */
import { HostedUnitStore } from './store';

/** A navigation link (a published unit's slug + optional title). */
export interface SiteLink {
  slug: string;
  title?: string;
}

/** The site-level home page (§5.7). */
export interface HomePage {
  title?: string;
  units: SiteLink[];
  nav: SiteLink[];
}

/** Site-level configuration (title + optional nav overrides). */
export interface SiteConfig {
  title?: string;
  nav?: SiteLink[];
}

/** Thrown when a site config is not a plain object (→ HTTP 400). */
export class MalformedSiteConfigError extends Error {
  constructor(message = 'Malformed site config') {
    super(message);
    this.name = 'MalformedSiteConfigError';
  }
}

/** Site-level home + navigation over the hosted-unit store. */
export class SiteStore {
  private readonly store: HostedUnitStore;
  private config: SiteConfig;

  constructor(store: HostedUnitStore, config: SiteConfig = {}) {
    this.store = store;
    this.config = { ...config };
  }

  /** §5.7 — build the home page from the PUBLISHED units + configured nav. */
  getHome(): HomePage {
    const published = this.store
      .list()
      .filter((u) => u.state === 'PUBLISHED')
      .sort((a, b) => a.revision - b.revision || a.unitId.localeCompare(b.unitId));
    const units: SiteLink[] = published.map((u) => ({ slug: u.slug, title: u.title }));
    // §5.7 — nav is validated against the PUBLISHED set: configured nav entries
    // that reference a DRAFT/UNPUBLISHED/DELETED/nonexistent slug are dropped.
    const publishedSlugs = new Set(published.map((u) => u.slug));
    const nav: SiteLink[] = (this.config.nav ?? units).filter((l) =>
      publishedSlugs.has(l.slug),
    );
    return { title: this.config.title, units, nav };
  }

  /**
   * §5.7 — set the site config; returns the stored config.
   *
   * H4 — a non-object config (e.g. a string, which would spread into a
   * character-indexed object) is rejected with a typed `MalformedSiteConfigError`
   * rather than stored as-is.
   */
  setConfig(config: SiteConfig): SiteConfig {
    if (config == null || typeof config !== 'object' || Array.isArray(config)) {
      throw new MalformedSiteConfigError();
    }
    this.config = { ...config };
    return { ...this.config };
  }

  /** §5.7 — read the current site config. */
  getConfig(): SiteConfig {
    return { ...this.config };
  }
}
