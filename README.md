# Power BI Visual Forge

A local studio that turns a sketch, a description or a picture into a packaged Power BI custom visual (`.pbiviz`).

Draw boxes on a canvas, or say what you want and pick from two or three live layouts. Drag, resize and change it on sample data. Try it in a pretend report where clicks filter other charts. Then build it and open it in a real Power BI report.

It uses the coding agent you already have for the AI steps and stores no model key. Sketching, refining, testing and building need no AI. Everything also works from the command line.

## Start

You need Windows and Node 22.18 or newer. In this folder, run:

```
npm run install-app
```

Then open **Visual Forge** from the Start menu. **Recent** lists the visuals you or your agent worked on, wherever they are. **Browse** opens any other folder. A visual opens the way you left it, with its unfinished sketch, its conversation and the same screen. New ones are saved in `Visual Forge` in your home folder. The app stops when you close its window.

The installer also adds the `visual-forge` command, which works in any folder:

```
visual-forge doctor
visual-forge studio my-visual
```

It copies the app to `%LOCALAPPDATA%\Programs\Visual Forge`, so you can move or delete this folder afterwards. Run it again to update. `npm run uninstall-app` removes everything but your visuals.

The first build installs Microsoft's visual tools into `~/.visual-forge`. After that a build takes under ten seconds.

## Turn on the AI steps

With an agent set up, the **Ask** panel is there on every screen. Describe a visual or show it a picture, ask which chart fits, say what to change, or press **Ask for help** when something fails. It answers, asks one question back, or makes a change you can undo. It never builds or publishes by itself.

**Check how it looks** has the assistant look at a picture of your visual, also at half size, in a dark report and in high contrast. It says what to fix and offers the fixes as buttons.

Open **Settings** (the gear), pick Claude Code, Codex or GitHub Copilot, and press **Check it works**. Or from the command line:

```
visual-forge agent claude-code --check
visual-forge agent codex --model gpt-5.6-terra
visual-forge agent                                # what is installed and signed in
```

It uses the subscription or account the agent is signed in to. An API key on your computer, such as `ANTHROPIC_API_KEY`, is hidden from the agent unless you choose it with `--sign-in api-key`.

The choice is saved in `forge.config.json` in your home folder. Any other agent works there through its own command:

```json
{ "agent": { "command": "my-agent run --prompt {prompt}" } }
```

## Commands

```
visual-forge new "Sales by region" --fields "Date:date,Region:text,Sales:number"
visual-forge studio sales-by-region
visual-forge recent
visual-forge propose --describe "a line per region I can drag across to filter the page"
visual-forge propose --image idea.png
visual-forge accept 1
visual-forge ask "which chart would show who sells the most?" --step start
visual-forge review
visual-forge picture look.png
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

## Charts it knows

Ask for a chart by name, or for advice. The assistant has standards and a tested layout for lollipop, variance (IBCS style), dumbbell, slope, bullet, waterfall, stacked and 100% bars, small multiples, line, heatmap, scatter, distribution, bump and Pareto charts. It makes the chart you ask for, and says so when another one would suit your data better.

Lollipop is also a chart type of its own, in the sketch tools and the chart list.

## For agents

[`skills/visual-forge/SKILL.md`](skills/visual-forge/SKILL.md) teaches an agent to build visuals from a chat, without the studio. [`layout-spec.md`](skills/visual-forge/references/layout-spec.md) describes the one file it writes. The other files in `references/` are short guides for each step. The Ask panel gives its agent the same ones, so improving a guide improves both.

## Good to know

- A visual takes one to three fields to group by and one to eight measures.
- Use the plain date column in Power BI, not the automatic date hierarchy.
- Big numbers add up the rows the visual receives, so they are wrong for ratios and distinct counts.
- In a visual with a range brush, a click filters other visuals instead of highlighting them, and the filter is saved with the report. Power BI does not allow both. Section 16 of the design explains why.
- Region code written by an agent is linted and runs in a sandboxed frame with no network. The lint catches mistakes, not a determined attacker, so read the code before you share a visual that has some.

## Work on it

Run `npm install` once. `node apps/cli/src/main.ts` is `visual-forge` without installing it.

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
