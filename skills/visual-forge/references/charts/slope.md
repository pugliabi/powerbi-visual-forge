---
description: Two points in time joined by a line per name, to show who rose, who fell and who changed places.
names: slope chart, slopegraph, slope graph
---
# Slope chart

**Answers:** who went up, who went down, and who overtook whom between two moments?
**Needs:** one text category and two measures in the same unit, in order of time.

## Use it

- Three to about ten names and exactly two moments.
- When the direction matters more than the size of each change.

## Use something else

- The exact size of the gap: dumbbell.md. More than two or three moments: line.md, or bump.md for ranks.
- Many names that barely change: the lines pile up. Show only the ones that moved, or use variance.md.

## Standards

- **Time runs left to right.** The two moments are named above their side.
- **Label both ends** with the name and the value, and drop the axis and legend.
- **Gray first.** Color only the direction, or the one line the story is about. A color per name is noise here.
- One scale for both sides. It does not need to start at zero.
- Leave room on both sides for the names. Long names need a wider visual.
- When end labels collide, show fewer names. Moving labels away from their line makes them wrong.

## Spec

```json
{
  "specVersion": 1, "name": "Change between two years", "canvas": { "width": 480, "height": 400 },
  "fields": [
    { "id": "region", "displayName": "Category", "kind": "category", "type": "text", "sample": [{ "displayName": "Region" }] },
    { "id": "current", "displayName": "Value", "kind": "measure", "type": "number", "sample": [{ "displayName": "This year" }] },
    { "id": "previous", "displayName": "Compare to", "kind": "measure", "type": "number", "sample": [{ "displayName": "Previous year" }] }
  ],
  "regions": [
    { "id": "title", "type": "text", "box": { "x": 0, "y": 0, "w": 1, "h": 0.12 }, "text": "{{field:previous}} to {{field:current}}", "style": { "role": "title" } },
    { "id": "left", "type": "text", "box": { "x": 0.1, "y": 0.13, "w": 0.35, "h": 0.07 }, "text": "{{field:previous}}", "style": { "role": "caption" } },
    { "id": "right", "type": "text", "box": { "x": 0.55, "y": 0.13, "w": 0.35, "h": 0.07 }, "text": "{{field:current}}", "style": { "role": "caption", "align": "right" } },
    {
      "id": "main", "type": "chart", "box": { "x": 0, "y": 0.21, "w": 1, "h": 0.79 }, "interactions": { "select": "point" },
      "vegaLite": {
        "transform": [
          { "aggregate": [{ "op": "sum", "field": "current", "as": "current" }, { "op": "sum", "field": "previous", "as": "previous" }], "groupby": ["region"] },
          { "calculate": "datum.current >= datum.previous", "as": "rose" },
          { "fold": ["previous", "current"], "as": ["moment", "amount"] }
        ],
        "encoding": {
          "x": { "field": "moment", "type": "nominal", "sort": ["previous", "current"], "axis": null, "scale": { "type": "point", "padding": 0.45 } },
          "y": { "field": "amount", "type": "quantitative", "axis": null, "scale": { "zero": false, "padding": 12 } },
          "detail": { "field": "region" },
          "color": { "condition": { "test": "datum.rose", "value": { "expr": "vfAccent" } }, "value": { "expr": "vfMuted" } }
        },
        "layer": [
          { "mark": { "type": "line", "strokeWidth": 2.5 } },
          { "mark": { "type": "point", "filled": true, "size": 90 } },
          { "transform": [{ "filter": "datum.moment == 'previous'" }, { "calculate": "datum.region + '  ' + format(datum.amount, ',.0f')", "as": "words" }], "mark": { "type": "text", "align": "right", "dx": -10 }, "encoding": { "text": { "field": "words" }, "color": { "value": { "expr": "vfForeground" } } } },
          { "transform": [{ "filter": "datum.moment == 'current'" }, { "calculate": "format(datum.amount, ',.0f') + '  ' + datum.region", "as": "words" }], "mark": { "type": "text", "align": "left", "dx": 10 }, "encoding": { "text": { "field": "words" }, "color": { "value": { "expr": "vfForeground" } } } }
        ]
      }
    }
  ],
  "settings": [
    { "id": "showTitle", "type": "toggle", "label": "Title", "default": true, "appliesTo": "title" },
    { "id": "accent", "type": "color", "label": "Color of those that rose", "default": { "theme": "accent1" } },
    { "id": "labelSize", "type": "fontSize", "label": "Label size", "default": 11 }
  ]
}
```
