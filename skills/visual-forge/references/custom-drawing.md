---
description: Writing a custom region in D3, for what the chart types and Vega-Lite cannot draw, such as a gauge, a waffle chart or a custom shape. Read it before writing anything in regions/.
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

The region in `spec.json` is then `"type": "custom"` with `"module": "regions/name.ts"` and `"fields"`, the ids of the wells it reads.

## What `ctx` gives you

- `rows`: flat rows keyed by field id, each with a `__row` number. Dates are `Date` objects. Any value can be null.
- `fields`: the fields bound right now, one for each field the report author dropped. An optional well may have none.
- `wells`: the same fields by well id, in the order they sit in the well. For a well that takes several fields, loop over it and read each value by the field's `id`:

  ```ts
  const measures = ctx.wells.measures ?? [];            // whatever is in the Measures well right now
  const values = measures.map(f => row[f.id]);           // row keys are "measures_1", "measures_2", ...
  const names = measures.map(f => f.displayName);        // the real field names, for labels and tooltips
  ```

  Never write a field name or a count into the module. The author may drop two measures or eight, called anything. Say what is missing when there are too few ("Add at least two measures").
- A hierarchy well lists the levels on show. After a drill the module runs again with other rows and other levels, so read `ctx.wells` on every run. Keep `ctx.select` on the data points: in drill mode Power BI takes that click as "drill into this item".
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
