---
description: Actual against plan, budget or last year, with the difference as bars and the percentage as pins, the way finance reports show it.
names: variance, actual vs plan, actual vs budget, budget vs actual, plan vs actual, diverging bar, deviation, ibcs, over under, year over year, yoy
---
# Variance chart

**Answers:** where are we above or below plan, by how much, and is that a lot?
**Needs:** one text category, the actual measure and the reference measure (plan, budget, last year).

## Standards

These follow the IBCS notation that finance teams know.

- **Amounts are bars, percentages are pins.** Two shapes stop people from comparing a percentage with an amount.
- **Color means good or bad for the business**, not up or down. For costs, above plan is bad: swap the two colors. Use blue or gray when neither is better.
- Never color alone: the direction from zero and the sign say it too. Always write the **+**.
- **Labels sit outside**, on the side the bar points to.
- **Same order in every panel**, so one row reads straight across. Sort by the actual, or by the variance when that is the question.
- **No percentage when the reference is zero or negative.** The result means nothing. Leave it blank.
- A percentage of a percentage confuses people. For rates, show the difference in points.
- One extreme percentage on a tiny base flattens all others. Cap the axis and mark it, or leave that row's pin out.

## Use something else

- How did we get from plan to actual: waterfall.md.
- Is each one over the line, yes or no: bullet.md.
- Plan against actual over time: two lines, the plan dashed or gray.

## Spec

```json
{
  "specVersion": 1, "name": "Actual against plan", "canvas": { "width": 680, "height": 360 },
  "fields": [
    { "id": "product", "displayName": "Category", "kind": "category", "type": "text", "sample": [{ "displayName": "Product" }] },
    { "id": "actual", "displayName": "Actual", "kind": "measure", "type": "number", "sample": [{ "displayName": "Sales" }] },
    { "id": "plan", "displayName": "Plan", "kind": "measure", "type": "number", "sample": [{ "displayName": "Sales plan" }] }
  ],
  "regions": [
    { "id": "title", "type": "text", "box": { "x": 0, "y": 0, "w": 1, "h": 0.13 }, "text": "{{field:actual}} against {{field:plan}}", "style": { "role": "title" } },
    { "id": "headAmount", "type": "text", "box": { "x": 0.1, "y": 0.14, "w": 0.36, "h": 0.08 }, "text": "{{field:actual}}", "style": { "role": "caption" } },
    { "id": "headDiff", "type": "text", "box": { "x": 0.5, "y": 0.14, "w": 0.24, "h": 0.08 }, "text": "Difference", "style": { "role": "caption", "align": "center" } },
    { "id": "headPct", "type": "text", "box": { "x": 0.76, "y": 0.14, "w": 0.24, "h": 0.08 }, "text": "Difference %", "style": { "role": "caption", "align": "center" } },
    {
      "id": "amount", "type": "chart", "box": { "x": 0, "y": 0.23, "w": 0.48, "h": 0.77 },
      "chart": {
        "mark": "bar", "color": { "theme": "muted" },
        "encoding": { "x": { "field": "actual" }, "y": { "field": "product", "sort": "-value" }, "label": { "field": "actual" } },
        "interactions": { "select": "point" }
      }
    },
    {
      "id": "diff", "type": "chart", "box": { "x": 0.5, "y": 0.23, "w": 0.24, "h": 0.77 }, "interactions": { "select": "point" },
      "vegaLite": {
        "transform": [
          { "aggregate": [{ "op": "sum", "field": "actual", "as": "actual" }, { "op": "sum", "field": "plan", "as": "plan" }], "groupby": ["product"] },
          { "calculate": "datum.actual - datum.plan", "as": "diff" }
        ],
        "encoding": {
          "y": { "field": "product", "type": "nominal", "axis": null, "sort": { "field": "actual", "op": "max", "order": "descending" } },
          "x": { "field": "diff", "type": "quantitative", "axis": null, "scale": { "padding": { "expr": "width / 4" } } }
        },
        "layer": [
          { "mark": { "type": "bar" }, "encoding": { "color": { "condition": { "test": "datum.diff < 0", "value": { "expr": "vfBad" } }, "value": { "expr": "vfGood" } } } },
          { "transform": [{ "filter": "datum.diff >= 0" }], "mark": { "type": "text", "align": "left", "dx": 4 }, "encoding": { "text": { "field": "diff", "type": "quantitative", "format": "+,.0f" } } },
          { "transform": [{ "filter": "datum.diff < 0" }], "mark": { "type": "text", "align": "right", "dx": -4 }, "encoding": { "text": { "field": "diff", "type": "quantitative", "format": "+,.0f" } } },
          { "mark": { "type": "rule", "color": { "expr": "vfForeground" } }, "encoding": { "x": { "datum": 0 }, "y": null } }
        ]
      }
    },
    {
      "id": "pct", "type": "chart", "box": { "x": 0.76, "y": 0.23, "w": 0.24, "h": 0.77 }, "interactions": { "select": "point" },
      "vegaLite": {
        "transform": [
          { "aggregate": [{ "op": "sum", "field": "actual", "as": "actual" }, { "op": "sum", "field": "plan", "as": "plan" }], "groupby": ["product"] },
          { "calculate": "datum.plan > 0 ? (datum.actual - datum.plan) / datum.plan : null", "as": "pct" }
        ],
        "encoding": {
          "y": { "field": "product", "type": "nominal", "axis": null, "sort": { "field": "actual", "op": "max", "order": "descending" } },
          "x": { "field": "pct", "type": "quantitative", "axis": null, "scale": { "padding": { "expr": "width / 3.5" }, "zero": true } },
          "color": { "condition": { "test": "datum.pct < 0", "value": { "expr": "vfBad" } }, "value": { "expr": "vfGood" } }
        },
        "layer": [
          { "mark": { "type": "rule", "strokeWidth": 2 }, "encoding": { "x2": { "datum": 0 } } },
          { "mark": { "type": "point", "filled": true, "size": 70 } },
          { "transform": [{ "filter": "datum.pct >= 0" }], "mark": { "type": "text", "align": "left", "dx": 8 }, "encoding": { "text": { "field": "pct", "type": "quantitative", "format": "+.0%" }, "color": { "value": { "expr": "vfForeground" } } } },
          { "transform": [{ "filter": "datum.pct < 0" }], "mark": { "type": "text", "align": "right", "dx": -8 }, "encoding": { "text": { "field": "pct", "type": "quantitative", "format": "+.0%" }, "color": { "value": { "expr": "vfForeground" } } } },
          { "mark": { "type": "rule" }, "encoding": { "x": { "datum": 0 }, "y": null, "color": { "value": { "expr": "vfForeground" } } } }
        ]
      }
    }
  ],
  "settings": [
    { "id": "showTitle", "type": "toggle", "label": "Title", "default": true, "appliesTo": "title" },
    { "id": "showPct", "type": "toggle", "label": "Percentages", "default": true, "appliesTo": ["pct", "headPct"] },
    { "id": "labelSize", "type": "fontSize", "label": "Label size", "default": 11 }
  ]
}
```

## Variations

- **Only the difference:** keep the `diff` region and give it the names on its axis.
- **Small space:** drop the percentages first, then the amounts.
