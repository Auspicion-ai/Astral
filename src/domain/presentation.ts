/**
 * Astral — public presentation config + sanitized server-rendered public
 * projection reference (Unit G / AR-10, D-AST-04).
 *
 * Renders additive stage-only/minimal HTML without four pane-placement zones,
 * pane chrome, tabs, menus, workspace, or operator/admin/credential DOM, under
 * strict public CSP/cache headers. No real route/listener ownership here.
 */
import { HostedUnit } from './types';
import { sanitizeHtml } from './render';
import { FOUNDATION_LIMITS } from '../reference/foundation-contracts';

export type PublicPresentationMode = 'stage-only' | 'minimal';

export interface PublicPresentationConfig {
  schemaVersion: 1;
  unitId: string;
  mode: PublicPresentationMode;
  version: number;
  updatedAt: string;
  themeTokens?: Record<string, string>;
  layoutRef?: string;
  allowedNodeKinds?: string[];
  sanitizerGrammarVersion?: string;
  updatedBy?: string;
}

export class PublicPresentationError extends Error {
  readonly reason = 'public-presentation-refused';
  constructor(message = 'Invalid public presentation config') {
    super(message);
    this.name = 'PublicPresentationError';
  }
}

const ALLOWED_THEME_KEYS = new Set([
  'color',
  'background-color',
  'font-size',
  'font-family',
  'line-height',
  'margin',
  'padding',
  'max-width',
  'border-radius',
]);

function unsafeCssValue(value: unknown): boolean {
  if (typeof value !== 'string' || value.length === 0) return true;
  if (value.length > 512) return true;
  if (/[<>]/.test(value)) return true;
  if (/url\s*\(/i.test(value)) return true;
  if (/expression\s*\(/i.test(value)) return true;
  if (/javascript:/i.test(value)) return true;
  if (/[\u0000-\u001f\u007f]/.test(value)) return true;
  return false;
}

function clonePresentation(config: PublicPresentationConfig): PublicPresentationConfig {
  return {
    ...config,
    ...(config.themeTokens ? { themeTokens: { ...config.themeTokens } } : {}),
    ...(config.allowedNodeKinds ? { allowedNodeKinds: [...config.allowedNodeKinds] } : {}),
  };
}

export class PresentationStore {
  private readonly store: { get(unitId: string): HostedUnit };
  private readonly presentations = new Map<string, PublicPresentationConfig>();

  constructor(store: { get(unitId: string): HostedUnit }) {
    this.store = store;
  }

  setPresentation(
    unitId: string,
    input: Partial<PublicPresentationConfig>,
  ): PublicPresentationConfig {
    // Validate unit existence first (unknown/DELETED unit → UnitNotFoundError).
    this.store.get(unitId);
    if (input === null || typeof input !== 'object' || Array.isArray(input)) {
      throw new PublicPresentationError('Presentation must be an object');
    }
    const mode = input.mode ?? 'stage-only';
    if (mode !== 'stage-only' && mode !== 'minimal') {
      throw new PublicPresentationError('Unsupported public presentation mode');
    }
    if (input.layoutRef !== undefined) {
      throw new PublicPresentationError('layoutRef is refused in phase 1');
    }
    if (input.themeTokens !== undefined) {
      if (
        input.themeTokens === null ||
        typeof input.themeTokens !== 'object' ||
        Array.isArray(input.themeTokens)
      ) {
        throw new PublicPresentationError('Invalid theme tokens');
      }
      for (const [key, value] of Object.entries(input.themeTokens)) {
        if (!ALLOWED_THEME_KEYS.has(key) || unsafeCssValue(value)) {
          throw new PublicPresentationError('Disallowed theme token');
        }
      }
    }
    if (
      input.allowedNodeKinds !== undefined &&
      (!Array.isArray(input.allowedNodeKinds) ||
        !input.allowedNodeKinds.every((k) => typeof k === 'string'))
    ) {
      throw new PublicPresentationError('Invalid allowedNodeKinds');
    }
    if (input.updatedBy !== undefined && typeof input.updatedBy !== 'string') {
      throw new PublicPresentationError('Invalid updatedBy');
    }
    if (
      input.sanitizerGrammarVersion !== undefined &&
      typeof input.sanitizerGrammarVersion !== 'string'
    ) {
      throw new PublicPresentationError('Invalid sanitizerGrammarVersion');
    }
    if (
      input.unitId !== undefined &&
      input.unitId !== unitId
    ) {
      throw new PublicPresentationError('unitId mismatch');
    }
    const serialized = JSON.stringify(input ?? {});
    const maxBytes = FOUNDATION_LIMITS['public.maxPresentationBytes'] ?? 65536;
    if (Buffer.byteLength(serialized, 'utf8') > maxBytes) {
      throw new PublicPresentationError('Presentation config too large');
    }
    const prior = this.presentations.get(unitId);
    const config: PublicPresentationConfig = {
      schemaVersion: 1,
      unitId,
      mode,
      version: prior ? prior.version + 1 : 1,
      updatedAt: new Date().toISOString(),
      ...(input.themeTokens ? { themeTokens: { ...input.themeTokens } } : {}),
      ...(input.allowedNodeKinds ? { allowedNodeKinds: [...input.allowedNodeKinds] } : {}),
      ...(input.sanitizerGrammarVersion !== undefined
        ? { sanitizerGrammarVersion: input.sanitizerGrammarVersion }
        : {}),
      ...(input.updatedBy !== undefined ? { updatedBy: input.updatedBy } : {}),
    };
    this.presentations.set(unitId, config);
    return clonePresentation(config);
  }

  getPresentation(unitId: string): PublicPresentationConfig {
    const stored = this.presentations.get(unitId);
    if (stored) return clonePresentation(stored);
    return {
      schemaVersion: 1,
      unitId,
      mode: 'stage-only',
      version: 1,
      updatedAt: new Date(0).toISOString(),
    };
  }
}

const PUBLIC_CSP =
  "default-src 'none'; style-src 'self'; img-src 'self'; script-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'";

function escapeAttr(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export interface PublicProjectionOutput {
  html: string;
  headers: Record<string, string>;
}

export function renderPublicProjection(
  unit: HostedUnit,
  presentation?: PublicPresentationConfig,
  options: { origin?: string } = {},
): PublicProjectionOutput {
  const mode = presentation?.mode ?? 'stage-only';
  const allowedKinds = presentation?.allowedNodeKinds;
  const nodes = unit.graph.nodes
    .filter((node) => !allowedKinds || allowedKinds.includes(node.type))
    .map((node) => {
      if (node.type === 'text' && typeof node.content === 'string') {
        return `<p>${sanitizeHtml(node.content)}</p>`;
      }
      if (node.type === 'heading' && typeof node.content === 'string') {
        return `<h2>${sanitizeHtml(node.content)}</h2>`;
      }
      if (node.type === 'image' && typeof node.src === 'string') {
        // Only same-origin/relative URLs are rendered in public projection.
        const src = node.src;
        if (/^(https?:)?\/\//i.test(src) || /^\s*(javascript|data|vbscript):/i.test(src)) {
          return '';
        }
        return `<img src="${escapeAttr(src)}" alt="${escapeAttr(
          typeof node.alt === 'string' ? node.alt : '',
        )}">`;
      }
      return '';
    })
    .join('');
  const title = sanitizeHtml(unit.title ?? unit.slug);
  const description = escapeAttr(unit.title ?? unit.slug);
  const canonical = options.origin
    ? `<link rel="canonical" href="${escapeAttr(
        `${options.origin.replace(/\/$/, '')}/${unit.slug}`,
      )}">`
    : '';
  const themeMeta =
    mode === 'minimal' && presentation?.themeTokens
      ? `<meta name="astral-theme-tokens" content="${escapeAttr(
          JSON.stringify(presentation.themeTokens),
        )}">`
      : '';
  const seoMeta = `<meta name="description" content="${description}">${canonical}`;
  const html = `<!DOCTYPE html><html><head><meta charset="utf-8">${seoMeta}${themeMeta}<title>${title}</title></head><body><main class="public-projection" data-presentation="${mode}">${nodes}</main></body></html>`;
  return {
    html,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Security-Policy': PUBLIC_CSP,
      'Referrer-Policy': 'no-referrer',
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'no-store',
    },
  };
}
