# Unit L — SEO Deferred Feature: Green-Scenario Artifact

- **Date:** 2026-12-23
- **Source:** deferred product feature SEO (`astral-mvp-design.md` §8.2), user
  directive to implement deferred items not dependent on foundation asks.
- **Scenarios verified (10 tests, `tests/unit-l-seo.test.ts`):**
  - `GET /robots.txt` with configured public host -> `text/plain`, `User-agent: *`,
    `Allow: /`, absolute `Sitemap: https://<publicHost>/sitemap.xml`.
  - `GET /robots.txt` without public host -> no `Sitemap:` line.
  - `GET /sitemap.xml` -> `application/xml`, `<urlset>`, home + PUBLISHED public
    units only, XML-escaped, deterministic slug order, excludes authenticated,
    DRAFT, UNPUBLISHED, DELETED units and titles.
  - `GET /sitemap.xml` without public host -> relative locations.
  - Public sitemap excludes authenticated-only units even with an Authorization
    header.
  - Public projection HTML -> escaped `<meta name="description">` from title/slug
    and `<link rel="canonical">` when public origin configured; no script or
    pane/operator/admin chrome.
  - Public projection HTML without public origin -> description present, no
    canonical.
  - `sitemap.xml`/`robots.txt` are reserved slugs; push with `slug: sitemap.xml`
    is refused `public-slug-refused` with no mutation.
- **Red set recorded:** 9 failed / 1 passed before implementation.
- **Validation trio:** `npm test` green (764), `npm run typecheck` clean,
  `npm run build` clean.
- **Boundary:** additive local feature; no foundation source or contract edited;
  remaining deferred features stay deferred.
