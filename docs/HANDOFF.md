# Astral → Suite-Tool Issue Handoff

This is the issue-handoff document (AGENTS.md item 5): the finished catalogue
of requirement gaps / defects discovered while building Astral or consuming a
suite tool's source. Each row is an issue candidate for the ORIGINAL project
(the tool's own adjacent folder). This repo does NOT fix another tool's source
— the fix shapes below are owned by the tool's project.

Full catalogue: `docs/defects.md` (this file is the handoff assembly; defects.md
is the living tracker). Where relevant, "consumer workaround" = what Astral
does today so the gap is not blocking.

---

## Round 1 — (no sibling-tool defects yet)

Unit A (core webhost) is implemented (2026-09-01). The adversarial pass recorded
5 spec gaps (GAP-1–5) in `docs/defects.md`; these were **Astral-internal
requirement gaps** (they reference Astral's own `docs/specs/astral-mvp-design.md`
sections), NOT sibling-tool defects, so they were not handoff candidates. All 5
are now **RESOLVED** (GAP-1/2/3/4 in code+tests+spec, GAP-5 via the §5.4.1
"HTTP surface" spec pin).

Unit B (authoring + assets + site) is implemented (2026-09-01). Its adversarial
pass recorded 2 spec gaps (GAP-6–7) in `docs/defects.md`; these are also
**Astral-internal requirement gaps** (they reference Astral's own
`docs/specs/astral-mvp-design.md` sections), NOT sibling-tool defects, so they
are not handoff candidates.

Unit C (public serving) is implemented (2026-09-01). Its adversarial pass
recorded 2 spec gaps (GAP-8–9) in `docs/defects.md`; these are also
**Astral-internal requirement gaps** (they reference Astral's own
`docs/specs/astral-mvp-design.md` sections), NOT sibling-tool defects, so they
are not handoff candidates.

Unit D (MCP surface) is implemented (2026-09-01). Its adversarial pass recorded
1 package gap (GAP-10) in `docs/defects.md` (double-encoded asset path stored
but unservable); this is an **Astral-internal requirement gap** (it references
Astral's own `docs/specs/astral-mvp-design.md` §5.6/§7.6), NOT a sibling-tool
defect, so it is not a handoff candidate.

No suite tool's source has been consumed against its contract yet, so no
sibling-tool defect has been discovered. The first handoff round will open when
a suite tool's source is consumed against its `docs/specs/*.md` contract.

## Handoff mechanics

- The owning project receives these as issues (symptom / reproduction / root
  cause / proposed fix shape above). File them against the tool's own tracker.
- None of these require a behavior change in THIS repo to unblock; the consumer
  workarounds are in place.
- Environment-only findings and top-level architecture questions are NOT tool
  defects — they are recorded in `docs/decisions.md` / `docs/pending.md` for
  this repo's own maintenance.
