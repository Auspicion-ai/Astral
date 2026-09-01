# Astral — Agent Configuration

Context management and process guidelines for agents working in this
repository. This is the **Astral implementation project** — a locally-runnable
webhost for business online presence, part of the **Auspicion Suite** (a family
of interrelated, interoperable business services).

This repo holds Astral's **source, tests, and implementation**. The top-level
architectural plans (the shared design constraints, the component registry, the
integration matrix, and the per-concern behavior contracts) live in the
adjacent **Auspicion Suite** folder (`../Auspicion Suite/`). Astral's behavior
contract is `docs/specs/astral.md`; the feature-minimal design for the basic
business webhost is `docs/specs/astral-mvp-design.md`.

## The four design constraints (the suite's constitution)

These are the non-negotiable architectural constraints every suite tool must
satisfy. They are recorded as ACTIVE decisions in
`../Auspicion Suite/docs/decisions.md` (D1–D4) and are the lens through which
every proposal is reviewed.

1. **Open-source first (AGPL-3.0).** Tools are provided freely under an
   open-source license (currently bound to AGPL-3.0). The business product is a
   managed service for integration of tools outside the user's self-hosting
   capabilities, and/or support contracts for internal deployments.
2. **"If it can be local, it should be local."** Designing for local-first
   and/or intranet-internal deployment addresses data-residency/control needs
   (e.g. HIPAA). **D2-CLARIFICATION:** this does NOT preclude optional
   remote/cloud/as-a-service features — it means user choice between cloud and
   local wherever possible; remote-only features only when the design case
   requires them for maximal utility.
3. **Interconnection as the selling point.** Each tool gains/provides utility
   when combined with others. Integrations, not an arbitrary paywall.
4. **MCP-GUI feature parity.** Outside security-configuration features (blocked
   from MCP), all design features are accessible through both the human-facing
   UI and optionally exposable MCP endpoints.

## Astral's key decisions (imported from the suite)

- **ASTRAL-MVP-DEPLOYMENT:** the feature-minimal Astral targets **direct VPS /
  internet-visible hosting + DNS addressing + TLS-at-host**. Custom domains map
  via DNS (A/CNAME) to the VPS; TLS terminates at Astral itself (Let's Encrypt
  for public, self-signed for intranet). The Firmament bridge is an OPTIONAL,
  DEFERRED mechanism (for NAT/intranet scenarios), NOT the primary public path.
- **GRAPH-PUSH-FORMAT:** `provident-graph/1` is the canonical push contract with
  mandatory idempotency `(unitId, revision, contentHash)` and an honored `state`
  field. Ordering is by the **monotonic `revision`**, not wall-clock
  last-modified.
- **D4-CARVEOUT-SCOPE:** security configuration (custom-domain config, TLS cert
  management, bridge config) is GUI-only, no MCP tool.
- **MCP-SURFACE-DEFERRED:** the per-tool MCP surface stays PROVISIONAL until
  Astral's implementation pass finalizes it.

## Context budget rules (imported from the suite)

1. **75% threshold:** past 75% of available context, stop starting new work and
   switch to preparing handover documents so a fresh sub-agent can continue.
2. **50% task threshold:** a task estimated to take >50% of context is delegated
   to sub-agents, never done inline. **RCA-5:** a multi-unit deliverable must be
   delegated PER UNIT, not inlined as one pass.
3. **Handover must include a documentation-staleness review:** before any
   handover is reported complete, reconcile the active trackers
   (`docs/next-steps.md`, `docs/pending.md`, `docs/defects.md`,
   `docs/decisions.md`, `docs/HANDOFF.md`) and the relevant `docs/specs/*.md`
   against the ACTUAL repo/build state. Fix stale entries in the same pass.

## Process requirements

1. **TDD, always:** every source-code task is red → green → verify, in order:
   (a) write tests with the states / fail-states (red); (b) run them and report
   the failing set; (c) implement the least code that makes them green; (d)
   re-run the validation. A change that adds no test is itself a review finding.
   Delegation prompts must never be "implement X and add tests".
   **RCA-1:** do NOT invert the order — the red set must be RUN and REPORTED per
   unit BEFORE implementation. **RCA-2:** a multi-unit deliverable is split PER
   UNIT, each its own red→green→adversarial→greens cycle.
2. **Validation after features/tests:** after any feature or test change run the
   trio before reporting complete:
   ```
   npm test           # vitest — full suite
   npm run typecheck  # tsc --noEmit
   npm run build      # esbuild bundles
   ```
3. **Specs + decision records:** behavior contracts live in `docs/specs/*.md`
   (Astral's contract = `docs/specs/astral.md` + `docs/specs/astral-mvp-design.md`).
   Design decisions are recorded in `docs/decisions.md` as `DECIDED:` / `ACTIVE`
   / `SUPERSEDED` rows. Keep both in sync with the implementation.
4. **Document-archival loop:** after EACH significant change, run a cleanup
   pass: (a) merge new/changed info into the core docs; (b) archive obsolete
   docs into the GITIGNORED `archive/` dir; (c) repoint or remove every
   reference to an archived file. **Active trackers (maintained every pass):**
   `docs/defects.md`, `docs/decisions.md`, `docs/pending.md`, `docs/next-steps.md`.
5. **Defect-catalogue + handoff rule:** ANY defect or requirement gap discovered
   in a suite tool's source (a behavior that contradicts its `docs/specs/*.md`,
   a missing convenience an integration needs) is recorded in `docs/defects.md`
   with symptom / reproduction / root cause / proposed fix shape (owned by the
   tool's own repo). The finished catalogue is written to `docs/HANDOFF.md`
   before a pass is reported complete. DO NOT fix another tool's source from
   this repo.

## Process gates for sub-agents (imported)

1. **Proposal review — three-agent gate:** a user/design proposal that changes
   Astral's contract goes through three sequential read-only reviews first
   (validity → critique → change-analysis), then lands as
   `docs/specs/<proposal>-review.md` before any code.
2. **Delegation gate:** a code unit is only delegable once (a) its
   `docs/specs/*.md` contract exists, (b) a TestWriter unit has run and reported
   the red set. Reviewer sub-agents are read-only.
3. **Blind-test → subagent review loop:** after a feature/behavior change ships,
   its documentation + test claims are verified by agents who did NOT write
   them. A **writer** produces the green-scenario artifact from the
   DOCUMENTATION ONLY and runs it against the live modules. A **proofreader**
   audits the docs against code+specs. A **documentation reviewer** reconciles
   the unit's docs against the ACTUAL repo/build state after the greens.

## Roles (imported)

| Role | Tool set | Guardrails |
| --- | --- | --- |
| Architect (me / user) | read/edit | owns decisions; makes design calls |
| Reviewer | explore/general, read-only | never edits; returns findings; a code change with no test is a finding |
| SpecWriter | write/bash | writes `docs/specs/*.md` contracts; never implements alongside |
| TestWriter | write/bash | writes tests FIRST (red) from specs; never implements alongside |
| Implementer | read/edit/bash | runs only after TestWriter reports red; least code to go green; re-runs trio |
| Adversarial reviewer | explore/general, read-only | hunts edge cases / unauthorized access / malformed inputs AFTER each unit's green; records findings in the spec; host findings fixed here, package findings → defects.md/HANDOFF.md |
| Blind-test writer | write/bash | produces the green-scenario artifact from `docs/specs/*.md` + `*-greens.md` ONLY; runs scenarios against the live module |
| Proofreader | read/general, read-only | audits docs against code+specs; fixes doc/spec/version/test-count staleness |
| Documentation reviewer | explore/general, read-only | AFTER the greens: reconciles the unit's spec + `*-greens.md` + active trackers against the actual build; fixes stale entries in the SAME pass; record to `archive/reviews/<date>-<unit>-doc-review.md` |

## The gate topology (enforce in this order)

proposal ─▶ [role_validity ∥ role_critique] ─▶ role_architecture_review ─▶
role_change_analysis ─▶ role_spec_writer ─▶ role_test_writer (red) ─▶
role_implementer (green) ─▶ role_adversarial_reviewer ─▶
role_blind_test_writer ─▶ role_live_scenario_runner ─▶ role_proofreader ─▶
role_documentation_reviewer ─▶ validation trio ─▶ update trackers ─▶ DONE

Gates:
1. **Proposal-review gate** — run role_validity and role_critique in parallel,
   then role_architecture_review (informed by both), then role_change_analysis
   for the verdict. Only a passing review PLUS the user's go-ahead may proceed.
   PAUSE and get the user's go-ahead.
2. **Spec gate** — a code task is delegable only once its `docs/specs/*.md`
   contract exists AND the reviewer loop returned an empty list (or parked the
   remainder with a decision record). Otherwise delegate role_spec_writer.
3. **TDD gate (red → green)** — NEVER delegate "implement X and add tests".
   First role_test_writer (writes tests from the spec ONLY, reports the failing
   red set), then role_implementer (least code to green). Record the red set in
   the unit's DONE row.
4. **Adversarial gate** — after each unit's green, run role_adversarial_reviewer
   (read-only). Host findings fixed here + regression-tested; package findings
   go to defects.md + HANDOFF.md (never patch the package).
5. **Blind-greens gate** — role_blind_test_writer produces AND runs the
   `*-greens.md` set from the docs ONLY (no implementation read). A
   self-verified greens set is a review finding.
6. **Live-scenario gate** — role_live_scenario_runner attempts to follow the
   `*-greens.md` scenarios against the LIVE application (its MCP/UI tools),
   exercising full MCP/UI feature parity. If the required MCP tools are still a
   PENDING item, it writes a pending scenario battery
   (`docs/specs/<unit>-live-pending-battery.md`) for a later iteration of
   itself — parked scenarios are NOT a failure.
7. **Proofreader gate** — role_proofreader audits docs against code+specs and
   fixes doc inconsistencies.
8. **Documentation-review gate** — after the greens, role_documentation_reviewer
   reconciles the unit's spec + `*-greens.md` + the active trackers against the
   ACTUAL build; fix stale entries in the same pass; record to
   `archive/reviews/<date>-<unit>-doc-review.md`.
9. **Trio gate** — the validation trio must be green before reporting complete
   (npm test, npm run typecheck, npm run build).
10. **Tracker gate** — a change that fixes a defect, lands a decision, parks an
    item, or launches a speculative proposal MUST update the active trackers in
    the same pass. Run the archival loop.

## Reporting

When a pass is complete, report: which gates passed, the red/green counts per
unit, the adversarial findings, the blind-greens result, the doc-review pass,
and the trio result. Flag any regression before reporting completion.
