---
description: Sorted bars with the running share of the total, to find the few causes behind most of the result.
names: pareto, 80/20, 80 20, abc analysis, cumulative
---
# Pareto chart

**Answers:** how few of these make up most of the total?
**Needs:** one text category and one measure that adds up, without negative values.

## Standards

- **Bars sorted from large to small.** The chart has no meaning in another order.
- The line is the **running share**, from 0 to 100%.
- This is the one common chart with two axes that holds up, because the line is made from the bars. Give the right axis in percent and keep the line gray.
- A dashed line at 80% is a help, not a law. Name it.
- Put a long tail of small ones together, or the labels will not fit.

## Use something else

- Only the ranking matters: lollipop.md. Simpler, and it lies down, so long names fit.

## Spec

```json
{
  "specVersion": 1, "name": "The few that matter", "canvas": { "width": 600, "height": 360 },
  "fields": [
    { "id": "product", "displayName": "Category", "kind": "category", "type": "text", "sample": [{ "displayName": "Product" }] },
    { "id": "sales", "displayName": "Values", "kind": "measure", "type": "number", "sample": [{ "displayName": "Sales" }] }
  ],
  "regions": [
    { "id": "title", "type": "text", "box": { "x": 0, "y": 0, "w": 1, "h": 0.12 }, "text": "{{field:sales}} by {{field:product}}", "style": { "role": "title" } },
    { "id": "key", "type": "text", "box": { "x": 0, "y": 0.12, "w": 1, "h": 0.08 }, "text": "The line is the running share of the total. Dashed: 80%", "style": { "role": "caption" } },
    {
      "id": "main", "type": "chart", "box": { "x": 0, "y": 0.22, "w": 1, "h": 0.78 }, "interactions": { "select": "point" },
      "vegaLite": {
        "transform": [
          { "aggregate": [{ "op": "sum", "field": "sales", "as": "sales" }], "groupby": ["product"] },
          { "window": [{ "op": "sum", "field": "sales", "as": "running" }], "sort": [{ "field": "sales", "order": "descending" }] },
          { "joinaggregate": [{ "op": "sum", "field": "sales", "as": "total" }] },
          { "calculate": "datum.running / datum.total", "as": "share" }
        ],
        "encoding": { "x": { "field": "product", "type": "nominal", "title": null, "sort": { "field": "sales", "op": "max", "order": "descending" }, "axis": { "labelAngle": 0, "ticks": false } } },
        "layer": [
          { "mark": { "type": "bar", "cornerRadiusEnd": 2 }, "encoding": { "y": { "field": "sales", "type": "quantitative", "title": null, "axis": { "tickCount": 5, "grid": false } } } },
          {
            "layer": [
              { "mark": { "type": "rule", "strokeDash": [6, 4], "color": { "expr": "vfMuted" } }, "encoding": { "x": null, "y": { "datum": 0.8 } } },
              { "mark": { "type": "line", "strokeWidth": 6, "color": { "expr": "vfBackground" } }, "encoding": { "opacity": { "value": 1 }, "y": { "field": "share", "type": "quantitative" } } },
              { "mark": { "type": "line", "strokeWidth": 2, "color": { "expr": "vfForeground" } }, "encoding": { "opacity": { "value": 1 }, "y": { "field": "share", "type": "quantitative", "title": null, "scale": { "domain": [0, 1] }, "axis": { "orient": "right", "format": ".0%", "tickCount": 5, "grid": false } } } },
              { "mark": { "type": "point", "filled": true, "size": 70, "color": { "expr": "vfForeground" }, "stroke": { "expr": "vfBackground" }, "strokeWidth": 2 }, "encoding": { "y": { "field": "share", "type": "quantitative" } } }
            ]
          }
        ],
        "resolve": { "scale": { "y": "independent" } }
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
