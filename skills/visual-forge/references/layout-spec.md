# The layout spec

One JSON file describes a visual: its field wells, its regions and its format pane settings. The same file drives the preview and the packaged visual.

```json
{
  "specVersion": 1,
  "name": "Sales by region",
  "canvas": { "width": 640, "height": 360 },
  "fields": [],
  "regions": [],
  "settings": []
}
```

`canvas` is only the design size. Everything scales to the size the report gives the visual.

## Fields: the wells

Each entry of `fields` is one **well**: a place in Power BI where the report author drops fields. Choose the wells the visual needs.

```json
"fields": [
  { "id": "category", "displayName": "Category", "kind": "category", "type": "text", "accepts": "hierarchy",
    "sample": [{ "displayName": "Product category" }, { "displayName": "Product" }] },
  { "id": "legend", "displayName": "Legend", "kind": "category", "type": "text", "optional": true,
    "sample": [{ "displayName": "Region" }] },
  { "id": "measures", "displayName": "Measures", "kind": "measure", "type": "number", "accepts": "many",
    "sample": [{ "displayName": "Sales", "format": "$#,0" }, { "displayName": "Units" }, { "displayName": "Margin %", "format": "0.0%" }] }
]
```

- `id`: letters, digits and underscores, starting with a letter. Regions refer to it.
- `displayName`: the well's name in Power BI. Name it for its job: `Category`, `X axis`, `Y axis`, `Values`, `Measures`, `Legend`, `Details`, `Size`, `Target`, `Date`. **Never name a well after sample data.** A well called "Week" or "Sales" tells the author nothing when their data is about patients.
- `kind`: `category` (something to group by) or `measure` (a number to aggregate).
- `type`: `date`, `text` or `number`. A measure is always `number`.
- `optional`: the visual still draws without it.
- `format`: a Power BI format string. Optional.
- `accepts`: how many fields the well takes.
  - `one` (the default): a single field. The x axis and the value of a bar chart.
  - `many`: several fields side by side. Several measures for a correlation plot, a radar or a table of numbers.
  - `hierarchy`: levels to drill through, such as Year, Quarter, Month. Category wells only, and one per visual. Power BI then shows its drill buttons on the visual.
- `max`: the most fields a `many` or `hierarchy` well takes. Default 8 measures, 5 categories.
- `sample`: the fields the preview and the test report put in the well. This is where names like "Week" and "Sales" belong. Give `one` well one sample, and a `many` or `hierarchy` well two or more. For a hierarchy, list the levels top first. Every sample name must differ from the others in the visual. A sample can carry its own `type` and `format`. Sample measures are always numbers.

One to three category wells, one to eight measure wells. Every well that is not optional must be used by a region.
Power BI delivers one row per combination of the category fields that are on show.

### What a region gets from a well

A region names a well by its id: `{ "field": "measures" }`.

- **A well of one** is one value per row, under the well's id.
- **A `many` measure well in a chart** is drawn as one series per measure, named after the fields the author dropped. Lines overlap, bars stand side by side, and the names are the legend, so do not also set `color`. A KPI or a label that names the well shows its first measure.
- **A `many` or `hierarchy` category well** is one name per row: the levels on show joined, as in "Equipment / Bikes". After a drill there are more rows or other ones, and the chart needs no change.
- **A custom region** reads `ctx.wells.measures`: the list of fields in the well right now, each with a `displayName` and an `id` that is the key of its values in a row. Loop over that list. Never assume how many fields there are.
- **In `vegaLite`** the well's id holds the joined name or the first measure. Use a `chart` object or a custom region when every measure must show.

A brush can only filter by a well of one.

### Drill

A `hierarchy` well gets drill up, drill mode, next level and expand from Power BI, and the pretend report has the same four buttons. The visual does nothing for it: it is drawn again with the rows of the new level. Clicks should select as usual (`interactions.select`, or `ctx.select` in a custom region). In drill mode Power BI takes that click as "drill into this item".

## Regions

Every region has an `id`, a `type` and a `box`. Later regions draw on top of earlier ones.

`"box": { "x": 0, "y": 0.14, "w": 1, "h": 0.86 }` is in fractions of the canvas. `x + w` and `y + h` must be at most 1.

`style` is optional on every region: `role` (`title`, `subtitle`, `body`, `caption`), `align` (`left`, `center`, `right`), `bold`, `color`, `background`, `fontSize`.

### text

```json
{ "id": "title", "type": "text", "box": {}, "text": "{{field:netSales}} by {{field:region}}", "style": { "role": "title" } }
```

`{{field:id}}` becomes the field's display name. `{{setting:id}}` becomes a setting's value.

### kpi

```json
{ "id": "total", "type": "kpi", "box": {}, "value": { "field": "netSales", "aggregate": "sum" }, "label": "Total" }
```

`aggregate`: `sum`, `avg`, `min`, `max`, `first`, `last`. `first` and `last` mean the earliest and latest date. It aggregates the rows the visual receives, so it is wrong for ratios and distinct counts.

### shape

```json
{ "id": "card", "type": "shape", "box": {}, "shape": "rect", "stroke": { "theme": "muted" }, "strokeWidth": 1 }
```

`shape`: `rect`, `ellipse` or `line`. Lines take `direction`: `horizontal`, `vertical`, `down`, `up`. Put shapes before the regions that sit on them.

### chart

```json
{
  "id": "main", "type": "chart", "box": {},
  "chart": {
    "mark": "line",
    "encoding": { "x": { "field": "date" }, "y": { "field": "netSales" }, "color": { "field": "region" } },
    "interactions": { "select": "point", "brush": { "axis": "x", "asFilter": true } }
  }
}
```

- `mark`: `bar` (horizontal: measure on x, category on y), `column` (vertical: category on x, measure on y), `lollipop` (a thin stem and a dot, lying down or standing up like a bar), `line`, `area`, `point`, `arc`.
- `encoding`: `x`, `y`, `color`, `size`, `label`, `tooltip`. All marks but `arc` need `x` and `y`. `arc` needs `size` (a measure) and `color` (a category).
- A channel is `{ "field": "id" }` plus optional `title`, `format`, `aggregate` (`sum`, `avg`, `min`, `max`, `none`) and `sort` (`ascending`, `descending`, `value`, `-value`). Use `"sort": "-value"` on a bar chart's category to put the biggest first.
- `label` writes a value beside each mark. On bars, columns and lollipops, a label for the measure replaces the value axis.
- `tooltip` takes one channel or a list. Without it, the tooltip shows every field in the chart.
- `color` on the chart (not in `encoding`) sets one fixed color. Leave it out to follow the accent setting.
- `axes: false` hides axes, for sparklines. `legend: false` hides the legend. `stack: false` overlaps instead of stacking.
- `interactions.select: "point"` lets a click cross-filter the report. Use it on every chart unless told otherwise.
- `interactions.brush` adds drag to select a range. It filters the whole report unless you set `asFilter: false`. The field on that axis must be a date or number category.

Anything the chart object cannot express can be a full Vega-Lite spec instead of `chart`:

```json
{ "id": "bars", "type": "chart", "box": {}, "vegaLite": { "layer": [] }, "interactions": { "select": "point" } }
```

Leave out `data`, `width`, `height` and `$schema`. Use field ids as field names. For theme colors use `{ "expr": "vfForeground" }`, `vfBackground`, `vfMuted`, `vfAccent`, `vfGood` or `vfBad`. Rows that a `transform` sums up can still be clicked when they keep their category field. A `facet` without a `width` and `height` in its `spec` fills the region. Loading data from an address does not work.

To sort names by a value in a `vegaLite` spec, sum the rows first with a `transform`, then write the sort once, in the `encoding` that all layers share: `"sort": { "field": "sales", "op": "max", "order": "descending" }`. With `"op": "sum"` or `"-x"`, Vega-Lite drops the sort when a layer has its own filter. Charts that stand side by side must all sort by the same field, or their rows do not line up.

### custom

```json
{ "id": "gauge", "type": "custom", "box": {}, "module": "regions/gauge.ts", "fields": ["netSales"], "options": {} }
```

A TypeScript module in the project's `regions/` folder that draws with D3. Use it only when neither `chart` nor `vegaLite` can do the job.

## Colors

`{ "theme": "accent1" }` up to `accent8`, or `foreground`, `background`, `muted`, `good`, `bad`. These follow the report theme and high contrast mode. A hex value such as `"#FFB900"` is allowed, but only when the user asked for that color. `{ "setting": "accent" }` uses the value of a color setting.

## Settings

These become the format pane. Each has an `id`, `type`, `label` and `default`.

| Type | Default | What it does |
|---|---|---|
| `toggle` | `true` | With `appliesTo`, shows or hides those regions |
| `color` | `{ "theme": "accent1" }` | With `appliesTo`, colors those regions. Without it, it is the accent of the whole visual |
| `fontSize` | `11` | With `appliesTo`, sizes the text of those regions. Without it, it sizes chart and KPI labels |
| `number` | `5` | Read by custom regions, or by `fontSize` through a reference |
| `text` | `"Sales"` | Use it as `{{setting:id}}` in a text region or KPI label |
| `choice` | one of `choices` | `choices` is a list of `{ "value", "label" }`. Read by custom regions |

`appliesTo` is a region id or a list of them.

## A good layout

- Say the main thing once, large. One chart with a title and perhaps one KPI beats four small charts.
- A title needs about 0.12 to 0.16 of the height. A KPI needs at least 0.14. Give charts the rest.
- Use `line` or `area` for dates, `bar` or `lollipop` for names, `column` for a few ordered groups, `arc` only for two to five parts of a whole.
- `charts/` has a guide with a complete spec for 14 kinds of chart. `chart-standards.md` has the rules they share.
- Leave no large empty areas and no overlaps.
