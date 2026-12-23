import { describe, it, expect } from 'vitest';
import { generateKeyPairSync, sign } from 'node:crypto';
import { AstralMcpServer } from '../src/mcp/server';
import { createAstralBundleManifest } from '../src/domain/astral-bundle';
import {
  BundleInstaller,
  BundleTrustStore,
  computeBundleAssemblyDigest,
  verifySignedBundleManifest,
} from '../src/domain/bundle';
import { hashGraph, canonicalStringify } from '../src/domain/hash';
import { PresentationStore, renderPublicProjection } from '../src/domain/presentation';
import { AssetStore } from '../src/domain/assets';
import { HostedUnitStore } from '../src/domain/store';
import { BridgeCacheUnsupportedError, BridgeReferencePort } from '../src/reference/bridge';
import { SiteStore } from '../src/domain/site';
import { createAstralServer } from '../src/server';
import { AUTH_TOKEN, makeGraph } from './helpers';

describe('Unit K — phase-1 integration/acceptance', () => {
  it('push -> presentation -> public projection end-to-end with strict CSP/no chrome', () => {
    const store = new HostedUnitStore({ authorizedTokens: [AUTH_TOKEN] });
    const graph = makeGraph();
    store.push({
      schemaVersion: 'provident-graph/1',
      unitId: 'u-k',
      graph,
      state: 'PUBLISHED',
      contentHash: hashGraph(graph),
      revision: 1,
      slug: 'home',
      title: 'Home',
      sourceTool: 'astrographer',
      authToken: AUTH_TOKEN,
    });
    const presentationStore = new PresentationStore(store);
    presentationStore.setPresentation('u-k', { mode: 'minimal' });
    const unit = store.serve('home');
    const output = renderPublicProjection(unit, presentationStore.getPresentation('u-k'));
    expect(output.html).toContain('data-presentation="minimal"');
    expect(output.html).not.toMatch(/<script|top|left|right|bottom|operator|admin/i);
    expect(output.headers['Content-Security-Policy']).toContain("script-src 'none'");
    expect(output.headers['Cache-Control']).toBe('no-store');
  });

  it('MCP server exposes the 15-tool provisional surface and hides security config', () => {
    const store = new HostedUnitStore({ authorizedTokens: [AUTH_TOKEN] });
    const mcp = new AstralMcpServer({
      store,
      assetStore: new AssetStore(store),
      siteStore: new SiteStore(store),
      authToken: AUTH_TOKEN,
    });
    expect(mcp.listTools()).toHaveLength(15);
    expect(mcp.listTools()).toContain('astral_bridge_status');
    expect(mcp.listTools()).not.toContain('astral_edit_graph');
    expect(mcp.listTools()).not.toContain('astral_configure_offline_cache');
  });

  it('signed Astral bundle descriptor verifies and installs via operator-origin', async () => {
    const { publicKey, privateKey } = generateKeyPairSync('ed25519');
    const publicPem = publicKey.export({ type: 'spki', format: 'pem' }).toString();
    const artifacts = { 'index.js': 'export default 1;' };
    const descriptor = createAstralBundleManifest({
      bundleId: 'astral-k',
      version: '1.0.0',
      publisherKeyId: 'publisher-k',
      artifacts,
      signature: 'pending',
    });
    const { signature: _sig, ...payload } = descriptor as unknown as Record<string, unknown>;
    const signature = sign(
      null,
      Buffer.from(canonicalStringify(payload), 'utf8'),
      privateKey,
    ).toString('base64');
    const signed = { ...payload, signature };
    const trust = new BundleTrustStore();
    trust.add({
      schemaVersion: 1,
      publisherKeyId: 'publisher-k',
      algorithm: 'ed25519',
      publicKey: publicPem,
      publicKeyFormat: 'pem',
      state: 'active',
      addedAt: '2026-12-23T00:00:00.000Z',
      addedBy: 'operator',
      version: 1,
      appNamespaces: ['astral'],
    } as never);
    await expect(verifySignedBundleManifest(signed, trust, artifacts)).resolves.toBeDefined();
    const installer = new BundleInstaller(trust);
    const result = await installer.install(signed, artifacts, { origin: 'operator-origin' });
    expect(result.installRecord.state).toBe('installed');
    expect(result.assemblyDigest).toBe(
      computeBundleAssemblyDigest({
        bundleId: descriptor.bundleId,
        appNamespace: descriptor.appNamespace,
        manifestDigest: descriptor.manifestDigest,
        artifactDigests: descriptor.artifactDigests,
        ownedModules: descriptor.ownedModules,
      }).digest,
    );
  });

  it('deferred phase-1 cache and encrypted-session key lifecycle stay unimplemented seams', async () => {
    const port = new BridgeReferencePort({
      bridgeId: 'bridge-k',
      targets: [{ targetId: 'astral', kind: 'provident-app' }],
    });
    const status = await port.getStatus('bridge-k');
    expect(status.encryptedSession).toBe(false);
    expect(status).not.toHaveProperty('offlineCache');
    expect(status).not.toHaveProperty('encryptedSessionKey');
    expect(() => port.getPhase1CacheStatus('bridge-k')).toThrow(BridgeCacheUnsupportedError);
  });

  it('HTTP MCP endpoint serves the 15-tool list with an auth token', async () => {
    const server = createAstralServer({ authorizedTokens: [AUTH_TOKEN] });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
    try {
      const addr = server.address() as { port: number };
      const res = await fetch(`http://127.0.0.1:${addr.port}/mcp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${AUTH_TOKEN}` },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }),
      });
      expect(res.status).toBe(200);
      const body = (await res.json()) as { result: { tools: unknown[] } };
      expect(body.result.tools).toHaveLength(15);
    } finally {
      server.close();
    }
  });
});
