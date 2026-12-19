<p align="center">
  <img src="docs/images/banner.png" alt="Power BI Visual Forge: make a custom visual by saying what you want" width="100%">
</p>

# Power BI Visual Forge

Make a Power BI custom visual by saying what you want, showing a picture, or sketching it.

Visual Forge is an app for your own computer. You describe or draw a visual, pick from two or three live layouts, arrange it by hand, and test it in a pretend report. Then it builds a real `.pbiviz` file that you import into any Power BI report. You do not write code.

It has no AI of its own and stores no key. It uses the coding agent you already have: Claude Code, Codex or GitHub Copilot. Sketching, editing, testing and building work without one.

## Watch it work

[![The tour: from installing, through one sentence, to a finished visual](docs/images/visual-forge-tour.gif)](docs/images/visual-forge-tour.mp4)

This is the whole way from installing to a finished `.pbiviz`, with Claude Code doing the AI steps. Waiting is sped up, and each wait shows its real seconds. For full size, with pause and rewind, [open the video](docs/images/visual-forge-tour.mp4) (under 2 minutes).

## Quickstart

You need Windows and Node 22.18 or newer. In this folder, run:

```
npm run install-app
```

Open **Visual Forge** from the Start menu. To use the AI steps, press the gear, choose your agent and press **Check it works**.

The installer needs no administrator rights. It also adds a `visual-forge` command. Run it again to update. `npm run uninstall-app` takes the app away and keeps your visuals and settings. The full walkthrough is in [Getting started](docs/getting-started.md).

## A tour of what you can do

### Say what you want

![Typing a request and getting two or three live layouts](docs/images/ask.gif)

List the fields your visual takes, then type what you want in the **Ask** panel. You can also paste a picture of a chart. The assistant answers with two or three layouts that already work on sample data. If your request leaves out something that matters, it asks one question first.

### Or sketch it, with no AI

![Drawing a line chart, a title and a big number, and turning them into a layout](docs/images/sketch.gif)

Pick a shape, drag it on the canvas and press **Use this layout**. Your boxes become a working visual at once.

### It knows its charts

![The fourteen kinds of chart that have a guide](docs/images/chart-gallery.png)

Ask for a lollipop, a variance chart, a dumbbell, a waterfall and more. The assistant has a guide with standards and a tested layout for 14 kinds of chart. It makes the chart you ask for, and says so when another one would suit your data better. See [Charts](docs/charts.md).

### Arrange it by hand and let the assistant finish

![Making the chart narrower by hand, then letting the assistant finish the layout](docs/images/refine-moves.gif)

On **Refine** you drag things where you want them. **Refine from my moves** lines up the rest around what you placed. It keeps your things where you put them, and you can undo it.

### Refine with questions

![One of the questions the assistant asks about the visual](docs/images/refine-questions.png)

**Refine with questions** asks three to five questions about this visual, one at a time. Press an answer, type your own, or skip. Then all the changes are made at once.

### Have it checked

![The assistant's review of how the visual looks, with fixes to press](docs/images/review.png)

**Check how it looks** has the assistant look at a picture of your visual as designed, at half size, in a dark report and in high contrast. It says what to fix and offers the fixes as buttons.

### Test it before you build

![The visual in the pretend report, where a click filters the other visuals](docs/images/test-report.png)

**Test** puts your visual in a pretend report with a bar chart and a list. Click a mark or drag a range, and the others filter the way they will in Power BI.

### Build it for real

![A finished build with the download button and the ways to test it in Power BI](docs/images/build.png)

**Build the visual** makes the `.pbiviz` with Microsoft's own tools, in about ten seconds after the first time. Download it, open a test report in Power BI Desktop, or publish one to a workspace.

### Go on where you left off

![The home screen with recent visuals](docs/images/home.png)

**Recent** lists the visuals that you or your agent worked on, wherever they are. **Browse** opens any other folder. A visual opens the way you left it, with its sketch, its conversation and the same screen.

## Beyond the built-in charts

![A radar chart, a network chart and a correlation plot](docs/images/custom-charts.png)

Anything D3 can draw can be a visual. [`examples/custom`](examples/custom) holds three finished ones: a radar (spider) chart, a network chart and a correlation plot. Open one with **Browse** to change it, or ask the assistant for one and it starts from these. Each has its own choices in the format pane, such as a spider web or circles for the radar, and which links to hide in the network.

## Beta features

![The Beta features switch in Settings](docs/images/beta-switch.png)

Turn on **Beta features** in Settings to try what is new. The app opens again with a Beta badge, and turning it off brings the usual screens back. A visual made in beta is an ordinary visual: it opens, builds and works the same with beta off.

### The same controls for every chart

![A waterfall chart from the guides, with a list for each of its fields](docs/images/beta-refine.png)

On **Refine**, the **Chart** list also holds 13 charts from the [chart guides](docs/charts.md), such as a waterfall or a bullet chart. Pick one and it is drawn on your fields, with no agent. One that needs more fields than your visual has says which. Every chart has a list for each field it shows.

### Drag a range to filter, on any chart with a date

![A range dragged across a line chart filters the other visuals in the pretend report](docs/images/beta-drag.png)

A chart with a date or a number along an axis can filter the report by a range you drag, also when it is written in Vega-Lite. **Test** shows it working before you build.

## Which agents work

| Agent | What we saw |
|---|---|
| Claude Code | Works, on a Claude subscription |
| Codex | Works on a ChatGPT account once **Model** is set to one that account may use |
| GitHub Copilot | Not confirmed. It was signed in, but the account's Copilot policy refused it |
| Any other | Through [your own command](docs/configuration.md#command) |

## From the command line, or from a chat

Everything works without the app too:

```
visual-forge new "Sales by region" --fields "Date:date,Region:text,Sales:number"
visual-forge propose --describe "a line per region I can drag across to filter the page" --dir sales-by-region
visual-forge accept 1 --dir sales-by-region
visual-forge picture look.png --dir sales-by-region
visual-forge build --dir sales-by-region
```

`visual-forge --help` lists the rest. Each command takes `--json`.

[`skills/visual-forge/SKILL.md`](skills/visual-forge/SKILL.md) teaches an agent to make visuals from a chat. What it makes shows up under **Recent** in the app.

## Good to know

- A visual takes one to three fields to group by and one to eight measures. It receives at most 30,000 rows.
- Use the plain date column in Power BI, not the automatic date hierarchy.
- Big numbers add up the rows the visual receives, so they are wrong for ratios and distinct counts.
- When a visual has a range you can drag to filter, a click filters the other visuals instead of highlighting them. Power BI does not allow both.
- Code that an agent writes for a custom drawing is checked and runs without network access. The check catches mistakes, not a determined attacker. Read the code before you share a visual that has some.

## Documentation

- [Getting started](docs/getting-started.md): install it, choose an agent, make your first visual
- [Features](docs/features.md): every screen, with an example each
- [The assistant](docs/assistant.md): what to ask, what it can change, what is sent
- [Charts](docs/charts.md): which chart for which question
- [Examples](docs/examples.md): ten recipes to follow
- [Configuration](docs/configuration.md): settings, folders and every command
- [Troubleshooting](docs/troubleshooting.md) and [FAQ](docs/faq.md)
- [Technical reference](docs/tech_reference.md) and [changelog](docs/changelog.md)

## Repository layout

```
apps/studio        the app's screens (React, Fluent UI)
apps/server        the local server behind them
apps/cli           the visual-forge command
packages/          the parts: layout spec, drawing kernel, builder, agent bridge and more
skills/            the skill and guides that agents read
examples/          three complete layouts, and three custom drawings in examples/custom
docs/              documentation, and the design in docs/superpowers
scripts/           the installer, and the recorder for the pictures in these docs
tests/             browser, build and Power BI Desktop tests
```

## Work on it

Run `npm install` once. `node apps/cli/src/main.ts` is `visual-forge` without installing it.

```
npm run typecheck
npm test                # unit tests
npm run test:browser    # kernel, pretend report and studio in a headless browser
npm run test:build      # real packages, run against a mock Power BI host
npm run docs:media      # records the pictures and the video again
```

The browser tests need `npx playwright install chromium-headless-shell` once. More in the [technical reference](docs/tech_reference.md).

---

This is an independent community project. It is not affiliated with or endorsed by Microsoft. Power BI and Microsoft Fabric are trademarks of Microsoft.
