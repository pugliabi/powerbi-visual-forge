---
description: Which chart answers which question, and how to offer real alternatives. Read it before proposing layouts or when asked which chart fits.
---
# Choosing the chart

| The question | Use | Notes |
|---|---|---|
| How did it change over time? | `line` | `area` for one series, or when the total matters as much as the parts |
| Who is biggest? | `bar`, sorted with `"sort": "-value"` on the category | Long names stay readable |
| How do a few ordered groups compare? | `column` | Months, sizes, age bands |
| How do parts make up a whole? | Stacked `bar` or `column` | `arc` only for two to five parts |
| Are two measures related? | `point` | Put a category on `color`, a third measure on `size` |
| Are we on target? | A `vegaLite` layer: a bar with a tick for the target | Needs a second measure. `bar-target` in the examples does this |
| What is the number right now? | `kpi` | With a small `line` chart under it, `axes: false`, for the direction. See `kpi-sparkline` |

## Limits that decide it

- More than about six colours cannot be told apart. Put the category on an axis, or use small multiples in `vegaLite`.
- Bars and columns start at zero. Lines do not have to.
- A `kpi` adds up the rows the visual receives. It is wrong for ratios, averages of averages and distinct counts. Leave it out and say a Power BI card shows that number correctly.
- A plain chart that Power BI already has is a fair answer too. If a core visual does the whole job, say so, then say what this one could add: a range drag, a layout, or labels the core one cannot do.

## Offering alternatives

Two or three proposals should differ in the question they answer best or in how they are read, such as a trend next to a ranking. A change of colour or a title moved to the other side is not an alternative. Put the one you would pick first. Its `rationale` says what the reader will see, not which features it uses.
