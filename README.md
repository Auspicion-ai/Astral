# Astral

Auspicion Suite webhost — a **locally-runnable webhost for business online
presence**. Astral hosts **hosted units** (Provident graphs + metadata), serves
them over HTTP, and provides a management surface. It is part of the
**Auspicion Suite**, a family of interrelated, interoperable business services.

This is the **feature-minimal build** (the basic business webhost). The full
behavior contract is `docs/specs/astral.md`; the feature-minimal design is
`docs/specs/astral-mvp-design.md`.

## Status

**Project scaffolded (2026-09-01).** No source code yet. The implementation
plan is in `docs/next-steps.md` (Units A–D).

## The four design constraints

1. **Open-source first (AGPL-3.0).**
2. **Local-first** — "if it can be local, it should be local" (D2-CLARIFICATION:
   optional remote/as-a-service features are permitted where the design case
   requires them).
3. **Interconnection as the selling point** — integrations, not a paywall.
4. **MCP-GUI feature parity** — outside security configuration (GUI-only), all
   features are reachable through both the GUI and MCP.

## Key decisions

- **ASTRAL-MVP-DEPLOYMENT:** the minimal Astral targets **direct VPS /
  internet-visible hosting + DNS addressing + TLS-at-host**. The Firmament
  bridge is deferred/optional.
- **GRAPH-PUSH-FORMAT:** `provident-graph/1` is the canonical push contract
  (idempotency `(unitId, revision, contentHash)`, honored `state`, monotonic
  `revision` ordering).

## Development

```
npm install
npm test           # vitest — full suite
npm run typecheck  # tsc --noEmit
npm run build      # esbuild bundle
npm start          # build + run the server
```

See `AGENTS.md` for the process rules and gate topology.
