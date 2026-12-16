# AGENTS.md

Guidance for coding agents working in this repository.

## Start here

Read `docs/superpowers/specs/2026-12-16-visual-forge-design.md` before writing anything. It is the source of truth for behaviour, names and scope. If the spec and this file disagree, the spec wins.

## Rules

- **Keep this repository private.** It is a gift that has not been given yet. Do not publish it, open public issues, or post about it.
- **Never commit secrets.** No tokens, keys or tenant-specific IDs. The studio stores no model key by design (spec section 8).
- **One kernel.** The code that draws a layout spec lives only in `packages/kernel` and is shared by the preview and the packaged visual (spec section 3). Never fork drawing logic into the studio or the template.
- **Only `ProjectStore` touches storage, only `Packager` packages, only `AgentBridge` runs an agent** (spec section 12). These three seams are what let the studio become a Fabric workload later.
- **The layout spec is the contract.** Any change to its shape updates the JSON Schema, the types, the examples and `skills/visual-forge/SKILL.md` in the same commit.
- **Colours come from the theme** unless a spec gives an explicit hex value.
- **Custom region modules are untrusted.** Keep the lint and the sandboxed preview frame in place (spec sections 6, 7 and 10).

## Build order

Follow the milestones in spec section 15, in order. Each one must work on its own before the next starts. Milestones 1 to 4 need no AI and no Fabric access.

## Before calling something done

Run the tests in spec section 14 for the milestone you touched. For milestone 2 and later, build the range-slicer example and confirm the `.pbiviz` passes the verify gate. Report what you ran and what it returned.

## Technical checks

Spec section 16 lists unknowns with fallbacks. When you hit one, test it, record the result in the spec, and take the fallback if it fails. Do not work around a failed check silently.
