---
description: Two values per name joined by a line, so the gap is what you see. Before and after, this year and last year, two groups.
names: dumbbell, barbell, dna chart, gap chart, connected dot plot, cleveland dot plot, before and after, range plot
---
# Dumbbell chart

**Answers:** how big is the gap between two values, and for whom is it biggest?
**Needs:** one text category and two measures in the same unit.

## Use it

- Five to about 20 names with two values each: last year and this year, men and women, list price and paid.
- When the gap matters more than either value.

## Use something else

- More than two values per name: small-multiples.md.
- The path over many dates: line.md. Two dates and the direction of change: slope.md.
- One of the two is a target: bullet.md. Gaps so small that the dots touch: variance.md.

## Standards

- **Say which dot is which**, right under the title. Mixing up the ends is the usual mistake here. Make the earlier or reference value hollow or gray, and the current one solid.
- **Both values on one axis**, in one unit. It may start above zero, because position carries the value and not length.
- **Sort** by the gap when the gap is the story, or by the current value for a ranking.
- The joining line is thin and gray. It is not data on its own.
- Keep the axis, with few ticks. Two labels per row is clutter past eight rows.

## Spec

```json
{
  "specVersion": 1, "name": "This year and last year", "canvas": { "width": 600, "height": 360 },
  "fields": [
    { "id": "product", "displayName": "Category", "kind": "category", "type": "text", "sample": [{ "displayName": "Product" }] },
    { "id": "actual", "displayName": "Value", "kind": "measure", "type": "number", "sample": [{ "displayName": "This year" }] },
    { "id": "previous", "displayName": "Compare to", "kind": "measure", "type": "number", "sample": [{ "displayName": "Previous year" }] }
  ],
  "regions": [
    { "id": "title", "type": "text", "box": { "x": 0, "y": 0, "w": 1, "h": 0.12 }, "text": "{{field:actual}} and {{field:previous}}", "style": { "role": "title" } },
    { "id": "key", "type": "text", "box": { "x": 0, "y": 0.12, "w": 1, "h": 0.08 }, "text": "● {{field:actual}}    ○ {{field:previous}}", "style": { "role": "caption" } },
    {
      "id": "main", "type": "chart", "box": { "x": 0, "y": 0.22, "w": 1, "h": 0.78 }, "interactions": { "select": "point" },
      "vegaLite": {
        "transform": [
          { "aggregate": [{ "op": "sum", "field": "actual", "as": "actual" }, { "op": "sum", "field": "previous", "as": "previous" }], "groupby": ["product"] },
          { "calculate": "datum.actual - datum.previous", "as": "gap" }
        ],
        "encoding": { "y": { "field": "product", "type": "nominal", "title": null, "sort": { "field": "gap", "op": "max", "order": "descending" }, "axis": { "ticks": false, "domain": false } } },
        "layer": [
          { "mark": { "type": "rule", "strokeWidth": 3, "color": { "expr": "vfMuted" } }, "encoding": { "x": { "field": "previous", "type": "quantitative" }, "x2": { "field": "actual" } } },
          { "mark": { "type": "point", "filled": true, "size": 130, "fill": { "expr": "vfBackground" }, "stroke": { "expr": "vfForeground" }, "strokeWidth": 1.5 }, "encoding": { "x": { "field": "previous", "type": "quantitative", "title": null, "scale": { "zero": false, "padding": 16 }, "axis": { "tickCount": 5 } } } },
          { "mark": { "type": "point", "filled": true, "size": 150 }, "encoding": { "x": { "field": "actual", "type": "quantitative" } } }
        ]
      }
    }
  ],
  "settings": [
    { "id": "showTitle", "type": "toggle", "label": "Title", "default": true, "appliesTo": "title" },
    { "id": "accent", "type": "color", "label": "Color", "default": { "theme": "accent1" } },
    { "id": "labelSize", "type": "fontSize", "label": "Label size", "default": 11 }
  ]
}
```
