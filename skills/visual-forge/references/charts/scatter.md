---
description: Two measures against each other, one dot per item. Shows whether they move together, and who stands out.
names: scatter, scatterplot, scatter plot, bubble, correlation, quadrant, relationship between
---
# Scatter chart

**Answers:** do these two measures go together, and which items do not fit?
**Needs:** one category for the dots and two measures. A third measure can set the size.

## Standards

- One dot is one thing. Put that thing in a field, so a click and a tooltip can name it.
- The measure that may explain goes on `x`, the result on `y`.
- **Axes need not start at zero.** Both need a title with the unit, because nothing else says what they are.
- **At most three or four colors**, for groups. A color per dot means nothing.
- Size shows area and is read roughly. Use it for a third measure that is only context, and give it a legend.
- Many dots that overlap: make them smaller or lighter.
- Lines at the average or target split it into quadrants. Name the corners, such as "high sales, low margin".
- Two measures that rise together do not prove a cause. Do not write it in the title.

## Use something else

- Fewer than about eight items: bars for each measure, side by side.
- One of the two is time: line.md.

## Spec

```json
{
  "specVersion": 1, "name": "Sales and margin", "canvas": { "width": 600, "height": 380 },
  "fields": [
    { "id": "product", "displayName": "Details", "kind": "category", "type": "text", "sample": [{ "displayName": "Product" }] },
    { "id": "region", "displayName": "Legend", "kind": "category", "type": "text", "sample": [{ "displayName": "Region" }] },
    { "id": "sales", "displayName": "X axis", "kind": "measure", "type": "number", "sample": [{ "displayName": "Sales" }] },
    { "id": "margin", "displayName": "Y axis", "kind": "measure", "type": "number", "format": "0%", "sample": [{ "displayName": "Margin %" }] }
  ],
  "regions": [
    { "id": "title", "type": "text", "box": { "x": 0, "y": 0, "w": 1, "h": 0.12 }, "text": "{{field:sales}} and {{field:margin}}", "style": { "role": "title" } },
    {
      "id": "main", "type": "chart", "box": { "x": 0, "y": 0.14, "w": 1, "h": 0.86 }, "interactions": { "select": "point" },
      "vegaLite": {
        "layer": [
          { "transform": [{ "aggregate": [{ "op": "mean", "field": "sales", "as": "sales" }], "groupby": [] }], "mark": { "type": "rule", "strokeDash": [6, 4], "color": { "expr": "vfMuted" } }, "encoding": { "x": { "field": "sales", "type": "quantitative" } } },
          { "transform": [{ "aggregate": [{ "op": "mean", "field": "margin", "as": "margin" }], "groupby": [] }], "mark": { "type": "rule", "strokeDash": [6, 4], "color": { "expr": "vfMuted" } }, "encoding": { "y": { "field": "margin", "type": "quantitative" } } },
          {
            "mark": { "type": "point", "filled": true, "size": 110 },
            "encoding": {
              "x": { "field": "sales", "type": "quantitative", "title": "Sales", "scale": { "zero": false, "padding": 12 }, "axis": { "grid": false, "tickCount": 5 } },
              "y": { "field": "margin", "type": "quantitative", "title": "Margin %", "scale": { "zero": false, "padding": 12 }, "axis": { "grid": false, "format": ".0%", "tickCount": 5 } },
              "color": { "field": "region", "type": "nominal", "legend": { "title": null, "orient": "top" } },
              "detail": { "field": "product" }
            }
          }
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
