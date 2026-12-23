---
description: Change over time, with each line named at its end so nobody has to match colors to a legend.
names: line chart, trend, time series, multi-line, multiline, spaghetti, over time
---
# Line chart

**Answers:** how does it move over time, and do the groups move together?
**Needs:** a date, one measure, and optionally a text category for the lines.

## Use something else

- Fewer than about six moments: `column`.
- More than four lines, or lines that keep crossing: small-multiples.md, or gray for all but one.
- Names instead of dates on the axis: never a line. It suggests a path between them that is not there. Use bars or a lollipop.
- Two measures in different units: two charts under each other with the same dates. Two axes on one chart invent a link that is not in the data.

## Standards

- **Name each line at its end.** Keep a legend only when the ends collide.
- The axis **may start above zero** for a line. It may not for an area, because the fill is an amount.
- Straight segments. Smoothing draws values that never happened.
- Real dates on the axis, so gaps stay gaps. Never month names as text, which sort A to Z.
- Lines two pixels wide, a light horizontal grid, no dots on every value.
- A plan or forecast is dashed or lighter than the actual.
- Label the last value, the highest or the lowest. Not all of them.

Dragging a range needs the plain `chart` form (`"mark": "line"` with a `brush`), which has a legend. Use that when the reader should filter the page. Use the spec below when reading matters more.

## Spec

```json
{
  "specVersion": 1, "name": "Trend with named lines", "canvas": { "width": 640, "height": 360 },
  "fields": [
    { "id": "date", "displayName": "Date", "kind": "category", "type": "date", "sample": [{ "displayName": "Order date" }] },
    { "id": "region", "displayName": "Legend", "kind": "category", "type": "text", "sample": [{ "displayName": "Region" }] },
    { "id": "sales", "displayName": "Values", "kind": "measure", "type": "number", "sample": [{ "displayName": "Sales" }] }
  ],
  "regions": [
    { "id": "title", "type": "text", "box": { "x": 0, "y": 0, "w": 1, "h": 0.13 }, "text": "{{field:sales}} by {{field:region}}", "style": { "role": "title" } },
    {
      "id": "main", "type": "chart", "box": { "x": 0, "y": 0.15, "w": 1, "h": 0.85 }, "interactions": { "select": "point" },
      "vegaLite": {
        "encoding": {
          "x": { "field": "date", "type": "temporal", "title": null, "axis": { "grid": false, "tickCount": 6, "format": "%b %-d" } },
          "y": { "field": "sales", "type": "quantitative", "title": null, "scale": { "zero": false }, "axis": { "tickCount": 5 } },
          "color": { "field": "region", "type": "nominal", "legend": null }
        },
        "layer": [
          { "mark": { "type": "line", "strokeWidth": 2 }, "encoding": { "opacity": { "value": 1 } } },
          { "mark": { "type": "point", "filled": true, "size": 90 }, "encoding": { "opacity": { "condition": { "test": "datum.__picked", "value": 1 }, "value": 0 } } },
          {
            "transform": [{ "joinaggregate": [{ "op": "max", "field": "date", "as": "lastDate" }] }, { "filter": "datum.date >= datum.lastDate" }],
            "mark": { "type": "text", "align": "left", "dx": 6 },
            "encoding": { "text": { "field": "region" }, "opacity": { "value": 1 }, "color": { "value": { "expr": "vfForeground" } } }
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
