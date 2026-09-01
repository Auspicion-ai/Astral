/**
 * Astral — Unit B public-serving render + XSS sanitization (§7.4).
 *
 * A PUBLISHED unit's rendered content must not execute untrusted script;
 * rendered content is sanitized (served sanitized or rejected).
 */
import { HostedUnit } from './types';

/** Tags that are stripped entirely (with their content for script/style). */
const DANGEROUS_TAGS = new Set([
  'script',
  'style',
  'iframe',
  'object',
  'embed',
  'form',
  'meta',
  'link',
]);

/**
 * §7.4 — sanitize untrusted HTML: strip dangerous tags, event-handler
 * attributes (whitespace- or `/`-separated), and `javascript:`/`data:`/`vbscript:`
 * URLs (including entity-encoded schemes) while preserving benign content.
 */
export function sanitizeHtml(html: string): string {
  let out = '';
  let i = 0;
  const n = html.length;
  while (i < n) {
    const lt = html.indexOf('<', i);
    if (lt === -1) {
      out += html.slice(i);
      break;
    }
    out += html.slice(i, lt);
    const gt = html.indexOf('>', lt);
    if (gt === -1) {
      // No closing `>` — treat the rest as text (a lone `<` is inert).
      out += html.slice(lt);
      break;
    }
    const tagText = html.slice(lt + 1, gt);
    const nameMatch = /^\/?\s*([a-zA-Z][a-zA-Z0-9]*)/.exec(tagText);
    if (!nameMatch) {
      // Not a real tag (comment, `<!...>`, etc.) — keep verbatim.
      out += html.slice(lt, gt + 1);
      i = gt + 1;
      continue;
    }
    const trimmed = tagText.trim();
    const isClosing = trimmed.startsWith('/');
    const name = nameMatch[1].toLowerCase();
    if (DANGEROUS_TAGS.has(name)) {
      if (!isClosing && (name === 'script' || name === 'style')) {
        // Drop the tag and its content up to the matching close tag.
        const closeRe = new RegExp('</' + name + '\\s*>', 'i');
        const closeMatch = closeRe.exec(html.slice(gt + 1));
        i = closeMatch ? gt + 1 + closeMatch.index + closeMatch[0].length : gt + 1;
      } else {
        // Drop just the tag.
        i = gt + 1;
      }
      continue;
    }
    out += '<' + sanitizeTag(tagText, isClosing) + '>';
    i = gt + 1;
  }
  return out;
}

/**
 * Sanitize a single tag's attributes: drop `on*` event handlers and
 * `javascript:`/`data:`/`vbscript:` URLs. Handles `/`-separated attributes
 * (e.g. `<svg/onload=...>`) and entity-encoded schemes.
 */
function sanitizeTag(tagText: string, isClosing: boolean): string {
  if (isClosing) return tagText;
  const kept: string[] = [];
  // Attribute name may be preceded by start, whitespace, or a self-closing `/`.
  const re = /(?:^|\s|\/)([a-zA-Z_:][-a-zA-Z0-9_:.]*)(?:\s*=\s*("[^"]*"|'[^']*'|[^\s>]+))?/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(tagText)) !== null) {
    const name = match[1].toLowerCase();
    const value = match[2];
    if (name.startsWith('on')) continue; // drop event handlers
    if (value !== undefined && isDangerousUrl(value)) continue; // drop script URLs
    kept.push(match[0]);
  }
  return kept.join(' ');
}

/** True when an attribute value is a script-executing URL (after entity decode). */
function isDangerousUrl(value: string): boolean {
  const unquoted = value.replace(/^["']|["']$/g, '');
  const decoded = decodeEntities(unquoted)
    .toLowerCase()
    // Browsers ignore leading whitespace/control chars in URLs.
    .replace(/[\u0000-\u0020\u007f]/g, '');
  return /^javascript:/i.test(decoded) || /^vbscript:/i.test(decoded) || /^data:/i.test(decoded);
}

/** Decode the common HTML entities used to obfuscate URL schemes. */
function decodeEntities(s: string): string {
  return s
    .replace(/&#x([0-9a-f]+);/gi, (_, h: string) => String.fromCharCode(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d: string) => String.fromCharCode(parseInt(d, 10)))
    .replace(/&colon;/gi, ':')
    .replace(/&Tab;/gi, '\t')
    .replace(/&NewLine;/gi, '\n');
}

/**
 * §7.4 — return a copy of a unit whose text-node content has been sanitized.
 * Used by the public serving path so a PUBLISHED unit is never served with
 * untrusted executable script.
 */
export function sanitizeUnit(unit: HostedUnit): HostedUnit {
  return {
    ...unit,
    graph: {
      nodes: unit.graph.nodes.map((node) => {
        if (node.type === 'text' && typeof node.content === 'string') {
          return { ...node, content: sanitizeHtml(node.content) };
        }
        return node;
      }),
      edges: [...unit.graph.edges],
    },
  };
}

/** §5.4 — render a PUBLISHED unit to HTML with sanitized content. */
export function renderUnit(unit: HostedUnit): string {
  const body = unit.graph.nodes
    .map((node) => {
      if (node.type === 'text') {
        return `<p>${sanitizeHtml(String(node.content ?? ''))}</p>`;
      }
      return '';
    })
    .join('\n');
  const title = escapeHtml(unit.title ?? unit.slug);
  return `<!DOCTYPE html><html><head><title>${title}</title></head><body>${body}</body></html>`;
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
