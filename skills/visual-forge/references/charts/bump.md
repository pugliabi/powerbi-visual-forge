---
description: Rank over time, one line per name. Shows who overtook whom when the order matters more than the amounts.
names: bump chart, rank over time, ranking over time, league table
---
# Bump chart

**Answers:** how did the order change from period to period?
**Needs:** a date, a text category and one measure. The chart works out the rank.

## Use something else

- The size of the gaps matters: line.md. A rank hides whether first place won by a little or a lot. Say that when you use this.
- Only two moments: slope.md.

## Standards

- **First place at the top.**
- Three to about ten names, and up to about a dozen periods. With more names, color one or two and make the rest gray.
- **Name the lines at the end**, no legend.
- A dot per period with a line between, so the ranks can be counted.
- Say how ties are handled when there are any. Here the order in the data decides.

## Spec

```json
{
  "specVersion": 1, "name": "Rank per month", "canvas": { "width": 680, "height": 360 },
  "fields": [
    { "id": "month", "displayName": "Date", "kind": "category", "type": "date", "sample": [{ "displayName": "Month" }] },
    { "id": "product", "displayName": "Legend", "kind": "category", "type": "text", "sample": [{ "displayName": "Product" }] },
    { "id": "sales", "displayName": "Values", "kind": "measure", "type": "number", "sample": [{ "displayName": "Sales" }] }
  ],
  "regions": [
    { "id": "title", "type": "text", "box": { "x": 0, "y": 0, "w": 1, "h": 0.13 }, "text": "Rank by {{field:sales}}", "style": { "role": "title" } },
    {
      "id": "main", "type": "chart", "box": { "x": 0, "y": 0.15, "w": 1, "h": 0.85 }, "interactions": { "select": "point" },
      "vegaLite": {
        "transform": [
          { "joinaggregate": [{ "op": "max", "field": "month", "as": "lastMonth" }] },
          { "filter": "datum.month >= datetime(year(datum.lastMonth), month(datum.lastMonth) - 11, 1)" },
          { "aggregate": [{ "op": "sum", "field": "sales", "as": "sales" }], "groupby": ["month", "product", "lastMonth"] },
          { "window": [{ "op": "row_number", "as": "place" }], "groupby": ["month"], "sort": [{ "field": "sales", "order": "descending" }] }
        ],
        "encoding": {
          "x": { "field": "month", "type": "temporal", "title": null, "axis": { "grid": false, "format": "%b", "tickCount": 8 } },
          "y": { "field": "place", "type": "ordinal", "title": null, "axis": { "grid": false, "ticks": false, "domain": false, "labelPadding": 14 } },
          "color": { "field": "product", "type": "nominal", "legend": null }
        },
        "layer": [
          { "mark": { "type": "line", "strokeWidth": 3 }, "encoding": { "opacity": { "value": 1 } } },
          { "mark": { "type": "point", "filled": true, "size": 140 } },
          { "transform": [{ "filter": "datum.month >= datum.lastMonth" }], "mark": { "type": "text", "align": "left", "dx": 12 }, "encoding": { "text": { "field": "product" }, "color": { "value": { "expr": "vfForeground" } } } }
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
