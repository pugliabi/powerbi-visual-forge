---
description: How values are spread within each group, beyond the average. Strips, histograms and box plots.
names: distribution, histogram, box plot, boxplot, strip plot, violin, spread, outliers, beeswarm, jitter
---
# Distribution

**Answers:** what is normal here, how wide is the spread, and what is unusual?
**Needs:** one measure and a category that gives many rows, such as a date, order or customer. A second category splits it into groups.

Power BI only sends the rows that the fields in the wells make. Without a field with many values there is one number per group and no spread to show. Say so and ask for that field.

## Choose

| Situation | Use |
|---|---|
| Up to a few hundred values, and people want to see each one | Strip plot, below |
| One group, many values | Histogram: a `vegaLite` bar with `"bin": { "maxbins": 20 }` on `x` and `"aggregate": "count"` on `y` |
| Many groups, readers who know statistics | `"mark": "boxplot"` in `vegaLite` |

## Standards

- **Show the middle** with the median, and name it. A few extreme values drag the average.
- Histogram bars touch and have equal widths that people can name, such as 0 to 10. Try several widths: the shape changes with them.
- Never only a bar for the average. It hides everything this chart is for.
- All groups on one scale.
- See-through marks, so that a crowd looks darker.

## Spec

```json
{
  "specVersion": 1, "name": "Daily sales per region", "canvas": { "width": 600, "height": 340 },
  "fields": [
    { "id": "region", "displayName": "Category", "kind": "category", "type": "text", "sample": [{ "displayName": "Region" }] },
    { "id": "date", "displayName": "Details", "kind": "category", "type": "date", "sample": [{ "displayName": "Date" }] },
    { "id": "sales", "displayName": "Values", "kind": "measure", "type": "number", "sample": [{ "displayName": "Sales" }] }
  ],
  "regions": [
    { "id": "title", "type": "text", "box": { "x": 0, "y": 0, "w": 1, "h": 0.12 }, "text": "{{field:sales}} per {{field:date}}, by {{field:region}}", "style": { "role": "title" } },
    { "id": "key", "type": "text", "box": { "x": 0, "y": 0.12, "w": 1, "h": 0.08 }, "text": "Each line is one {{field:date}}. The dot is the median.", "style": { "role": "caption" } },
    {
      "id": "main", "type": "chart", "box": { "x": 0, "y": 0.22, "w": 1, "h": 0.78 }, "interactions": { "select": "point" },
      "vegaLite": {
        "encoding": { "y": { "field": "region", "type": "nominal", "title": null, "axis": { "ticks": false, "domain": false } } },
        "layer": [
          { "transform": [{ "filter": "isValid(datum.date)" }], "mark": { "type": "tick", "thickness": 2, "fillOpacity": 0.45, "size": 26 }, "encoding": { "x": { "field": "sales", "type": "quantitative", "title": null, "scale": { "zero": false, "padding": 8 }, "axis": { "tickCount": 5 } } } },
          { "transform": [{ "aggregate": [{ "op": "median", "field": "sales", "as": "middle" }], "groupby": ["region"] }], "mark": { "type": "point", "filled": true, "size": 130, "color": { "expr": "vfForeground" }, "stroke": { "expr": "vfBackground" }, "strokeWidth": 1.5 }, "encoding": { "x": { "field": "middle", "type": "quantitative" } } }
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
