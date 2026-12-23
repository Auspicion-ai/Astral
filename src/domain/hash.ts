/**
 * Astral — canonical graph serialization + content hash (GAP-7 / AR-01).
 *
 * The content hash is SHA-256 over the graph serialized as JSON with object
 * keys sorted lexicographically (recursively) and no insignificant whitespace.
 * This makes the hash tool-independent across Astral/Astrographer/Emerald.
 */
import { createHash } from 'node:crypto';

/** Canonical JSON serialization with recursively sorted object keys. */
export function canonicalStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return '[' + value.map(canonicalStringify).join(',') + ']';
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  return (
    '{' +
    keys.map((k) => JSON.stringify(k) + ':' + canonicalStringify(obj[k])).join(',') +
    '}'
  );
}

/** SHA-256 of the canonical graph serialization (hex). */
export function hashGraph(graph: unknown): string {
  return createHash('sha256').update(canonicalStringify(graph)).digest('hex');
}
