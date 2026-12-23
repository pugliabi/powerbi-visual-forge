---
description: One value per name, as a thin stem with a dot at the value. A lighter bar chart for rankings with many or similar values.
names: lollipop, lolly, lolipop, lollypop, pin chart, stem plot
---
# Lollipop chart

**Answers:** who is highest, and by how much, down a list of names.
**Needs:** one text category and one measure.

## Use it

- Eight to about 25 names, where solid bars would merge into a wall of color.
- Values that are close together, so the eye should go to the ends.
- Percentages and rates. Finance reports that follow IBCS use these "pins" for relative variances and keep bars for amounts. See variance.md.

## Use something else

- Two to five names: plain bars, because thin stems look lost.
- A date or another category with its own order: `column` or `line`. A lollipop that is not sorted is harder to read than a bar.
- Two values per name: dumbbell.md. Three or more: small multiples.
- Many values behind each name, such as orders per customer: distribution.md. One dot hides the spread.

## Standards

- **Lying down**, so names read without turning. The measure goes on `x`.
- **Sorted** by value, largest first: `"sort": "-value"` on the category.
- **Starts at zero.** The stem is a length, like a bar, so a cut axis lies. If all values sit far from zero and only the differences matter, show the difference to a reference instead.
- **The stem is thin, the dot is the value.** The center of the dot marks the number. One size for all dots: a dot that grows says the same thing twice.
- **One color.** The names are already on the axis. Color one dot only to point at it.
- **Number beside the dot, no value axis.** Setting `label` to the measure does both. Past about 20 names, leave `label` out and keep the axis.
- Negative values run left from zero with their label on the left.

## Spec

```json
{
  "specVersion": 1, "name": "Sales by product", "canvas": { "width": 560, "height": 360 },
  "fields": [
    { "id": "product", "displayName": "Category", "kind": "category", "type": "text", "sample": [{ "displayName": "Product" }] },
    { "id": "sales", "displayName": "Values", "kind": "measure", "type": "number", "sample": [{ "displayName": "Sales" }] }
  ],
  "regions": [
    { "id": "title", "type": "text", "box": { "x": 0, "y": 0, "w": 1, "h": 0.13 }, "text": "{{field:sales}} by {{field:product}}", "style": { "role": "title" } },
    {
      "id": "main", "type": "chart", "box": { "x": 0, "y": 0.15, "w": 1, "h": 0.85 },
      "chart": {
        "mark": "lollipop",
        "encoding": { "x": { "field": "sales" }, "y": { "field": "product", "sort": "-value" }, "label": { "field": "sales" } },
        "interactions": { "select": "point" }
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

## Variations

- **Standing up** for a few short names: put the category on `x` and the measure on `y`.
- **Against an average or target:** a `vegaLite` spec with a `rule`, a `point` and a dashed `rule` for the reference, with its name on it.
