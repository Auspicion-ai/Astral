/**
 * Astral — host/listener separation validation (AR-04).
 *
 * Public, app, and operator hostnames (and listener ports when configured)
 * must be distinct. Equal/missing values refuse with typed HostOriginError.
 */
import { HostOriginError } from '../domain/types';

/** D-44 pinned public host config names/defaults (Provident-Node contract). */
export const PUBLIC_HOST_DEFAULTS = Object.freeze({
  origin: 'http://public.localhost:3779',
  host: 'public.localhost',
  port: 3779,
  bindHost: '127.0.0.1',
} as const);

export const PUBLIC_HOST_ENV = Object.freeze({
  host: 'PROVIDENT_PUBLIC_HOST',
  port: 'PROVIDENT_PUBLIC_PORT',
  bind: 'PROVIDENT_PUBLIC_BIND',
} as const);

export const PUBLIC_HOST_CLI = Object.freeze({
  host: '--public-host',
  port: '--public-port',
  bind: '--public-bind',
} as const);

export interface ResolvedPublicHostConfig extends HostSeparationInput {
  publicHost: string;
  publicPort: number;
  publicBindHost: string;
}

function parsePublicPort(value: unknown, source: string): number {
  const raw = typeof value === 'number' ? String(value) : value;
  if (typeof raw !== 'string' || !/^\d+$/.test(raw)) {
    throw new HostOriginError(`Invalid ${source}`, 'config-invalid');
  }
  const port = Number(raw);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new HostOriginError(`Invalid ${source}`, 'config-invalid');
  }
  return port;
}

function requireHost(value: unknown, source: string): string {
  if (
    typeof value !== 'string' ||
    value.trim().length === 0 ||
    value.trim() !== value ||
    /[\s/:#?@]/.test(value) ||
    /[\u0000-\u001f\u007f]/.test(value)
  ) {
    throw new HostOriginError(`Invalid ${source}`, 'config-invalid');
  }
  return value;
}

/**
 * Resolve pinned D-44 public host settings with CLI > env > file > defaults
 * precedence and fail-closed public/app/operator separation.
 */
export function resolvePublicHostConfig(input: {
  env?: Record<string, string | undefined>;
  cli?: Record<string, string | undefined>;
  file?: HostSeparationInput & { publicBindHost?: string };
} = {}): ResolvedPublicHostConfig {
  const env = input.env ?? {};
  const cli = input.cli ?? {};
  const file = input.file ?? {};
  const pick = (
    cliKey: string,
    envKey: string,
    fileValue: string | number | undefined,
    fallback: string | number,
  ): string | number => {
    if (cli[cliKey] !== undefined) return cli[cliKey] as string;
    if (env[envKey] !== undefined) return env[envKey] as string;
    if (fileValue !== undefined) return fileValue;
    return fallback;
  };
  const publicHost = requireHost(
    pick(PUBLIC_HOST_CLI.host, PUBLIC_HOST_ENV.host, file.publicHost, PUBLIC_HOST_DEFAULTS.host),
    'publicHost',
  );
  const publicPort = parsePublicPort(
    pick(PUBLIC_HOST_CLI.port, PUBLIC_HOST_ENV.port, file.publicPort, PUBLIC_HOST_DEFAULTS.port),
    'publicPort',
  );
  const publicBindHost = requireHost(
    pick(PUBLIC_HOST_CLI.bind, PUBLIC_HOST_ENV.bind, file.publicBindHost, PUBLIC_HOST_DEFAULTS.bindHost),
    'publicBindHost',
  );
  const appHost = file.appHost;
  const operatorHost = file.operatorHost;
  if (appHost !== undefined) requireHost(appHost, 'appHost');
  if (operatorHost !== undefined) requireHost(operatorHost, 'operatorHost');

  const definedHosts = [
    { label: 'publicHost', value: publicHost },
    ...(appHost !== undefined ? [{ label: 'appHost', value: appHost }] : []),
    ...(operatorHost !== undefined ? [{ label: 'operatorHost', value: operatorHost }] : []),
  ];
  const normalized = definedHosts.map((h) => normalizeHost(h.value));
  if (new Set(normalized).size !== normalized.length) {
    throw new HostOriginError('Public/app/operator hosts must be distinct', 'host-origin-refused');
  }

  const appPort = file.appPort;
  const operatorPort = file.operatorPort;
  if (appPort !== undefined) parsePublicPort(appPort, 'appPort');
  if (operatorPort !== undefined) parsePublicPort(operatorPort, 'operatorPort');
  const definedPorts = [
    publicPort,
    ...(appPort !== undefined ? [appPort] : []),
    ...(operatorPort !== undefined ? [operatorPort] : []),
  ];
  if (new Set(definedPorts).size !== definedPorts.length) {
    throw new HostOriginError('Public/app/operator listener ports must be distinct', 'config-invalid');
  }

  return {
    publicHost,
    publicPort,
    publicBindHost,
    ...(appHost !== undefined ? { appHost } : {}),
    ...(operatorHost !== undefined ? { operatorHost } : {}),
    ...(appPort !== undefined ? { appPort } : {}),
    ...(operatorPort !== undefined ? { operatorPort } : {}),
  };
}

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
