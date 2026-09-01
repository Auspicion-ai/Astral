# Astral — Active Decisions Summary

Maintained by the document-archival loop (AGENTS.md item 4). ACTIVE = governs
the current build; SUPERSEDED = replaced (provenance only). Decisions are
recorded as `DECIDED:` / `ACTIVE` / `SUPERSEDED` rows. Imported constraints from
the top-level architecture repo are marked **IMPORTED** (their canonical record
is in `../Auspicion Suite/docs/decisions.md`).

## ACTIVE

| Decision | Date | What it pins | Source |
| --- | --- | --- | --- |
| **IMPORTED: ASTRAL-MVP-DEPLOYMENT — the feature-minimal Astral targets direct VPS/internet-visible hosting + DNS addressing + TLS-at-host; the Firmament bridge is deferred/optional** | 2026-08-31 | The minimal Astral runs on a VPS (or directly internet-visible host) with a public IP. Custom domains map via DNS (A/CNAME) to the VPS; TLS terminates at Astral itself (Let's Encrypt for public, self-signed for intranet). The Firmament bridge is an OPTIONAL, DEFERRED mechanism (for NAT/intranet scenarios), NOT the primary public path. Custom-domain config + TLS cert management are GUI-only (D4-CARVEOUT-SCOPE); Astral surfaces the active domain + TLS status read-only. | `../Auspicion Suite/docs/decisions.md` ASTRAL-MVP-DEPLOYMENT |
| **IMPORTED: GRAPH-PUSH-FORMAT — `provident-graph/1` is the canonical push contract** | 2026-08-31 | The push payload is a Provident graph serialized as JSON, versioned `provident-graph/1`, with mandatory idempotency `(unitId, revision, contentHash)` and an honored `state` field (PUBLISHED→PUBLISHED auto-publish, DRAFT→DRAFT). Ordering is by the **monotonic `revision`**, not wall-clock last-modified. | `../Auspicion Suite/docs/decisions.md` GRAPH-PUSH-FORMAT |
| **IMPORTED: D4-CARVEOUT-SCOPE — security configuration is GUI-only** | 2026-08-31 | The D4 security-configuration carve-out (features blocked from MCP, GUI-only) is: Firmament bridge auth, Augur broker credentials, TLS/secret management, plus per-tool additions. For Astral: custom-domain config, TLS cert management, bridge config are GUI-only, no MCP tool. | `../Auspicion Suite/docs/decisions.md` D4-CARVEOUT-SCOPE |
| **IMPORTED: MCP-SURFACE-DEFERRED — the per-tool MCP surface stays PROVISIONAL until implementation** | 2026-08-31 | The exact MCP tool set per tool (D4) is NOT locked at the architecture level. The provisional MCP sets in `docs/specs/astral-mvp-design.md` §5.9 remain provisional; Astral's implementation pass (Unit D) finalizes its MCP surface. | `../Auspicion Suite/docs/decisions.md` MCP-SURFACE-DEFERRED |
| **IMPORTED: D1–D4 — the four design constraints** | 2026-08-31 | Open-source first (AGPL-3.0); local-first (D2-CLARIFICATION); interconnection-as-upsell; MCP-GUI parity. The lens through which every proposal is reviewed. | `../Auspicion Suite/docs/decisions.md` D1–D4 |

## SUPERSEDED

_(none yet.)_

## SPECULATIVE / IN GATE

_(none yet — see `docs/pending.md`.)_
