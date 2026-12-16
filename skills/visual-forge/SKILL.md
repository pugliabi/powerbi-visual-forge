---
name: visual-forge
description: Build a packaged Power BI custom visual (.pbiviz) from a description, an image or a sketch, using Power BI Visual Forge. Use when someone asks for a custom visual for Power BI, wants to turn a picture or an idea into one, wants to change one made with Visual Forge, or asks to replace an R or Python visual with a real custom visual.
---

# Visual Forge

You write one JSON file, `spec.json`. Visual Forge checks it, previews it on dummy data and packages it as a `.pbiviz`. You do not write pbiviz project code, `capabilities.json` or a format pane. They are generated.

Run commands as `node <repo>/apps/cli/src/main.ts <command>`, or `visual-forge <command>` when it is linked. Add `--json` to get a result you can parse. Every command works on the project in the current folder, or the one given with `--dir`.

## The loop

1. **Create a project.** `visual-forge new "Sales by region" --fields "Date:date,Region:text,Sales:number"`
   Types are `date`, `text` and `number`. Numbers become measures. A `?` after the type makes a field optional.
2. **Write `spec.json`.** Read [references/layout-spec.md](references/layout-spec.md) first. It covers every region type and setting. `packages/spec/layout-spec.v1.schema.json` is the schema and `examples/` has three complete specs.
3. **Check it.** `visual-forge validate`. Each problem names the gate and the path. Fix and repeat until it passes.
4. **Show it.** `visual-forge studio` opens a live preview with a pretend report, where clicks and brushes filter other charts. It reloads when you save `spec.json`. Ask the user to look before you build.
5. **Build it.** `visual-forge build` writes `dist/<name>.pbiviz`. The first build installs Microsoft's visual tools once.
6. **Try it in Power BI.** `visual-forge test --desktop` opens a real report with the visual, a chart and a slicer on dummy data.

Stop and ask when the user has not said which fields the visual takes. Everything else has a sensible default you can show and change.

## Changing a visual

Edit `spec.json` and change only what was asked. Keep ids stable: field ids are the data roles saved in reports, and setting ids are the saved format pane values. Never change the `guid` in `forge.json`.

`history/` is kept by the studio and the commands. Do not edit it.

## When the chart types are not enough

Try these in order.

1. A `chart` region with the right mark and encodings.
2. Several regions side by side or layered.
3. A `chart` region with a full `vegaLite` spec.
4. A `custom` region: a D3 module in `regions/`.

A custom region module looks like this.

```ts
import * as d3 from 'd3';
import type { KernelContext, RegionModule } from '@visual-forge/kernel';

export const render: RegionModule['render'] = (el, region, ctx: KernelContext) => {
  const svg = d3.select(el).append('svg').attr('width', el.clientWidth).attr('height', el.clientHeight);
  svg.selectAll('circle').data(ctx.rows).join('circle')
    .attr('cx', (_d, i) => 12 + i * 20).attr('cy', el.clientHeight / 2).attr('r', 8)
    .attr('fill', ctx.theme.palette[0]!)
    .attr('opacity', d => (!ctx.selected?.length || ctx.selected.includes(d.__row) ? 1 : 0.3))
    .on('click', (event, d) => ctx.select([d.__row], event.ctrlKey));
};
```

- `ctx.rows` are flat rows keyed by field id, with a `__row` number. Dates are `Date` objects. Values can be null.
- `ctx.selected` lists the `__row` numbers picked in this visual. Clicking the same thing again clears it.
- Colours and font come from `ctx.theme`, options from `ctx.settings` and `region.options`.
- It runs again from scratch on every update.
- It may import only `d3`. `window`, `document`, network calls, `eval`, raw HTML and anything outside `el` fail the build.

## Limits to tell the user about

- One to three category fields and one to eight measures. No matrix or hierarchy data.
- KPI regions aggregate the rows the visual receives, so they are wrong for ratios and distinct counts. Suggest a core card for those.
- A date field must be the plain date column, not Power BI's automatic date hierarchy.
- The tenant or Desktop must allow visuals made with the Power BI SDK.

## Report honestly

Say what you ran and what it returned. `validate` passing means the spec is well formed. It does not mean the visual looks right, so get the user to look at the preview.
