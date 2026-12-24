/**
 * Astral — reserved public namespaces + slug/asset-path grammar (AR-05).
 *
 * Reference grammar shared by the store, asset store, and split server
 * surfaces. Production reserved namespaces are host-owned (Provident-Node);
 * these match the canonical public-surface contract.
 */
import { AssetPathTraversalError } from '../domain/assets';
import { ReservedSlugError } from '../domain/types';

export const RESERVED_PUBLIC_ROOTS: readonly string[] = [
  'mcp',
  'auth',
  'channel',
  'bootstrap',
  '.well-known',
  '_astral',
  '_operator',
  'admin',
  'operator',
  'assets',
  'static',
  'favicon.ico',
  'robots.txt',
  'sitemap.xml',
];

export const RESERVED_ROUTE_PREFIXES: readonly string[] = [
  '/mcp',
  '/auth/',
  '/channel/',
  '/bootstrap/',
  '/.well-known/acme-challenge/',
  '/_astral/',
  '/_operator/',
];

const RESERVED_SET = new Set(RESERVED_PUBLIC_ROOTS.map((r) => r.toLowerCase()));

export function isReservedPublicSlug(slug: unknown): boolean {
  if (typeof slug !== 'string' || slug.length === 0) return false;
  const lower = slug.toLowerCase();
  if (RESERVED_SET.has(lower)) return true;
  if (lower.startsWith('_') || lower.startsWith('.')) return true;
  if (lower.startsWith('.provident-tmp-')) return true;
  return false;
}

export function assertValidPublicSlug(slug: unknown): string {
  if (typeof slug !== 'string') {
    throw new ReservedSlugError('Public slug must be a string');
  }
  if (
    slug.length === 0 ||
    slug.trim().length === 0 ||
    slug.trim() !== slug ||
    Buffer.byteLength(slug, 'utf8') > 128 ||
    slug === '.' ||
    slug === '..' ||
    slug.startsWith('_') ||
    slug.startsWith('.') ||
    slug.includes('/') ||
    slug.includes('\\') ||
    /[\u0000-\u001f\u007f\s]/.test(slug) ||
    isReservedPublicSlug(slug)
  ) {
    throw new ReservedSlugError('Reserved or invalid public slug');
  }
  return slug;
}

function decodeUntilStable(path: string): string {
  let decoded = path;
  for (let i = 0; i < 20; i++) {
    let next: string;
    try {
      next = decodeURIComponent(decoded);
    } catch {
      throw new AssetPathTraversalError('Malformed asset path');
    }
    if (next === decoded) return decoded;
    decoded = next;
  }
  return decoded;
}

export function assertValidAssetPath(path: unknown): string {
  if (typeof path !== 'string' || path.length === 0 || path.trim().length === 0) {
    throw new AssetPathTraversalError('Invalid asset path');
  }
  const decoded = decodeUntilStable(path);
  if (
    decoded.length === 0 ||
    decoded.trim().length === 0 ||
    decoded.startsWith('/') ||
    decoded.endsWith('/') ||
    decoded.includes('\\') ||
    /[\u0000-\u001f\u007f]/.test(decoded) ||
    Buffer.byteLength(decoded, 'utf8') > 1024
  ) {
    throw new AssetPathTraversalError('Invalid asset path');
  }
  const segments = decoded.split('/');
  if (segments.length > 16) {
    throw new AssetPathTraversalError('Asset path too deep');
  }
  for (const segment of segments) {
    if (
      segment.length === 0 ||
      segment === '.' ||
      segment === '..' ||
      Buffer.byteLength(segment, 'utf8') > 255
    ) {
      throw new AssetPathTraversalError('Invalid asset path segment');
    }
  }
  return decoded;
}
