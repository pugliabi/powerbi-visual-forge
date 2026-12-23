---
description: Gains and losses that add up to a total, step by step. Explains what drove a change.
names: waterfall, bridge chart, cascade, flying bricks, profit bridge, walk chart
---
# Waterfall chart

**Answers:** which parts pushed the total up, and which pulled it down?
**Needs:** one text category (the drivers) and one measure that can be negative.

## Use it

- Three to about ten steps that add up, with gains and losses.

## Use something else

- All parts are positive and only their size matters: sorted bars, which share a baseline.
- Several breakdowns side by side: stacked bars (part-to-whole.md). Waterfalls crowd each other.
- Power BI has its own waterfall. Say so when it does the whole job. This one adds your order, labels and colors.

## Standards

- **Order:** gains first, then losses, each by size. Dates and process steps keep their own order.
- **Three colors:** gain, loss and a neutral total. The colors mean good and bad, so swap them for costs.
- **A label on every step**, with a sign. Floating blocks share no baseline, so nobody can read their height. With labels, drop the axis and grid.
- **The total stands on zero** and is a full bar. Never cut it with a break mark. If the steps are tiny beside the total, leave the total out and show the steps.
- Put small steps together as "Other", so labels fit without turning.

## Spec

```json
{
  "specVersion": 1, "name": "What drove the change", "canvas": { "width": 600, "height": 360 },
  "fields": [
    { "id": "product", "displayName": "Category", "kind": "category", "type": "text", "sample": [{ "displayName": "Product" }] },
    { "id": "change", "displayName": "Values", "kind": "measure", "type": "number", "sample": [{ "displayName": "Change" }] }
  ],
  "regions": [
    { "id": "title", "type": "text", "box": { "x": 0, "y": 0, "w": 1, "h": 0.13 }, "text": "{{field:change}} by {{field:product}}", "style": { "role": "title" } },
    {
      "id": "main", "type": "chart", "box": { "x": 0, "y": 0.15, "w": 1, "h": 0.85 }, "interactions": { "select": "point" },
      "vegaLite": {
        "encoding": { "x": { "field": "step", "type": "ordinal", "axis": null, "scale": { "paddingInner": 0.25 } } },
        "layer": [
          {
            "transform": [
              { "aggregate": [{ "op": "sum", "field": "change", "as": "change" }], "groupby": ["product"] },
              { "window": [{ "op": "sum", "field": "change", "as": "end" }, { "op": "row_number", "as": "step" }], "sort": [{ "field": "change", "order": "descending" }] },
              { "calculate": "datum.end - datum.change", "as": "start" },
              { "calculate": "max(datum.start, datum.end)", "as": "top" },
              { "calculate": "min(datum.start, datum.end)", "as": "bottom" }
            ],
            "layer": [
              { "mark": { "type": "bar" }, "encoding": { "y": { "field": "start", "type": "quantitative", "axis": null, "scale": { "padding": 20 } }, "y2": { "field": "end" }, "color": { "condition": { "test": "datum.change < 0", "value": { "expr": "vfBad" } }, "value": { "expr": "vfGood" } } } },
              { "transform": [{ "filter": "datum.change >= 0" }], "mark": { "type": "text", "dy": -8 }, "encoding": { "y": { "field": "top", "type": "quantitative" }, "text": { "field": "change", "type": "quantitative", "format": "+,.0f" } } },
              { "transform": [{ "filter": "datum.change < 0" }], "mark": { "type": "text", "dy": 9 }, "encoding": { "y": { "field": "bottom", "type": "quantitative" }, "text": { "field": "change", "type": "quantitative", "format": "+,.0f" } } },
              { "mark": { "type": "text", "baseline": "top", "dy": 6 }, "encoding": { "y": { "value": { "expr": "height" } }, "text": { "field": "product" } } }
            ]
          },
          {
            "transform": [{ "aggregate": [{ "op": "sum", "field": "change", "as": "total" }], "groupby": [] }, { "calculate": "999", "as": "step" }, { "calculate": "'Total'", "as": "word" }, { "calculate": "0", "as": "ground" }],
            "layer": [
              { "mark": { "type": "bar", "color": { "expr": "vfMuted" } }, "encoding": { "y": { "field": "ground", "type": "quantitative" }, "y2": { "field": "total" } } },
              { "mark": { "type": "text", "dy": -8, "fontWeight": "bold" }, "encoding": { "y": { "field": "total", "type": "quantitative" }, "text": { "field": "total", "type": "quantitative", "format": ",.0f" } } },
              { "mark": { "type": "text", "baseline": "top", "dy": 6, "fontWeight": "bold" }, "encoding": { "y": { "value": { "expr": "height" } }, "text": { "field": "word" } } }
            ]
          }
        ]
      }
    }
  ],
  "settings": [
    { "id": "showTitle", "type": "toggle", "label": "Title", "default": true, "appliesTo": "title" },
    { "id": "labelSize", "type": "fontSize", "label": "Label size", "default": 11 }
  ]
}
```
