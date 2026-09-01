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

## Round 1 — (no gaps yet)

The Astral project is scaffolded (2026-09-01); no source code exists yet, so no
tool defects have been discovered. The first handoff round will open when a
suite tool's source is consumed against its `docs/specs/*.md` contract.

## Handoff mechanics

- The owning project receives these as issues (symptom / reproduction / root
  cause / proposed fix shape above). File them against the tool's own tracker.
- None of these require a behavior change in THIS repo to unblock; the consumer
  workarounds are in place.
- Environment-only findings and top-level architecture questions are NOT tool
  defects — they are recorded in `docs/decisions.md` / `docs/pending.md` for
  this repo's own maintenance.
