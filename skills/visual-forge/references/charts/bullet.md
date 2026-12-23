---
description: A bar for the actual value with a marker for its target. The compact answer to "are we there yet?", and what to use in place of a gauge.
names: bullet, bullet chart, bullet graph, target chart, goal, progress bar, gauge, speedometer, thermometer, dial
---
# Bullet chart

**Answers:** did each one reach its target, and by how much did it miss?
**Needs:** one category, the actual and the target in the same unit.

## Use it

- One to about 12 names, each with its own target.
- In place of gauges: a dial takes ten times the space for one number, and angles are harder to compare than lengths. If someone asks for a gauge, offer this and say why. Draw the gauge if they still want it (custom-drawing.md).

## Standards

- **Bar for the actual, a short dark line across it for the target.** Never two bars of the same kind side by side.
- **Starts at zero**, because the bar is a length.
- **The same unit and scale for every row.** When sizes differ a lot, show percent of target for all of them.
- The target line must stay visible inside the bar, also in high contrast. Give it an outline in the background color.
- Color the bar by met or missed only when that is the question, and name it in the text too.
- Bands for poor, fair and good are optional: shades of one gray, three at most. Leave them out for readers who do not know this chart.
- Say in the title or a caption what the line is. Not everyone has seen one.

## Spec

```json
{
  "specVersion": 1, "name": "Actual against target", "canvas": { "width": 560, "height": 360 },
  "fields": [
    { "id": "product", "displayName": "Category", "kind": "category", "type": "text", "sample": [{ "displayName": "Product" }] },
    { "id": "actual", "displayName": "Actual", "kind": "measure", "type": "number", "sample": [{ "displayName": "Sales" }] },
    { "id": "target", "displayName": "Target", "kind": "measure", "type": "number", "sample": [{ "displayName": "Sales target" }] }
  ],
  "regions": [
    { "id": "title", "type": "text", "box": { "x": 0, "y": 0, "w": 1, "h": 0.12 }, "text": "{{field:actual}} against {{field:target}}", "style": { "role": "title" } },
    { "id": "key", "type": "text", "box": { "x": 0, "y": 0.12, "w": 1, "h": 0.08 }, "text": "The line on each bar is the {{field:target}}", "style": { "role": "caption" } },
    {
      "id": "main", "type": "chart", "box": { "x": 0, "y": 0.22, "w": 1, "h": 0.78 }, "interactions": { "select": "point" },
      "vegaLite": {
        "transform": [{ "aggregate": [{ "op": "sum", "field": "actual", "as": "actual" }, { "op": "sum", "field": "target", "as": "target" }], "groupby": ["product"] }],
        "encoding": { "y": { "field": "product", "type": "nominal", "title": null, "sort": { "field": "actual", "op": "max", "order": "descending" }, "axis": { "ticks": false, "domain": false } } },
        "layer": [
          { "mark": { "type": "bar", "height": { "band": 0.5 } }, "encoding": { "x": { "field": "actual", "type": "quantitative", "title": null, "axis": { "tickCount": 5 } } } },
          { "mark": { "type": "tick", "thickness": 4, "size": 28, "opacity": 1, "color": { "expr": "vfForeground" }, "stroke": { "expr": "vfBackground" }, "strokeWidth": 1 }, "encoding": { "x": { "field": "target", "type": "quantitative" } } }
        ]
      }
    }
  ],
  "settings": [
    { "id": "showTitle", "type": "toggle", "label": "Title", "default": true, "appliesTo": "title" },
    { "id": "accent", "type": "color", "label": "Bar color", "default": { "theme": "accent1" } },
    { "id": "labelSize", "type": "fontSize", "label": "Label size", "default": 11 }
  ]
}
```
