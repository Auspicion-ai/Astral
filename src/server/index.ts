/**
 * Astral — Unit A core webhost HTTP server.
 *
 * A thin HTTP wiring over the hosted-unit store: serves PUBLISHED units at
 * `GET /<slug>` (§5.4) and exposes the push + management surface (§5.2, §5.3).
 * The domain logic lives in `src/domain/*`; this file only wires it to HTTP.
 *
 * The `/_astral/*` management surface is gated behind the same `authorizedTokens`
 * mechanism used for push (§5.3): a request without a valid bearer token is
 * rejected with HTTP 401.
 */
import { createServer, IncomingMessage, ServerResponse } from 'node:http';
import { randomUUID } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import {
  AssetPathTraversalError,
  AssetStore,
  InvalidAssetError,
} from '../domain/assets';
import {
  InvalidTlsConfigError,
  InvalidTlsModeError,
  MalformedDomainError,
  PublicStore,
  TlsConfig,
  TlsRequiredError,
  TrustedProxyRefusedError,
} from '../domain/public';
import {
  OperatorAuthError,
  OperatorAuthGate,
  OperatorPaneRegistry,
  registerAstralOperatorPanels,
} from '../reference/operator-panes';
import { createAstralPublicServer } from './public-server';
import { hostMatches, originMatches, validateHostSeparation } from './hosts';
export { createAstralPublicServer } from './public-server';
export { validateHostSeparation } from './hosts';
import { renderUnit, sanitizeUnit } from '../domain/render';
import { MalformedSiteConfigError, SiteConfig, SiteStore } from '../domain/site';
import { HostedUnitStore } from '../domain/store';
import {
  AstralMcpServer,
  McpArgumentError,
  McpToolNotAvailableError,
  UnknownMcpToolError,
} from '../mcp/server';
import { handleMcpRequest, JsonRpcMessage } from '../mcp/protocol';
import { assertSafeContent, SsrfBlockedError } from '../domain/ssrf';
import {
  AuthorizedCredential,
  DeletedUnitPushError,
  DuplicateSlugError,
  HostOriginError,
  InsufficientPushScopeError,
  InvalidStateTransitionError,
  MalformedGraphError,
  MalformedPushError,
  PageNotFoundError,
  PushRequest,
  StalePushError,
  SUPPORTED_SCHEMA_VERSION,
  UnauthorizedPushError,
  UnitNotFoundError,
  UnsupportedSchemaVersionError,
} from '../domain/types';

/** Default cap on a management/push request body (bytes). */
export const DEFAULT_MAX_BODY_BYTES = 1024 * 1024; // 1 MiB

/** Generate an MCP streamable-http session id (returned on `initialize`). */
function createMcpSessionId(): string {
  return randomUUID();
}

/** Thrown when a request body exceeds the configured cap (→ HTTP 413). */
export class BodyTooLargeError extends Error {
  constructor(message = 'Request body too large') {
    super(message);
    this.name = 'BodyTooLargeError';
  }
}

/** Options for `createAstralServer`. */
export interface AstralServerOptions {
  /** Tokens accepted as known suite tools for the `/_astral/*` surface (§7.2). */
  authorizedTokens?: string[];
  /** Scoped suite service credentials (AR-07). */
  authorizedCredentials?: AuthorizedCredential[];
  /** An existing store to wire (defaults to a fresh store with the tokens). */
  store?: HostedUnitStore;
  /** An existing asset store to wire (defaults to one over the store, §5.6). */
  assetStore?: AssetStore;
  /** An existing site store to wire (defaults to one over the store, §5.7). */
  siteStore?: SiteStore;
  /** An existing public-serving store to wire (defaults to a fresh one, §5.8). */
  publicStore?: PublicStore;
  /** Maximum accepted request body size in bytes (default 1 MiB). */
  maxBodyBytes?: number;
  /** Host separation (AR-04). */
  publicHost?: string;
  appHost?: string;
  operatorHost?: string;
  publicPort?: number;
  appPort?: number;
  operatorPort?: number;
  /** Operator auth gate / registry for privileged operator-origin panes. */
  operatorGate?: OperatorAuthGate;
  operatorRegistry?: OperatorPaneRegistry;
  /** Internal surface selector: combined legacy harness vs app/operator. */
  surface?: 'combined' | 'app';
}

export type AstralAppServerOptions = Omit<AstralServerOptions, 'surface'>;

/** Create the app/operator surface listener (no public unit serving). */
export function createAstralAppServer(
  options: AstralAppServerOptions = {},
): ReturnType<typeof createServer> {
  return createAstralServer({ ...options, surface: 'app' });
}

/**
 * Create an Astral core webhost HTTP server. The returned server is NOT
 * listening; callers (or the CLI entry) must call `server.listen()`.
 */
export function createAstralServer(options: AstralServerOptions = {}): ReturnType<typeof createServer> {
  validateHostSeparation(options);
  const surface = options.surface ?? 'combined';
  const tokens = new Set(options.authorizedTokens ?? []);
  const credentials = options.authorizedCredentials ?? [];
  const knownCredentialTokens = new Set<string>([
    ...tokens,
    ...credentials.map((c) => c.token),
  ]);
  const store =
    options.store ??
    new HostedUnitStore({
      authorizedTokens: [...tokens],
      authorizedCredentials: credentials,
    });
  const assetStore = options.assetStore ?? new AssetStore(store);
  const siteStore = options.siteStore ?? new SiteStore(store);
  const publicStore = options.publicStore ?? new PublicStore();
  const maxBodyBytes = options.maxBodyBytes ?? DEFAULT_MAX_BODY_BYTES;
  const operatorRegistry =
    options.operatorRegistry ??
    registerAstralOperatorPanels(new OperatorPaneRegistry());
  const operatorGate =
    options.operatorGate ??
    (options.operatorHost
      ? new OperatorAuthGate({
          operatorHost: options.operatorHost,
          operatorOrigin: `https://${options.operatorHost}`,
        })
      : undefined);

  // §5.9 — the MCP dispatch surface over the same domain stores. The MCP server
  // uses the first authorized credential token (legacy or scoped) as its push
  // credential; with none, push/edit fail with UnauthorizedPushError.
  const mcpCredentialToken =
    [...tokens][0] ?? credentials[0]?.token;
  const mcp = new AstralMcpServer({
    store,
    assetStore,
    siteStore,
    publicStore,
    authToken: mcpCredentialToken,
    authorizedCredentials: credentials,
  });

  function bearerToken(req: IncomingMessage): string | undefined {
    const header = req.headers.authorization;
    if (!header) return undefined;
    const match = /^Bearer\s+(.+)$/.exec(header);
    return match ? match[1] : undefined;
  }

  /** §5.3 — a `/_astral/*` request must carry a known bearer token. */
  function isAuthorized(req: IncomingMessage): boolean {
    const token = bearerToken(req);
    return token !== undefined && knownCredentialTokens.has(token);
  }

  function readBody(req: IncomingMessage): Promise<string> {
    return new Promise((resolve, reject) => {
      let data = '';
      let size = 0;
      let tooLarge = false;
      req.on('data', (chunk) => {
        if (tooLarge) return;
        size += chunk.length;
        if (size > maxBodyBytes) {
          tooLarge = true;
          reject(new BodyTooLargeError());
          // Drain the rest of the request so the connection can be closed
          // cleanly after the 413 response is sent.
          req.resume();
          return;
        }
        data += chunk;
      });
      req.on('end', () => resolve(data));
      req.on('error', reject);
    });
  }

  function sendJson(res: ServerResponse, status: number, body: unknown): void {
    res.writeHead(status, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(body));
  }

  function sendError(res: ServerResponse, status: number, message: string): void {
    sendJson(res, status, { error: message });
  }

  /**
   * §5.4/§7.4/§7.5 — serve a PUBLISHED unit at its slug: content is sanitized
   * (XSS) and scanned for internal/private references (SSRF) before serving.
   */
  /**
   * §5.4 — serve a PUBLISHED unit at its slug as rendered HTML (SSR) so the
   * browser can render the page. Content is sanitized (XSS, §7.4) and scanned
   * for internal/private references (SSRF, §7.5) before rendering.
   */
  function serveUnit(res: ServerResponse, slug: string): void {
    const unit = store.serve(slug);
    const sanitized = sanitizeUnit(unit);
    // §7.5 — reject content that would trigger a fetch to an internal address.
    for (const node of sanitized.graph.nodes) {
      if (node.type === 'text' && typeof node.content === 'string') {
        assertSafeContent(node.content);
      }
    }
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(renderUnit(sanitized));
  }

  /**
   * §5.4 — serve a PUBLISHED unit's raw graph + metadata as JSON. This is the
   * explicit request for the Provident graph (services that only want the data,
   * not the rendered page). Content is still sanitized (XSS, §7.4) and scanned
   * for internal/private references (SSRF, §7.5).
   */
  function serveUnitJson(res: ServerResponse, slug: string): void {
    const unit = store.serve(slug);
    const sanitized = sanitizeUnit(unit);
    for (const node of sanitized.graph.nodes) {
      if (node.type === 'text' && typeof node.content === 'string') {
        assertSafeContent(node.content);
      }
    }
    sendJson(res, 200, sanitized);
  }

  return createServer(async (req, res) => {
    // Use the raw request target (not URL-normalized) so `..` traversal in an
    // asset path is preserved for §7.6 rejection rather than collapsed.
    const rawUrl = req.url ?? '/';
    const queryIndex = rawUrl.indexOf('?');
    const path = queryIndex === -1 ? rawUrl : rawUrl.slice(0, queryIndex);

    try {
      // AR-04 — host isolation checks when hosts are configured.
      const isOperatorPath = path === '/_operator' || path.startsWith('/_operator/');
      if (surface === 'app' || options.publicHost || options.appHost || options.operatorHost) {
        if (isOperatorPath) {
          if (options.operatorHost && !hostMatches(req.headers.host, options.operatorHost)) {
            sendError(res, 403, 'host-origin-refused');
            return;
          }
        } else if (options.appHost && !hostMatches(req.headers.host, options.appHost)) {
          sendError(res, 403, 'host-origin-refused');
          return;
        }
      }

      // Operator-origin privileged routes (never public/app-origin).
      if (isOperatorPath) {
        if (!operatorGate) {
          sendError(res, 401, 'admin-auth-required');
          return;
        }
        if (req.headers.origin !== undefined && options.operatorHost) {
          if (!originMatches(req.headers.origin, options.operatorHost)) {
            sendError(res, 403, 'admin-origin-required');
            return;
          }
        }
        try {
          operatorGate.authorize({
            host: req.headers.host,
            origin: req.headers.origin,
            cookieHeader: typeof req.headers.cookie === 'string' ? req.headers.cookie : undefined,
            csrfToken:
              typeof req.headers['x-provident-csrf'] === 'string'
                ? req.headers['x-provident-csrf']
                : undefined,
            reauthRequired: true,
            requiredRoles: ['admin'],
            requiredScopes: ['operator:security-config'],
            operation: path,
          });
        } catch (err) {
          if (err instanceof OperatorAuthError) {
            const status =
              err.reason === 'admin-auth-required' || err.reason === 'admin-required'
                ? 401
                : 403;
            sendError(res, status, err.reason);
            return;
          }
          throw err;
        }
        if (req.method === 'GET' && path === '/_operator/astral/panels') {
          sendJson(res, 200, { panels: operatorRegistry.listPanels() });
          return;
        }
        if (req.method === 'GET' && path === '/_operator/astral/domain') {
          sendJson(res, 200, publicStore.getPublicStatus());
          return;
        }
        if (req.method === 'POST' && path === '/_operator/astral/domain') {
          const body = JSON.parse(await readBody(req)) as { domain?: string };
          sendJson(res, 200, publicStore.setCustomDomain(body.domain ?? ''));
          return;
        }
        if (req.method === 'GET' && path === '/_operator/astral/tls') {
          sendJson(res, 200, publicStore.getPublicStatus());
          return;
        }
        if (req.method === 'POST' && path === '/_operator/astral/tls') {
          const body = JSON.parse(await readBody(req)) as TlsConfig;
          sendJson(res, 200, publicStore.configureTls(body));
          return;
        }
        if (req.method === 'POST' && path === '/_operator/astral/bridge-config') {
          JSON.parse((await readBody(req)) || '{}');
          sendJson(res, 200, {
            accepted: true,
            configured: false,
            note: 'Firmament bridge configuration is a GUI-only operator seam; tunnel is host-owned',
          });
          return;
        }
        if (path.startsWith('/_operator/astral/encrypted-session')) {
          sendJson(res, 200, {
            configured: false,
            deferred: true,
            note: 'E2E encrypted-session key lifecycle is open/deferred (firmament.md §7.4)',
          });
          return;
        }
        if (path.startsWith('/_operator/astral/offline-cache')) {
          sendJson(res, 200, {
            supported: false,
            deferred: true,
            note: 'Offline fallback cache is deferred in phase 1 (D-AST-08)',
          });
          return;
        }
        sendError(res, 404, 'unknown operator route');
        return;
      }

      // App surface never serves public unit/home/asset routes (AR-04).
      if (surface === 'app') {
        if (path === '/mcp') {
          // handled below (MCP endpoint)
        } else if (!path.startsWith('/_astral/')) {
          sendError(res, 404, 'not found');
          return;
        }
      }

      // §5.7 — site-level home at the root path (legacy combined harness only).
      if (surface !== 'app' && req.method === 'GET' && path === '/') {
        sendJson(res, 200, siteStore.getHome());
        return;
      }

      // §5.9 — standard MCP protocol endpoint (JSON-RPC 2.0 over streamable-http),
      // consumed by MCP clients (e.g. the DeepSeek Harness dsh-mcp-client).
      if (path === '/mcp') {
        if (!isAuthorized(req)) {
          sendError(res, 401, 'unauthorized');
          return;
        }
        // The MCP streamable-http client opens a GET SSE stream after
        // `notifications/initialized` for server-initiated messages. Keep it
        // open with a periodic heartbeat; the client uses POST for requests.
        if (req.method === 'GET') {
          res.writeHead(200, {
            'Content-Type': 'text/event-stream',
            'Cache-Control': 'no-cache',
            Connection: 'keep-alive',
          });
          res.write(': connected\n\n');
          const heartbeat = setInterval(() => {
            res.write(': ping\n\n');
          }, 15000);
          req.on('close', () => clearInterval(heartbeat));
          return;
        }
        if (req.method === 'POST') {
          const raw = await readBody(req);
          const message = JSON.parse(raw) as JsonRpcMessage;
          const response = handleMcpRequest(mcp, message);
          if (response === null) {
            // A notification — no response body (202 Accepted).
            res.writeHead(202, { 'Content-Type': 'application/json' });
            res.end();
            return;
          }
          // §5.9 — return a session id on `initialize` so the client can send
          // it back on subsequent requests (MCP streamable-http session).
          const headers: Record<string, string> = { 'Content-Type': 'application/json' };
          if (message.method === 'initialize') {
            headers['mcp-session-id'] = createMcpSessionId();
          }
          res.writeHead(200, headers);
          res.end(JSON.stringify(response));
          return;
        }
        sendError(res, 405, 'method not allowed');
        return;
      }

      // §5.4/§5.6 — serve a PUBLISHED unit at its slug, or an asset at
      // `GET /<slug>/<asset-path>` (legacy combined harness only).
      if (surface !== 'app' && req.method === 'GET' && path !== '/' && !path.startsWith('/_')) {
        const segments = path.slice(1).split('/');
        // §5.4.1 — a trailing slash on a unit URL is treated as the unit route.
        if (segments.length === 1 || (segments.length === 2 && segments[1] === '')) {
          const rawSlug = decodeURIComponent(segments[0]);
          // §5.4 — `GET /<slug>` serves rendered HTML (SSR); `GET /<slug>.json`
          // is the explicit request for the raw Provident graph + metadata.
          if (rawSlug.endsWith('.json')) {
            serveUnitJson(res, rawSlug.slice(0, -'.json'.length));
          } else {
            serveUnit(res, rawSlug);
          }
          return;
        }
        // §5.6 — asset request: GET /<slug>/<asset-path> (PUBLISHED only).
        // The path is passed raw; `serveAsset` normalizes (decodes) it once.
        const slug = decodeURIComponent(segments[0]);
        const assetPath = segments.slice(1).join('/');
        const asset = assetStore.serveAsset(slug, assetPath);
        // §7.5 — scan asset content for internal/private references. Binary
        // content is scanned via its UTF-8 view; serving keeps raw bytes.
        const content = asset.content ?? asset.contentBytes ?? '';
        if (typeof content === 'string') {
          assertSafeContent(content);
        } else {
          assertSafeContent(Buffer.from(content).toString('utf8'));
        }
        res.writeHead(200, {
          'Content-Type': asset.contentType ?? 'application/octet-stream',
          // §7.4 — never let the browser sniff a client-controlled content type.
          'X-Content-Type-Options': 'nosniff',
        });
        res.end(content);
        return;
      }

      // Management + push surface under /_astral/... (§5.3, gated by token).
      if (path.startsWith('/_astral/')) {
        if (!isAuthorized(req)) {
          sendError(res, 401, 'unauthorized');
          return;
        }
        const action = path.slice('/_astral/'.length);
        // §5.9 — MCP dispatch: POST /_astral/mcp { tool, args? } → { result }.
        if (req.method === 'POST' && action === 'mcp') {
          const body = JSON.parse(await readBody(req)) as {
            tool?: string;
            args?: unknown;
          };
          if (typeof body.tool !== 'string' || body.tool.length === 0) {
            sendError(res, 400, 'missing tool');
            return;
          }
          try {
            const result = mcp.callTool(
              body.tool,
              (body.args ?? {}) as Record<string, unknown>,
            );
            sendJson(res, 200, { result });
          } catch (err) {
            // §7.8 — a security-config tool is not available via MCP.
            if (err instanceof McpToolNotAvailableError) {
              sendError(res, 400, err.message);
              return;
            }
            if (err instanceof UnknownMcpToolError) {
              sendError(res, 404, 'unknown tool');
              return;
            }
            // Domain errors (unknown unit, stale push, traversal, ...) are
            // mapped to their existing HTTP statuses by the outer handler.
            throw err;
          }
          return;
        }
        if (req.method === 'POST' && action === 'push') {
          const body = JSON.parse(await readBody(req)) as PushRequest;
          // AR-07 — transport credential only; never trust body authToken.
          const token = bearerToken(req);
          body.authToken = token;
          const result = store.push(body);
          sendJson(res, 200, result);
          return;
        }
        // §5.8/§5.9 — read-only public-serving status (shared by GUI + MCP).
        if (req.method === 'GET' && action === 'public-status') {
          sendJson(res, 200, publicStore.getPublicStatus());
          return;
        }
        // §5.7/§5.9 — site-level config (GUI form of astral_set/get_site_config,
        // H2 D4 parity). Auth-gated like the rest of the /_astral/* surface.
        if (req.method === 'GET' && action === 'site-config') {
          sendJson(res, 200, siteStore.getConfig());
          return;
        }
        if (req.method === 'POST' && action === 'site-config') {
          const body = JSON.parse(await readBody(req)) as SiteConfig;
          sendJson(res, 200, siteStore.setConfig(body));
          return;
        }
        if (req.method === 'GET' && action === 'units') {
          sendJson(res, 200, store.list());
          return;
        }
        if (req.method === 'GET' && action.startsWith('units/')) {
          const rest = action.slice('units/'.length);
          if (rest.endsWith('/assets')) {
            // §5.6 — list a unit's assets.
            const unitId = decodeURIComponent(rest.slice(0, -'/assets'.length));
            sendJson(res, 200, assetStore.listAssets(unitId));
            return;
          }
          const unitId = decodeURIComponent(rest);
          sendJson(res, 200, store.get(unitId));
          return;
        }
        if (req.method === 'POST' && action.startsWith('units/')) {
          const rest = action.slice('units/'.length);
          const slash = rest.indexOf('/');
          const unitId = decodeURIComponent(slash === -1 ? rest : rest.slice(0, slash));
          const op = slash === -1 ? '' : rest.slice(slash + 1);
          // §5.4.1 — only ops that need a body (metadata/assets) parse it;
          // publish/unpublish/delete ignore the body entirely.
          if (op === 'publish') {
            sendJson(res, 200, store.publish(unitId));
          } else if (op === 'unpublish') {
            sendJson(res, 200, store.unpublish(unitId));
          } else if (op === 'delete') {
            sendJson(res, 200, store.delete(unitId));
          } else if (op === 'metadata') {
            const raw = await readBody(req);
            const body = raw ? JSON.parse(raw) : {};
            sendJson(res, 200, store.updateMetadata(unitId, body));
          } else if (op === 'assets') {
            // §5.6 — upload an asset under a unit.
            const raw = await readBody(req);
            const body = raw ? JSON.parse(raw) : {};
            sendJson(
              res,
              200,
              assetStore.uploadAsset(unitId, body.path, body.content, {
                contentType: body.contentType,
              }),
            );
          } else {
            sendError(res, 404, 'unknown operation');
          }
          return;
        }
      }

      sendError(res, 404, 'not found');
    } catch (err) {
      if (err instanceof PageNotFoundError) {
        sendError(res, 404, 'page not found');
        return;
      }
      if (err instanceof UnitNotFoundError) {
        sendError(res, 404, 'unit not found');
        return;
      }
      if (err instanceof AssetPathTraversalError) {
        sendError(res, 400, 'asset path traversal rejected');
        return;
      }
      if (err instanceof InvalidAssetError) {
        sendError(res, 400, 'invalid asset');
        return;
      }
      if (err instanceof SsrfBlockedError) {
        sendError(res, 400, 'content references an internal address');
        return;
      }
      if (err instanceof UnauthorizedPushError) {
        sendError(res, 401, 'unauthorized push');
        return;
      }
      if (err instanceof InsufficientPushScopeError) {
        sendError(res, 403, 'insufficient push scope');
        return;
      }
      if (err instanceof DuplicateSlugError || err instanceof InvalidStateTransitionError) {
        sendError(res, 409, err.message);
        return;
      }
      // H6 — push/edit fail-states get distinct statuses/messages instead of
      // collapsing to the generic 400.
      if (err instanceof StalePushError) {
        sendError(res, 409, 'stale push revision');
        return;
      }
      if (err instanceof DeletedUnitPushError) {
        sendError(res, 409, 'push to a deleted unit is rejected');
        return;
      }
      if (err instanceof MalformedGraphError) {
        sendError(res, 400, 'malformed graph payload');
        return;
      }
      if (err instanceof UnsupportedSchemaVersionError) {
        sendError(res, 400, 'unsupported schema version');
        return;
      }
      if (err instanceof MalformedPushError) {
        sendError(res, 400, 'malformed request');
        return;
      }
      if (err instanceof HostOriginError) {
        sendError(res, 403, err.reason);
        return;
      }
      if (err instanceof TlsRequiredError || err instanceof TrustedProxyRefusedError) {
        sendError(res, 400, err.reason);
        return;
      }
      if (err instanceof MalformedDomainError) {
        sendError(res, 400, 'malformed domain');
        return;
      }
      if (err instanceof InvalidTlsModeError) {
        sendError(res, 400, 'invalid tls mode');
        return;
      }
      if (err instanceof InvalidTlsConfigError) {
        sendError(res, 400, 'invalid tls config');
        return;
      }
      if (err instanceof MalformedSiteConfigError) {
        sendError(res, 400, 'malformed site config');
        return;
      }
      if (err instanceof McpArgumentError) {
        sendError(res, 400, err.message);
        return;
      }
      if (err instanceof BodyTooLargeError) {
        sendError(res, 413, 'request body too large');
        return;
      }
      if (err instanceof SyntaxError) {
        sendError(res, 400, 'malformed request body');
        return;
      }
      if (err instanceof URIError) {
        sendError(res, 400, 'malformed request');
        return;
      }
      // §5.4.1 — the generic 400 fallback must not leak internal error details.
      // eslint-disable-next-line no-console
      console.error('Astral request failed:', err);
      sendError(res, 400, 'bad request');
    }
  });
}

/** True when this module is the CLI entry point (not imported by tests). */
function isMainModule(): boolean {
  const entry = process.argv[1];
  if (!entry) return false;
  try {
    return import.meta.url === pathToFileURL(entry).href;
  } catch {
    return false;
  }
}

if (isMainModule()) {
  const PORT = Number(process.env.PORT ?? 3080);
  const AUTH_TOKENS = (process.env.ASTRAL_TOKENS ?? '')
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean);
  const server = createAstralServer({ authorizedTokens: AUTH_TOKENS });
  server.listen(PORT, () => {
    // eslint-disable-next-line no-console
    console.log(`Astral core webhost listening on http://localhost:${PORT}`);
    // eslint-disable-next-line no-console
    console.log(`Supported schema version: ${SUPPORTED_SCHEMA_VERSION}`);
  });
}
