# Power BI Visual Forge

A local studio that turns a sketch, a description or a picture into a packaged Power BI custom visual (`.pbiviz`).

Draw boxes on a canvas, or say what you want and pick from two or three live layouts. Drag, resize and change it on sample data. Try it in a pretend report where clicks filter other charts. Then build it and open it in a real Power BI report.

It uses the coding agent you already have for the AI steps and stores no model key. Sketching, refining, testing and building need no AI. Everything also works from the command line.

## Start

You need Node 22.18 or newer.

```
npm install
npm link --workspace apps/cli
visual-forge doctor
visual-forge studio my-visual
```

`npm link` puts `visual-forge` on your path. Without it, run `node apps/cli/src/main.ts` instead.

The first build installs Microsoft's visual tools into `~/.visual-forge`. After that a build takes under ten seconds.

## Turn on the AI steps

Put `forge.config.json` in your home folder:

```json
{ "agent": { "preset": "claude-code" } }
```

Use `codex` for Codex, or any other agent through its own command:

```json
{ "agent": { "command": "my-agent run --prompt {prompt}" } }
```

If `ANTHROPIC_API_KEY` is set on your computer, Claude Code uses it in place of your normal sign-in. To prevent that here, add `"unsetEnv": ["ANTHROPIC_API_KEY"]` next to `"preset"`.

## Commands

```
visual-forge new "Sales by region" --fields "Date:date,Region:text,Sales:number"
visual-forge studio sales-by-region
visual-forge propose --describe "a line per region I can drag across to filter the page"
visual-forge propose --image idea.png
visual-forge accept 1
visual-forge revise "put the total under the title"
visual-forge region main "a gauge with a needle"
visual-forge validate
visual-forge build
visual-forge test --desktop
visual-forge test --service --workspace <id>
```

Each one works on the current folder or `--dir <folder>`, and takes `--json`.

`test --desktop` opens a report with your visual, a core chart and a slicer. Press **Refresh now** when Desktop says the tables have no data.

To use your own sample data, save it as `data/sample.csv` in the project folder, with one column per field.

## For agents

[`skills/visual-forge/SKILL.md`](skills/visual-forge/SKILL.md) teaches an agent to build visuals from a chat, without the studio. [`layout-spec.md`](skills/visual-forge/references/layout-spec.md) describes the one file it writes.

## Good to know

- A visual takes one to three fields to group by and one to eight measures.
- Use the plain date column in Power BI, not the automatic date hierarchy.
- Big numbers add up the rows the visual receives, so they are wrong for ratios and distinct counts.
- In a visual with a range brush, a click filters other visuals instead of highlighting them, and the filter is saved with the report. Power BI does not allow both. Section 16 of the design explains why.
- Region code written by an agent is linted and runs in a sandboxed frame with no network. The lint catches mistakes, not a determined attacker, so read the code before you share a visual that has some.

## Work on it

```
npm run typecheck
npm test                # unit tests
npm run test:browser    # kernel, pretend report and studio in a headless browser
npm run test:build      # real packages, run against a mock Power BI host
node tests/desktop-acceptance.ts <VisualForgeTest.pbip>    # in Power BI Desktop
```

The browser tests need `npx playwright install chromium-headless-shell` once.

- Design: [`docs/superpowers/specs/2026-12-16-visual-forge-design.md`](docs/superpowers/specs/2026-12-16-visual-forge-design.md)
- After changing the shape of the layout spec, run `node packages/spec/src/make-schema.ts` and update the skill.

---

This is an independent community project. It is not affiliated with or endorsed by Microsoft. Power BI and Microsoft Fabric are trademarks of Microsoft.
