/**
 * Astral — public-surface reference listener (Unit F/G, AR-03/AR-04/AR-10).
 *
 * Serves only public routes: `/` (public home HTML/JSON), `/<slug>` /
 * `<slug>.json` (PUBLISHED public/authenticated projection), `/<slug>/<asset-path>`
 * (PUBLISHED assets), reserved `/.well-known/acme-challenge/*` (404). It issues
 * the canonical in-memory guest cookie on public reads and never serves
 * management, MCP, operator, auth/channel/bootstrap routes, or operator
 * cookies.
 */
import { createServer, ServerResponse } from 'node:http';
import { AssetStore, AssetPathTraversalError, InvalidAssetError } from '../domain/assets';
import { PresentationStore, renderPublicProjection } from '../domain/presentation';
import { PublicStore } from '../domain/public';
import { SiteStore } from '../domain/site';
import { HostedUnitStore } from '../domain/store';
import { PageNotFoundError, HostOriginError } from '../domain/types';
import { sanitizeHtml, sanitizeUnit } from '../domain/render';
import { assertSafeContent, SsrfBlockedError } from '../domain/ssrf';
import {
  GUEST_COOKIE_NAME,
  GuestSessionStore,
  GuestSessionError,
  type AuthenticatedViewerRef,
} from '../reference/guest';
import { authenticateNonGuest, OAuthOidcConnector } from '../reference/viewer-auth';
import {
  hostMatches,
  originMatches,
  validateHostSeparation,
} from './hosts';

export interface AstralPublicServerOptions {
  authorizedTokens?: string[];
  store?: HostedUnitStore;
  assetStore?: AssetStore;
  siteStore?: SiteStore;
  publicStore?: PublicStore;
  presentationStore?: PresentationStore;
  guestSessionStore?: GuestSessionStore;
  oidcConnector?: OAuthOidcConnector;
  publicHost?: string;
  appHost?: string;
  operatorHost?: string;
  publicPort?: number;
  appPort?: number;
  operatorPort?: number;
  maxBodyBytes?: number;
}

const CSP =
  "default-src 'none'; style-src 'self'; img-src 'self'; script-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'";

const RESERVED_ROUTE_PREFIXES = [
  '/mcp',
  '/auth/',
  '/channel/',
  '/bootstrap/',
  '/.well-known/acme-challenge/',
  '/_astral/',
  '/_operator/',
];

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function publicHtmlHeaders(): Record<string, string> {
  return {
    'Content-Type': 'text/html; charset=utf-8',
    'Content-Security-Policy': CSP,
    'Referrer-Policy': 'no-referrer',
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'no-store',
  };
}

function sendHtml(
  res: ServerResponse,
  status: number,
  html: string,
  extraHeaders: Record<string, string | string[]> = {},
): void {
  res.writeHead(status, { ...publicHtmlHeaders(), ...extraHeaders });
  res.end(html);
}

function sendJson(
  res: ServerResponse,
  status: number,
  body: unknown,
  extraHeaders: Record<string, string | string[]> = {},
): void {
  res.writeHead(status, { 'Content-Type': 'application/json', ...extraHeaders });
  res.end(JSON.stringify(body));
}

function sendError(res: ServerResponse, status: number, message: string, extraHeaders: Record<string, string | string[]> = {}): void {
  sendJson(res, status, { error: message }, extraHeaders);
}

function escapeXml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function sendText(
  res: ServerResponse,
  status: number,
  contentType: string,
  body: string,
): void {
  res.writeHead(status, {
    'Content-Type': contentType,
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function parseCookies(header: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const eq = part.indexOf('=');
    if (eq === -1) continue;
    const k = part.slice(0, eq).trim();
    const v = part.slice(eq + 1).trim();
    if (k) out[k] = v;
  }
  return out;
}

function authenticatedViewer(
  req: { headers: Record<string, string | string[] | undefined> },
  connector?: OAuthOidcConnector,
): AuthenticatedViewerRef | undefined {
  const auth = req.headers.authorization;
  if (typeof auth !== 'string' || !connector) return undefined;
  const match = /^Bearer\s+(.+)$/.exec(auth);
  if (!match) return undefined;
  try {
    return authenticateNonGuest(match[1], connector);
  } catch {
    return undefined;
  }
}

function canSeeUnit(
  unit: { visibility?: 'public' | 'authenticated' },
  viewer: AuthenticatedViewerRef | undefined,
): boolean {
  const visibility = unit.visibility ?? 'public';
  return visibility === 'public' || viewer !== undefined;
}

function publishedUnits(
  store: HostedUnitStore,
  viewer: AuthenticatedViewerRef | undefined,
) {
  return store
    .list()
    .filter((u) => u.state === 'PUBLISHED' && canSeeUnit(u, viewer))
    .sort((a, b) => a.revision - b.revision || a.unitId.localeCompare(b.unitId));
}

function buildHomeJson(
  store: HostedUnitStore,
  siteStore: SiteStore,
  viewer: AuthenticatedViewerRef | undefined,
) {
  const cfg = siteStore.getConfig();
  const units = publishedUnits(store, viewer).map((u) => ({
    slug: u.slug,
    ...(u.title !== undefined ? { title: u.title } : {}),
  }));
  const publishedSlugs = new Set(units.map((u) => u.slug));
  const nav = (cfg.nav ?? units).filter((l) => publishedSlugs.has(l.slug));
  return { ...(cfg.title !== undefined ? { title: cfg.title } : {}), units, nav };
}

function renderHomeHtml(
  store: HostedUnitStore,
  siteStore: SiteStore,
  viewer: AuthenticatedViewerRef | undefined,
): string {
  const cfg = siteStore.getConfig();
  const units = publishedUnits(store, viewer);
  const title = cfg.title ?? 'Astral';
  const items = units
    .map((u) => {
      const text =
        u.graph.nodes.find((n) => n.type === 'text' && typeof n.content === 'string')
          ?.content ?? '';
      const preview = sanitizeHtml(String(text)).slice(0, 400);
      const label = escapeHtml(u.title ?? u.slug);
      return `<li><a href="/${escapeHtml(u.slug)}">${label}</a>${
        preview ? `<p>${preview}</p>` : ''
      }</li>`;
    })
    .join('');
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${escapeHtml(
    title,
  )}</title></head><body><main class="public-home"><h1>${escapeHtml(
    title,
  )}</h1><nav><ul>${items}</ul></nav></main></body></html>`;
}

export function createAstralPublicServer(
  options: AstralPublicServerOptions = {},
): ReturnType<typeof createServer> {
  validateHostSeparation(options);
  const store =
    options.store ?? new HostedUnitStore({ authorizedTokens: options.authorizedTokens ?? [] });
  const assetStore = options.assetStore ?? new AssetStore(store);
  const siteStore = options.siteStore ?? new SiteStore(store);
  const publicStore = options.publicStore ?? new PublicStore();
  void publicStore;
  const presentationStore =
    options.presentationStore ?? new PresentationStore(store);
  const guestSessions =
    options.guestSessionStore ??
    new GuestSessionStore({ secure: false });
  const seoOrigin = options.publicHost
    ? `https://${options.publicHost}`
    : undefined;

  return createServer(async (req, res) => {
    try {
      if (options.publicHost) {
        if (!hostMatches(req.headers.host, options.publicHost)) {
          sendError(res, 403, 'host-origin-refused');
          return;
        }
        if (req.headers.origin && !originMatches(req.headers.origin, options.publicHost)) {
          sendError(res, 403, 'host-origin-refused');
          return;
        }
      }

      const rawUrl = req.url ?? '/';
      const qIndex = rawUrl.indexOf('?');
      const path = qIndex === -1 ? rawUrl : rawUrl.slice(0, qIndex);
      const query = qIndex === -1 ? '' : rawUrl.slice(qIndex + 1);

      if (req.method !== 'GET') {
        sendError(res, 404, 'not found');
        return;
      }

      // Reserved route namespaces never fall through to unit/asset serving.
      if (
        path === '/mcp' ||
        path === '/_astral' ||
        path === '/_operator' ||
        path.startsWith('/_') ||
        RESERVED_ROUTE_PREFIXES.some((p) => path === p || path.startsWith(p)) ||
        path === '/.well-known' ||
        path.startsWith('/.well-known/')
      ) {
        sendError(res, 404, 'not found');
        return;
      }

      // SEO public resources (deferred SEO feature, implemented locally).
      if (path === '/robots.txt') {
        const lines = ['User-agent: *', 'Allow: /'];
        if (seoOrigin) lines.push(`Sitemap: ${seoOrigin}/sitemap.xml`);
        sendText(res, 200, 'text/plain; charset=utf-8', lines.join('\n') + '\n');
        return;
      }
      if (path === '/sitemap.xml') {
        const publicUnits = store
          .list()
          .filter(
            (u) => u.state === 'PUBLISHED' && (u.visibility ?? 'public') === 'public',
          )
          .sort((a, b) => (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0));
        const locs = [
          seoOrigin ? `${seoOrigin}/` : '/',
          ...publicUnits.map((u) =>
            seoOrigin ? `${seoOrigin}/${u.slug}` : `/${u.slug}`,
          ),
        ];
        const body =
          '<?xml version="1.0" encoding="UTF-8"?>' +
          '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
          locs.map((loc) => `<url><loc>${escapeXml(loc)}</loc></url>`).join('') +
          '</urlset>';
        sendText(res, 200, 'application/xml; charset=utf-8', body);
        return;
      }

      // Guest session cookie lifecycle + authenticated OIDC viewer seam.
      const publicHost = options.publicHost ?? 'public.astral.local';
      const cookies = parseCookies(
        typeof req.headers.cookie === 'string' ? req.headers.cookie : undefined,
      );
      const guestToken = cookies[GUEST_COOKIE_NAME];
      let setCookie: string | undefined;
      if (guestToken !== undefined) {
        try {
          guestSessions.validate(guestToken, publicHost);
        } catch (err) {
          const reason =
            err instanceof GuestSessionError ? err.reason : 'guest-session-invalid';
          sendError(res, 401, reason);
          return;
        }
      } else {
        const issued = guestSessions.issue(publicHost);
        setCookie = issued.cookie;
      }
      const extra: Record<string, string | string[]> = setCookie
        ? { 'Set-Cookie': setCookie }
        : {};
      const authViewer = authenticatedViewer(req, options.oidcConnector);

      if (path === '/') {
        const wantsJson =
          query.split('&').includes('format=json') ||
          (typeof req.headers.accept === 'string' &&
            req.headers.accept.toLowerCase().includes('application/json'));
        if (wantsJson) {
          sendJson(res, 200, buildHomeJson(store, siteStore, authViewer), {
            'Cache-Control': 'no-store',
            'X-Content-Type-Options': 'nosniff',
            'Referrer-Policy': 'no-referrer',
            ...extra,
          });
        } else {
          sendHtml(res, 200, renderHomeHtml(store, siteStore, authViewer), extra);
        }
        return;
      }

      const segments = path.slice(1).split('/');
      let slug: string;
      try {
        slug = decodeURIComponent(segments[0]);
      } catch {
        sendError(res, 400, 'malformed request', extra);
        return;
      }

      if (segments.length === 1 || (segments.length === 2 && segments[1] === '')) {
        const isJson = slug.endsWith('.json');
        const unitSlug = isJson ? slug.slice(0, -'.json'.length) : slug;
        const unit = store.serve(unitSlug);
        if (!canSeeUnit(unit, authViewer)) {
          // Non-enumerating 404 for authenticated-only units to guests.
          sendError(res, 404, 'page not found', extra);
          return;
        }
        const sanitized = sanitizeUnit(unit);
        for (const node of sanitized.graph.nodes) {
          if (node.type === 'text' && typeof node.content === 'string') {
            assertSafeContent(node.content);
          }
        }
        if (isJson) {
          sendJson(res, 200, sanitized, {
            'Cache-Control': 'no-store',
            'X-Content-Type-Options': 'nosniff',
            'Referrer-Policy': 'no-referrer',
            ...extra,
          });
        } else {
          const presentation = presentationStore.getPresentation(unit.unitId);
          const projected = renderPublicProjection(sanitized, presentation, {
            origin: seoOrigin,
          });
          sendHtml(res, 200, projected.html, { ...projected.headers, ...extra });
        }
        return;
      }

      // Asset route: GET /<slug>/<asset-path>; visibility + PUBLISHED gating.
      const unitForAsset = store.serve(slug);
      if (!canSeeUnit(unitForAsset, authViewer)) {
        sendError(res, 404, 'page not found', extra);
        return;
      }
      const assetPath = segments.slice(1).join('/');
      const asset = assetStore.serveAsset(slug, assetPath);
      if (typeof asset.content === 'string') {
        assertSafeContent(asset.content);
      }
      res.writeHead(200, {
        'Content-Type': asset.contentType ?? 'application/octet-stream',
        'X-Content-Type-Options': 'nosniff',
        'Referrer-Policy': 'no-referrer',
        'Cache-Control': 'public, max-age=86400',
        ...extra,
      });
      if (typeof asset.content === 'string') {
        res.end(asset.content);
      } else {
        res.end(Buffer.from(asset.content as unknown as Uint8Array));
      }
    } catch (err) {
      if (err instanceof PageNotFoundError) {
        sendError(res, 404, 'page not found');
        return;
      }
      if (err instanceof AssetPathTraversalError || err instanceof InvalidAssetError) {
        sendError(res, 400, 'invalid asset path');
        return;
      }
      if (err instanceof SsrfBlockedError) {
        sendError(res, 400, 'content references an internal address');
        return;
      }
      if (err instanceof HostOriginError) {
        sendError(res, 403, 'host-origin-refused');
        return;
      }
      console.error('Astral public request failed:', err);
      sendError(res, 400, 'bad request');
    }
  });
}
