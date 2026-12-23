---
name: visual-forge
description: Build a packaged Power BI custom visual (.pbiviz) from a description, an image or a sketch, using Power BI Visual Forge. Use when someone asks for a custom visual for Power BI, wants to turn a picture or an idea into one, wants to change one made with Visual Forge, or asks to replace an R or Python visual with a real custom visual.
---

# Visual Forge

You write one JSON file, `spec.json`. Visual Forge checks it, previews it on dummy data and packages it as a `.pbiviz`. You do not write pbiviz project code, `capabilities.json` or a format pane. They are generated.

Run commands as `node <repo>/apps/cli/src/main.ts <command>`, or `visual-forge <command>` when it is linked. Add `--json` to get a result you can parse. Every command works on the project in the current folder, or the one given with `--dir`.

## The loop

1. **Create a project.** `visual-forge new "Sales by region" --fields "Date:date,Legend:text?,Values:number"`
   Each name is a field well in Power BI, so name it for its job, not after the user's data. Types are `date`, `text` and `number`. Numbers become measures. A `?` at the end makes a well optional. `Measures:number:many` is one well for several fields, and `Category:text:hierarchy` one to drill through.
2. **Write `spec.json`.** Read [references/layout-spec.md](references/layout-spec.md) first. It covers every region type and setting. `packages/spec/layout-spec.v1.schema.json` is the schema and `examples/` has five complete specs.
3. **Check it.** `visual-forge validate`. Each problem names the gate and the path. Fix and repeat until it passes.
4. **Show it.** `visual-forge studio` opens a live preview with a pretend report, where clicks and brushes filter other charts. It reloads when you save `spec.json`. Ask the user to look before you build.
5. **Look at it yourself.** `visual-forge picture look.png` saves one picture with four views. Open it, compare it with [reviewing-the-look.md](references/reviewing-the-look.md), and fix what is wrong before you go on.
6. **Build it.** `visual-forge build` writes `dist/<name>.pbiviz`. The first build installs Microsoft's visual tools once.
7. **Try it in Power BI.** `visual-forge test --desktop` opens a real report with the visual, a chart and a slicer on dummy data.

## Guides

Read the one that fits before you act.

| When | Read |
|---|---|
| Working out what a description, picture or sketch means | [understanding-the-request.md](references/understanding-the-request.md) |
| Choosing or comparing charts | [choosing-a-chart.md](references/choosing-a-chart.md) |
| Making any chart | [chart-standards.md](references/chart-standards.md), and the guide for that chart in [references/charts/](references/charts/): lollipop, variance, dumbbell, slope, bullet, waterfall, part to whole, small multiples, line, heatmap, scatter, distribution, bump, pareto |
| Changing a layout | [editing-the-layout.md](references/editing-the-layout.md) |
| Selecting, cross-filtering, dragging a range | [clicks-and-filters.md](references/clicks-and-filters.md) |
| Drawing what charts cannot | [custom-drawing.md](references/custom-drawing.md) |
| A build, Desktop or workspace problem | [fixing-power-bi-problems.md](references/fixing-power-bi-problems.md) |

## Going on with earlier work

`visual-forge recent` lists the visuals worked on lately, with their folders. Always start a visual with `visual-forge new`, so the user finds it under Recent in the app and can go on there. Leave `spec.json` valid when you stop.

Choose the wells yourself from what the visual is: an axis and a value for a bar chart, one well of several measures for a correlation plot or a radar, a hierarchy when the user wants to drill. Put the user's own field names in each well's `sample`, never in its name. Stop and ask only when you cannot tell what data the visual is about. Everything else has a sensible default you can show and change.

## Changing a visual

Edit `spec.json` and change only what was asked. Keep ids stable: field ids are the data roles saved in reports, and setting ids are the saved format pane values. Never change the `guid` in `forge.json`.

`history/` is kept by the studio and the commands. Do not edit it.

## When the chart types are not enough

Try these in order.

1. A `chart` region with the right mark and encodings.
2. Several regions side by side or layered.
3. A `chart` region with a full `vegaLite` spec.
4. A `custom` region: a D3 module in `regions/`.

[custom-drawing.md](references/custom-drawing.md) has the module's shape, what it receives and what the checks refuse.

## Limits to tell the user about

- One to three category wells and one to eight measure wells. A well can take several fields. One well per visual can be a hierarchy to drill through. No matrix data.
- KPI regions aggregate the rows the visual receives, so they are wrong for ratios and distinct counts. Suggest a core card for those.
- A date well that takes one field must get the plain date column, not Power BI's automatic date hierarchy. To drill Year, Quarter, Month, make the well a `hierarchy`.
- The tenant or Desktop must allow visuals made with the Power BI SDK.

## Report honestly

Say what you ran and what it returned. `validate` passing means the spec is well formed. It does not mean the visual looks right. Look at the picture, and get the user to look at the preview.
