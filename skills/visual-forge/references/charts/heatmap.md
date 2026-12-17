---
description: A grid of two categories with colour for the value. Finds patterns across many combinations at once.
names: heatmap, heat map, highlight table, matrix chart, calendar heatmap, cohort
---
# Heatmap

**Answers:** where in this grid is it high or low?
**Needs:** two categories and one measure.

## Use it

- Two categories with enough values to make bars hopeless: weekday by hour, product by region, cohort by month.

## Use something else

- Exact comparisons: bars. Colour only tells roughly how much.
- A Power BI matrix with conditional formatting does this too. Say so if nothing else is needed.

## Standards

- **One colour, light to dark**, for amounts. Two colours with a neutral middle only when there is a real middle, such as zero or the plan. Never a rainbow.
- **Order both axes with meaning:** time in order, names by total. A grid from A to Z hides the pattern.
- **Write the number in the cell** when there is room. Switch the text between light and dark so it stays readable.
- A thin gap between cells, no borders or grid.
- Blank is not zero. Leave an empty cell empty.

## Spec

```json
{
  "specVersion": 1, "name": "Product by region", "canvas": { "width": 560, "height": 360 },
  "fields": [
    { "id": "region", "displayName": "Region", "kind": "category", "type": "text" },
    { "id": "product", "displayName": "Product", "kind": "category", "type": "text" },
    { "id": "sales", "displayName": "Sales", "kind": "measure", "type": "number" }
  ],
  "regions": [
    { "id": "title", "type": "text", "box": { "x": 0, "y": 0, "w": 1, "h": 0.13 }, "text": "{{field:sales}} by {{field:product}} and {{field:region}}", "style": { "role": "title" } },
    {
      "id": "main", "type": "chart", "box": { "x": 0, "y": 0.15, "w": 1, "h": 0.85 }, "interactions": { "select": "point" },
      "vegaLite": {
        "transform": [
          { "aggregate": [{ "op": "sum", "field": "sales", "as": "sales" }], "groupby": ["product", "region"] }
        ],
        "encoding": {
          "x": { "field": "region", "type": "nominal", "title": null, "sort": { "field": "sales", "op": "sum", "order": "descending" }, "axis": { "orient": "top", "labelAngle": 0, "ticks": false, "domain": false } },
          "y": { "field": "product", "type": "nominal", "title": null, "sort": { "field": "sales", "op": "sum", "order": "descending" }, "axis": { "ticks": false, "domain": false } }
        },
        "layer": [
          { "mark": { "type": "rect", "stroke": { "expr": "vfBackground" }, "strokeWidth": 2 }, "encoding": { "color": { "field": "sales", "type": "quantitative", "legend": null, "scale": { "domainMin": 0, "interpolate": "lab" } } } },
          { "mark": { "type": "text" }, "encoding": { "text": { "field": "sales", "type": "quantitative", "format": ",.0f" }, "color": { "condition": { "test": "contrast(vfBackground, scale('color', datum.sales)) > contrast(vfForeground, scale('color', datum.sales))", "value": { "expr": "vfBackground" } }, "value": { "expr": "vfForeground" } } } }
        ]
      }
    }
  ],
  "settings": [
    { "id": "showTitle", "type": "toggle", "label": "Title", "default": true, "appliesTo": "title" },
    { "id": "accent", "type": "color", "label": "Colour", "default": { "theme": "accent1" } },
    { "id": "labelSize", "type": "fontSize", "label": "Label size", "default": 11 }
  ]
}
```
