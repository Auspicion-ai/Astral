import { describe, it, expect } from 'vitest';
import {
  PresentationStore,
  PublicPresentationConfig,
  PublicPresentationError,
  renderPublicProjection,
} from '../src/domain/presentation';
import { HostedUnit } from '../src/domain/types';

/**
 * Unit G — G.2 Public presentation contract + projection renderer (§4.1.2,
 * §6.15, §7.17, AR-10; docs/specs/astral-revision-unit-contracts.md §G.2).
 *
 * Covers PublicPresentationConfig validation (modes, theme token allowlist,
 * phase-1 layoutRef refusal, oversize refusal, prior retention, version
 * increments, default stage-only) and sanitized server-rendered projection HTML
 * with strict CSP/cache headers and no four-zone/pane/operator DOM.
 */

function reasonOf(err: unknown): string {
  if (err && typeof err === 'object' && 'reason' in err) {
    const r = (err as { reason?: unknown }).reason;
    if (typeof r === 'string') return r;
  }
  return err instanceof Error ? err.message : String(err);
}

function expectPresentationRefusal(fn: () => unknown): void {
  let err: unknown;
  try {
    fn();
  } catch (e) {
    err = e;
  }
  expect(err).toBeInstanceOf(PublicPresentationError);
  expect(reasonOf(err)).toContain('public-presentation-refused');
}

function makeUnit(overrides: Partial<HostedUnit> = {}): HostedUnit {
  return {
    unitId: 'unit-g-1',
    slug: 'hello',
    title: 'Hello Page',
    sourceTool: 'astrographer',
    pushedAt: '2026-12-23T00:00:00.000Z',
    revision: 1,
    state: 'PUBLISHED',
    contentHash: 'hash-g-1',
    visibility: 'public',
    graph: {
      nodes: [{ id: 'n1', type: 'text', content: '<p>Hello world</p>' }],
      edges: [],
    },
    ...overrides,
  };
}

function normalizeHeaders(headers: Record<string, unknown>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(headers)) {
    out[k.toLowerCase()] = Array.isArray(v) ? v.join(', ') : String(v);
  }
  return out;
}

function expectStrictHeaders(headers: Record<string, unknown>): void {
  const h = normalizeHeaders(headers);
  const csp = (h['content-security-policy'] ?? '').toLowerCase();
  expect(csp).toContain("default-src 'none'");
  expect(csp).toContain("frame-ancestors 'none'");
  expect(csp).toContain("base-uri 'none'");
  expect(csp).toContain("form-action 'none'");
  expect(csp).toContain("script-src 'none'");
  expect(csp).not.toContain('unsafe-inline');
  expect(csp).not.toContain('unsafe-eval');
  expect((h['referrer-policy'] ?? '').toLowerCase()).toBe('no-referrer');
  expect((h['x-content-type-options'] ?? '').toLowerCase()).toBe('nosniff');
  expect((h['cache-control'] ?? '').toLowerCase()).toContain('no-store');
  expect((h['cache-control'] ?? '').toLowerCase()).not.toContain('max-age');
}

function expectNoZoneOrOperatorChrome(html: string): void {
  const lower = html.toLowerCase();
  // No foundation four pane-placement zone markup.
  for (const zone of ['top', 'left', 'stage', 'right', 'bottom']) {
    expect(html).not.toMatch(new RegExp(`data-zone\\s*=\\s*["'][^"']*\\b${zone}\\b`, 'i'));
    expect(html).not.toMatch(new RegExp(`class\\s*=\\s*["'][^"']*\\bzone-${zone}\\b`, 'i'));
  }
  // No pane chrome, tab strip, menus, workspace, or operator/admin/credential DOM.
  expect(lower).not.toContain('data-pane');
  expect(lower).not.toContain('data-workspace');
  expect(lower).not.toContain('data-operator');
  expect(lower).not.toContain('data-admin');
  expect(lower).not.toContain('operator-pane');
  expect(lower).not.toContain('operator-admin');
  expect(lower).not.toContain('admin-pane');
  expect(lower).not.toContain('credential');
  expect(html).not.toMatch(/role\s*=\s*["'](tab|menu|tablist|menubar|workspace)/i);
  expect(html).not.toMatch(/<aside\b/i);
}

describe('Unit G — PresentationStore validation + retention (§G.2, §6.15, §7.17)', () => {
  it('sets and gets a minimal presentation with canonical record fields and increments version', () => {
    const presentationStore = new PresentationStore({ get: () => makeUnit() } as never);
    const first = presentationStore.setPresentation('unit-g-1', {
      mode: 'minimal',
      themeTokens: {
        color: '#003366',
        'font-size': '16px',
        'font-family': 'Georgia, serif',
      },
      updatedBy: 'owner',
    });
    expect(first.schemaVersion).toBe(1);
    expect(first.unitId).toBe('unit-g-1');
    expect(first.mode).toBe('minimal');
    expect(first.version).toBe(1);
    expect(first.updatedAt).toBeDefined();
    expect(first.themeTokens?.color).toBe('#003366');

    const second = presentationStore.setPresentation('unit-g-1', { mode: 'stage-only' });
    expect(second.version).toBe(2);
    expect(second.mode).toBe('stage-only');

    const current = presentationStore.getPresentation('unit-g-1');
    expect(current).toEqual(second);
  });

  it('refuses layoutRef in phase 1', () => {
    const presentationStore = new PresentationStore({ get: () => makeUnit() } as never);
    expectPresentationRefusal(() =>
      presentationStore.setPresentation('unit-g-1', {
        mode: 'minimal',
        layoutRef: 'operator-workspace',
      } as unknown as Partial<PublicPresentationConfig>),
    );
  });

  it('refuses invalid mode', () => {
    const presentationStore = new PresentationStore({ get: () => makeUnit() } as never);
    expectPresentationRefusal(() =>
      presentationStore.setPresentation('unit-g-1', {
        mode: 'full-operator-layout',
      } as unknown as Partial<PublicPresentationConfig>),
    );
  });

  it('rejects disallowed theme token values', () => {
    const presentationStore = new PresentationStore({ get: () => makeUnit() } as never);
    const unsafeValues = [
      'url(https://evil.test/x.css)',
      'expression(alert(1))',
      'javascript:alert(1)',
      'red; <script>',
      'red">',
    ];
    for (const value of unsafeValues) {
      expectPresentationRefusal(() =>
        presentationStore.setPresentation('unit-g-1', {
          mode: 'minimal',
          themeTokens: { color: value },
        }),
      );
    }
  });

  it('rejects oversize presentation configs (> 65536 bytes)', () => {
    const presentationStore = new PresentationStore({ get: () => makeUnit() } as never);
    expectPresentationRefusal(() =>
      presentationStore.setPresentation('unit-g-1', {
        mode: 'minimal',
        updatedBy: 'a'.repeat(70_000),
      }),
    );
  });

  it('retains the prior presentation on any refusal (no state change, no version bump)', () => {
    const presentationStore = new PresentationStore({ get: () => makeUnit() } as never);
    const prior = presentationStore.setPresentation('unit-g-1', {
      mode: 'minimal',
      themeTokens: { color: '#336699' },
    });

    expectPresentationRefusal(() =>
      presentationStore.setPresentation('unit-g-1', {
        mode: 'minimal',
        layoutRef: 'x',
      } as unknown as Partial<PublicPresentationConfig>),
    );
    expectPresentationRefusal(() =>
      presentationStore.setPresentation('unit-g-1', {
        mode: 'bogus',
      } as unknown as Partial<PublicPresentationConfig>),
    );
    expectPresentationRefusal(() =>
      presentationStore.setPresentation('unit-g-1', {
        mode: 'minimal',
        themeTokens: { color: 'url(https://evil.test)' },
      }),
    );

    const after = presentationStore.getPresentation('unit-g-1');
    expect(after.version).toBe(prior.version);
    expect(after.mode).toBe('minimal');
    expect(after.themeTokens?.color).toBe('#336699');
  });
});

describe('Unit G — renderPublicProjection sanitization + headers (§G.2, §6.15, AR-10)', () => {
  it('defaults to stage-only when no presentation is supplied', () => {
    const unit = makeUnit();
    const rendered = renderPublicProjection(unit);
    expect(rendered.html).toContain('Hello world');
    expectStrictHeaders(rendered.headers);
  });

  it('default stage-only output matches an explicit stage-only presentation', () => {
    const unit = makeUnit();
    const defaulted = renderPublicProjection(unit);
    const explicit = renderPublicProjection(unit, {
      schemaVersion: 1,
      unitId: unit.unitId,
      mode: 'stage-only',
      version: 1,
      updatedAt: '2026-12-23T00:00:00.000Z',
    });
    expect(defaulted.html).toBe(explicit.html);
  });

  it('renders minimal mode with allowlisted theme tokens', () => {
    const unit = makeUnit();
    const rendered = renderPublicProjection(unit, {
      schemaVersion: 1,
      unitId: unit.unitId,
      mode: 'minimal',
      version: 1,
      updatedAt: '2026-12-23T00:00:00.000Z',
      themeTokens: { color: '#336699', 'font-size': '16px' },
    });
    expect(rendered.html).toContain('Hello world');
    expect(rendered.html).toMatch(/#336699/i);
    expectStrictHeaders(rendered.headers);
  });

  it('sanitizes scripts, event handlers, javascript: URLs, iframes, and forms', () => {
    const unit = makeUnit({
      graph: {
        nodes: [
          {
            id: 'n1',
            type: 'text',
            content:
              '<p onclick="alert(1)">Hello</p><script>alert(1)</script><iframe src="https://evil.test"></iframe><form action="/steal"><input name="password"></form><a href="javascript:alert(1)">x</a>',
          },
        ],
        edges: [],
      },
    });
    const rendered = renderPublicProjection(unit);
    const lower = rendered.html.toLowerCase();
    expect(rendered.html).toContain('Hello');
    expect(lower).not.toContain('<script');
    expect(lower).not.toContain('alert(1)');
    expect(lower).not.toContain('onclick');
    expect(lower).not.toContain('javascript:');
    expect(lower).not.toContain('<iframe');
    expect(lower).not.toContain('<form');
    expectStrictHeaders(rendered.headers);
  });

  it('renders without four-zone, pane/tab/menu/workspace, or operator/admin/credential DOM', () => {
    const unit = makeUnit();
    for (const presentation of [
      undefined,
      {
        schemaVersion: 1,
        unitId: unit.unitId,
        mode: 'minimal',
        version: 1,
        updatedAt: '2026-12-23T00:00:00.000Z',
        themeTokens: { color: '#112233' },
      } satisfies PublicPresentationConfig,
    ]) {
      const rendered = renderPublicProjection(unit, presentation);
      expectNoZoneOrOperatorChrome(rendered.html);
    }
  });

  it('emits strict CSP / no-referrer / nosniff / no-store on both modes', () => {
    const unit = makeUnit();
    for (const mode of ['stage-only', 'minimal'] as const) {
      const rendered = renderPublicProjection(unit, {
        schemaVersion: 1,
        unitId: unit.unitId,
        mode,
        version: 1,
        updatedAt: '2026-12-23T00:00:00.000Z',
      });
      expectStrictHeaders(rendered.headers);
    }
  });

  it('does not mutate the input unit when rendering', () => {
    const unit = makeUnit();
    const before = JSON.stringify(unit);
    renderPublicProjection(unit);
    expect(JSON.stringify(unit)).toBe(before);
  });
});
