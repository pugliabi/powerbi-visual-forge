---
description: Shares of a total, for one or several totals. What to do when someone asks for a pie, donut, treemap or stacked bar.
names: part to whole, stacked bar, stacked column, 100% stacked, pie, donut, doughnut, share, mix, composition, treemap, percentage breakdown
---
# Part to whole

**Answers:** what is the total made of, and how does that mix differ?
**Needs:** one measure that adds up, one category for the parts, and optionally one for the wholes.

## Choose

| The reader wants to | Use |
|---|---|
| See one split at a glance, two to five parts | `arc` with labels, or one stacked bar |
| Compare or rank the parts of one total | Sorted `bar`: one baseline beats angles |
| Compare the mix across groups | 100% stacked bars, below |
| Compare the totals and see the mix | Normal stacked `bar` or `column` |
| Follow the mix over time | Stacked `area` for up to four parts, else small multiples |

## Standards

- The parts must **add up to a whole**. Never stack averages, rates or overlapping groups.
- **At most five or six parts.** Put the rest in "Other".
- **The part that matters sits on the baseline.** Only that one and the last can be compared exactly.
- Same order and same colors in every bar. The legend follows that order.
- A 100% bar hides that one group may be ten times bigger. Say so, or show the totals too.
- A pie starts at the top, largest first, with the share written on it. No 3D, no exploded slices. Never two pies to compare.

## Spec

```json
{
  "specVersion": 1, "name": "Mix by region", "canvas": { "width": 600, "height": 340 },
  "fields": [
    { "id": "region", "displayName": "Category", "kind": "category", "type": "text", "sample": [{ "displayName": "Region" }] },
    { "id": "channel", "displayName": "Legend", "kind": "category", "type": "text", "sample": [{ "displayName": "Channel" }] },
    { "id": "sales", "displayName": "Values", "kind": "measure", "type": "number", "sample": [{ "displayName": "Sales" }] }
  ],
  "regions": [
    { "id": "title", "type": "text", "box": { "x": 0, "y": 0, "w": 1, "h": 0.13 }, "text": "Share of {{field:sales}} by {{field:channel}}", "style": { "role": "title" } },
    {
      "id": "main", "type": "chart", "box": { "x": 0, "y": 0.15, "w": 1, "h": 0.85 }, "interactions": { "select": "point" },
      "vegaLite": {
        "transform": [{ "aggregate": [{ "op": "sum", "field": "sales", "as": "sales" }], "groupby": ["region", "channel"] }],
        "mark": { "type": "bar", "height": { "band": 0.65 }, "stroke": { "expr": "vfBackground" }, "strokeWidth": 2 },
        "encoding": {
          "y": { "field": "region", "type": "nominal", "title": null, "axis": { "ticks": false, "domain": false } },
          "x": { "field": "sales", "type": "quantitative", "stack": "normalize", "title": null, "axis": { "format": ".0%", "tickCount": 4 } },
          "color": { "field": "channel", "type": "nominal", "legend": { "title": null, "orient": "top" } }
        }
      }
    }
  ],
  "settings": [
    { "id": "showTitle", "type": "toggle", "label": "Title", "default": true, "appliesTo": "title" },
    { "id": "accent", "type": "color", "label": "First color", "default": { "theme": "accent1" } },
    { "id": "labelSize", "type": "fontSize", "label": "Label size", "default": 11 }
  ]
}
```
