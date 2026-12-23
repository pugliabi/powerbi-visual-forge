---
description: The same small chart repeated per group on one scale. The cure for a chart with too many lines or colors.
names: small multiples, trellis, facet, panel chart, sparkline grid, one chart per
---
# Small multiples

**Answers:** do the groups follow the same pattern, and which one is different?
**Needs:** one category for the panels, plus what one small chart needs.

## Use it

- More than four lines, or more colors than a legend can carry.
- Four to about 12 panels. Fewer fit in one chart. More need a bigger visual.

## Standards

- **One scale for all panels**, always. Different scales make a small group look as big as a large one. If the shape is all that matters, index each to 100 and say so.
- Same size, same axes, same color. Only the data differs. The panel's name is its header, so no legend.
- Put the panels in an order that means something: by size, or the order people know.
- Keep axis labels to a few. The panels are small.
- One mark per panel. Detail belongs in a tooltip or another visual.

Leave `width` and `height` out of the inner `spec`. The panels then share the region. `columns` sets how many sit side by side.

## Spec

```json
{
  "specVersion": 1, "name": "Trend per region", "canvas": { "width": 640, "height": 380 },
  "fields": [
    { "id": "date", "displayName": "Date", "kind": "category", "type": "date", "sample": [{ "displayName": "Order date" }] },
    { "id": "region", "displayName": "Small multiples", "kind": "category", "type": "text", "sample": [{ "displayName": "Region" }] },
    { "id": "sales", "displayName": "Values", "kind": "measure", "type": "number", "sample": [{ "displayName": "Sales" }] }
  ],
  "regions": [
    { "id": "title", "type": "text", "box": { "x": 0, "y": 0, "w": 1, "h": 0.12 }, "text": "{{field:sales}} per {{field:region}}", "style": { "role": "title" } },
    {
      "id": "main", "type": "chart", "box": { "x": 0, "y": 0.14, "w": 1, "h": 0.86 }, "interactions": { "select": "point" },
      "vegaLite": {
        "facet": { "field": "region", "type": "nominal", "title": null, "header": { "labelAnchor": "start", "labelFontWeight": "bold" } },
        "columns": 2,
        "spec": {
          "encoding": {
            "x": { "field": "date", "type": "temporal", "title": null, "axis": { "tickCount": 4, "grid": false, "format": "%b %-d" } },
            "y": { "field": "sales", "type": "quantitative", "title": null, "axis": { "tickCount": 3 } }
          },
          "layer": [
            { "mark": { "type": "area", "opacity": 0.15 } },
            { "mark": { "type": "line", "strokeWidth": 2 } },
            { "mark": { "type": "point", "filled": true, "size": 60, "opacity": 0 } }
          ]
        }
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
