import { describe, it, expect } from 'vitest';
import { sanitizeHtml, renderUnit } from '../src/domain/render';
import { assertSafeUrl, assertSafeContent, SsrfBlockedError } from '../src/domain/ssrf';
import { makeGraph, makePush, makeStore } from './helpers';

/**
 * Unit B — public-serving security fail-states.
 *
 * §7.4 XSS: a PUBLISHED unit's rendered content (or a served asset) must not
 *   execute untrusted script; rendered content is sanitized (served sanitized
 *   or rejected).
 * §7.5 SSRF: a served unit or asset must not trigger a server-side fetch to an
 *   internal/private address (localhost, metadata endpoints, internal network);
 *   such fetches are blocked.
 */
describe('Unit B — XSS (§7.4)', () => {
  it('sanitizeHtml removes <script> tags', () => {
    const out = sanitizeHtml('<p>hi</p><script>alert(1)</script>');
    expect(out).not.toContain('<script');
    expect(out).not.toContain('alert(1)');
  });

  it('sanitizeHtml removes event-handler attributes', () => {
    const out = sanitizeHtml('<img src="x.png" onerror="alert(1)">');
    expect(out).not.toContain('onerror');
  });

  it('sanitizeHtml neutralizes javascript: URLs', () => {
    const out = sanitizeHtml('<a href="javascript:alert(1)">x</a>');
    expect(out).not.toContain('javascript:');
  });

  it('sanitizeHtml preserves benign content', () => {
    const out = sanitizeHtml('<p>Hello <strong>world</strong></p>');
    expect(out).toContain('Hello');
    expect(out).toContain('world');
  });

  it('renderUnit renders a PUBLISHED unit without executable script', () => {
    const store = makeStore();
    store.push(
      makePush({
        unitId: 'u1',
        state: 'PUBLISHED',
        contentHash: 'h1',
        revision: 1,
        graph: makeGraph({
          nodes: [{ id: 'n1', type: 'text', content: '<script>alert(1)</script>' }],
        }),
      }),
    );
    const unit = store.serve('u1');
    const html = renderUnit(unit);
    expect(html).not.toContain('<script');
    expect(html).not.toContain('alert(1)');
  });
});

describe('Unit B — SSRF (§7.5)', () => {
  it('assertSafeUrl blocks localhost', () => {
    expect(() => assertSafeUrl('http://localhost:8080/secret')).toThrow(SsrfBlockedError);
  });

  it('assertSafeUrl blocks the loopback 127.0.0.1', () => {
    expect(() => assertSafeUrl('http://127.0.0.1/secret')).toThrow(SsrfBlockedError);
  });

  it('assertSafeUrl blocks the cloud metadata endpoint', () => {
    expect(() => assertSafeUrl('http://169.254.169.254/latest/meta-data/')).toThrow(
      SsrfBlockedError,
    );
  });

  it('assertSafeUrl blocks private network ranges', () => {
    expect(() => assertSafeUrl('http://10.0.0.1/')).toThrow(SsrfBlockedError);
    expect(() => assertSafeUrl('http://192.168.1.1/')).toThrow(SsrfBlockedError);
    expect(() => assertSafeUrl('http://172.16.0.1/')).toThrow(SsrfBlockedError);
  });

  it('assertSafeUrl blocks the IPv6 loopback', () => {
    expect(() => assertSafeUrl('http://[::1]/')).toThrow(SsrfBlockedError);
  });

  it('assertSafeUrl allows public URLs', () => {
    expect(() => assertSafeUrl('https://example.com/logo.png')).not.toThrow();
  });

  it('assertSafeContent blocks content referencing an internal address', () => {
    const html = '<img src="http://169.254.169.254/latest/meta-data/">';
    expect(() => assertSafeContent(html)).toThrow(SsrfBlockedError);
  });

  it('assertSafeContent allows content with public URLs', () => {
    const html = '<img src="https://example.com/logo.png">';
    expect(() => assertSafeContent(html)).not.toThrow();
  });
});
