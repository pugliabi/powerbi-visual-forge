---
description: Writing a custom region in D3, for what the chart types and Vega-Lite cannot draw, such as a radar chart, a network, a correlation plot, a gauge or a custom shape. Read it before writing anything in regions/.
names: radar, spider chart, web chart, star chart, net chart, network chart, node-link, graph of connections, correlation plot, correlation matrix, corrplot, gauge, waffle chart, sankey, chord, sunburst, treemap
---
# Custom drawing

First be sure it is needed. `chart` covers the usual marks and `vegaLite` covers layers, rules, ticks, small multiples and labels. Choose a custom region for shapes neither can make.

## The module

A TypeScript file in `regions/` with one export:

```ts
import * as d3 from 'd3';
import type { KernelContext, RegionModule } from '@visual-forge/kernel';

export const render: RegionModule['render'] = (el, region, ctx: KernelContext) => {
  const { clientWidth: width, clientHeight: height } = el;
  const svg = d3.select(el).append('svg').attr('width', width).attr('height', height);
  svg.selectAll('circle').data(ctx.rows).join('circle')
    .attr('cx', (_d, i) => 12 + i * 20).attr('cy', height / 2).attr('r', 8)
    .attr('fill', ctx.theme.palette[0]!)
    .attr('opacity', d => (!ctx.selected?.length || ctx.selected.includes(d.__row) ? 1 : 0.3))
    .on('click', (event, d) => ctx.select([d.__row], event.ctrlKey))
    .on('mousemove', (event, d) => ctx.showTooltip(d.__row, event.clientX, event.clientY, [{ name: 'Sales', value: String(d.sales) }]))
    .on('mouseleave', () => ctx.hideTooltip());
};
```

The region in `spec.json` is then `"type": "custom"` with `"module": "regions/name.ts"` and `"fields"`, the ids it reads.

## Three to copy from

`examples/custom/` holds three finished ones, each a `spec.json` and a module: a radar (spider) chart, a network chart and a correlation plot. They show the parts that are easy to get wrong:

- **Roles, not field ids, in the code.** The module reads `region.options.roles`, such as `{ "axis": "product", "value": "score" }`, so the same file works for any fields.
- **Rows behind every mark.** Each dot or link keeps the `__row` numbers it stands for and passes them to `ctx.select`. A mark that stands for all rows, like a correlation, tells with a tooltip and selects nothing.
- **Things to click go on top**, and filled shapes under them take no pointer events.
- **Choices for the report author** are settings in the layout (`toggle`, `choice`, `number`) that the module reads from `ctx.settings` by id.
- **A layout that needs working out**, like a network, is run to its end before drawing, so the same rows always give the same picture.

## What `ctx` gives you

- `rows`: flat rows keyed by field id, each with a `__row` number. Dates are `Date` objects. Any value can be null.
- `fields`: the fields bound right now. An optional one may be missing.
- `theme`: `palette`, `foreground`, `background`, `muted`, `good`, `bad`, `font`, `highContrast`.
- `settings`: the format pane values by setting id. `region.options` holds fixed options.
- `selected`: the `__row` numbers picked in this visual.
- `select(rows, multi)`, `showTooltip(row, x, y, items)`, `hideTooltip()`, `showContextMenu(row, x, y)`.
- `applyRangeFilter(fieldId, min, max)` filters the report. It changes how clicks behave, so read clicks-and-filters.md first.

## Rules the checks enforce

- Import only `d3`, and types from `@visual-forge/kernel`.
- Start from `el`: `d3.select(el)`. Selecting by name from the whole page fails.
- No `window`, `document`, network, `eval`, raw HTML, links, images or web addresses.
- No `setTimeout` or `setInterval` with text.

## Drawing it well

- It runs again from scratch, with `el` empty, on every data change and resize. Keep nothing between runs.
- Size from `el`. Work out font and stroke sizes from the smaller side, and hide labels that do not fit.
- Handle no rows, one row, nulls, zero totals and negative numbers without dividing by zero.
- Colors come from `ctx.theme`. In high contrast use only `foreground` and `background`.
