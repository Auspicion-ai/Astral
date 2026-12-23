/**
 * Astral — host/listener separation validation (AR-04).
 *
 * Public, app, and operator hostnames (and listener ports when configured)
 * must be distinct. Equal/missing values refuse with typed HostOriginError.
 */
import { HostOriginError } from '../domain/types';

export interface HostSeparationInput {
  publicHost?: string;
  appHost?: string;
  operatorHost?: string;
  publicPort?: number;
  appPort?: number;
  operatorPort?: number;
}

export function validateHostSeparation(input: HostSeparationInput): void {
  const hosts = [input.publicHost, input.appHost, input.operatorHost];
  const anyProvided = hosts.some((h) => h !== undefined);
  if (!anyProvided) return;
  if (hosts.some((h) => typeof h !== 'string' || h.trim().length === 0)) {
    throw new HostOriginError(
      'Host separation requires distinct public/app/operator hosts',
      'config-invalid',
    );
  }
  const normalized = hosts.map((h) => normalizeHost(h as string));
  if (new Set(normalized).size !== normalized.length) {
    throw new HostOriginError('Public/app/operator hosts must be distinct', 'host-origin-refused');
  }
  const ports = [input.publicPort, input.appPort, input.operatorPort];
  const definedPorts = ports.filter((p): p is number => p !== undefined);
  if (definedPorts.length > 1 && new Set(definedPorts).size !== definedPorts.length) {
    throw new HostOriginError(
      'Public/app/operator listener ports must be distinct',
      'config-invalid',
    );
  }
}

export function normalizeHost(value: string): string {
  let host = value.trim().toLowerCase();
  if (host.startsWith('[')) {
    const end = host.indexOf(']');
    if (end !== -1) return host.slice(0, end + 1);
    return host;
  }
  const colon = host.indexOf(':');
  if (colon !== -1) host = host.slice(0, colon);
  return host;
}

export function hostMatches(hostHeader: string | undefined, expected: string): boolean {
  if (typeof hostHeader !== 'string' || hostHeader.length === 0) return false;
  return normalizeHost(hostHeader) === normalizeHost(expected);
}

export function originMatches(originHeader: string | undefined, expectedHost: string): boolean {
  if (typeof originHeader !== 'string' || originHeader.length === 0) return false;
  try {
    const url = new URL(originHeader);
    return normalizeHost(url.hostname) === normalizeHost(expectedHost);
  } catch {
    return false;
  }
}
