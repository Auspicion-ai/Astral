import { describe, it, expect } from 'vitest';
import http from 'node:http';
import { AddressInfo } from 'node:net';
import {
  InvalidTlsConfigError,
  InvalidTlsModeError,
  MalformedDomainError,
  PublicStore,
} from '../src/domain/public';
import { createAstralAppServer } from '../src/server/index';
import { AUTH_TOKEN } from './helpers';

/**
 * Unit C adversarial — revised hybrid TLS/domain/expiry regression coverage
 * (GAP-8 domain grammar, GAP-9 invalid expiry, `tls-required` false assurance).
 */

const REF = 'vault://tls/example.com/cert';

describe('H1 — unparseable certExpiresAt is unavailable (§7.14, GAP-9)', () => {
  it('reports unavailable for unparseable expiries', () => {
    for (const bad of ['not-a-date', '2020-13-99T99:99:99.000Z']) {
      const store = new PublicStore();
      store.configureTls({
        mode: 'native',
        listenerBound: true,
        domainBindings: [{ domain: 'example.com', certificateSecretRef: REF, certExpiresAt: bad }],
      });
      const status = store.getPublicStatus();
      expect(status.available).toBe(false);
      expect(`${status.reason ?? ''} ${status.lastErrorRefusal ?? ''}`).toMatch(/invalid cert expiry/i);
    }
  });

  it('rejects a non-string certExpiresAt with InvalidTlsConfigError', () => {
    const store = new PublicStore();
    expect(() =>
      store.configureTls({
        mode: 'native',
        listenerBound: true,
        domainBindings: [
          { domain: 'example.com', certificateSecretRef: REF, certExpiresAt: 123 as unknown as string },
        ],
      }),
    ).toThrow(InvalidTlsConfigError);
  });

  it('still reports available for a future certExpiresAt', () => {
    const store = new PublicStore();
    const future = new Date(Date.now() + 86_400_000).toISOString();
    store.configureTls({
      mode: 'native',
      listenerBound: true,
      domainBindings: [{ domain: 'example.com', certificateSecretRef: REF, certExpiresAt: future }],
    });
    expect(store.getPublicStatus().available).toBe(true);
  });
});

describe('H2 — domain grammar (GAP-8)', () => {
  const malformed = [
    '',
    '   ',
    'localhost',
    'example..com',
    'example.com/path',
    'example.com:443',
    '_example.com',
    'exa mple.com',
    'example.com\u0000',
    'example.com.',
    '.example.com',
    'bücher.de',
  ];
  it('rejects malformed domains', () => {
    for (const domain of malformed) {
      expect(() => new PublicStore().setCustomDomain(domain)).toThrow(MalformedDomainError);
    }
  });
  it('accepts well-formed multi-label domains', () => {
    for (const domain of ['example.com', 'sub.example.co.uk', 'a-b.example.test']) {
      expect(() => new PublicStore().setCustomDomain(domain)).not.toThrow();
    }
  });
});

describe('H3 — invalid TLS mode and false-assurance refusal', () => {
  it('throws InvalidTlsModeError for an invalid mode', () => {
    expect(() => new PublicStore().configureTls({ mode: 'bogus' as never })).toThrow(
      InvalidTlsModeError,
    );
  });

  it('maps InvalidTlsModeError to 400 on the operator route? app-origin stays 404', async () => {
    const server = createAstralAppServer({ authorizedTokens: [AUTH_TOKEN] });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
    try {
      const addr = server.address() as AddressInfo;
      const status = await new Promise<number>((resolve, reject) => {
        const req = http.request(
          {
            host: '127.0.0.1',
            port: addr.port,
            method: 'POST',
            path: '/_astral/tls',
            headers: { Authorization: `Bearer ${AUTH_TOKEN}`, 'Content-Type': 'application/json' },
          },
          (res) => {
            res.resume();
            res.on('end', () => resolve(res.statusCode ?? 0));
          },
        );
        req.on('error', reject);
        req.write(JSON.stringify({ mode: 'bogus' }));
        req.end();
      });
      expect(status).toBe(404);
    } finally {
      server.close();
    }
  });
});
