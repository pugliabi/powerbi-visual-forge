---
description: Which chart answers which question, where to find the guide for each chart, and how to offer real alternatives. Read it before proposing layouts or when asked which chart fits.
---
# Choosing the chart

Start from the question, then look at the data. The file in the last column has the standards for that chart and a complete, tested spec. **Read it before you make that chart, also when you think you know it.**

| The question | Chart | Guide in `charts/` |
|---|---|---|
| Who is highest? | `bar` lying down for a few names, `lollipop` for many or close values | lollipop.md |
| How did it move? | `line`, or `column` for up to six moments | line.md |
| Are we above or below plan? | Variance bars and pins | variance.md |
| Did each reach its target? | Bullet | bullet.md |
| How big is the gap between two values? | Dumbbell | dumbbell.md |
| Who rose and who fell between two moments? | Slope | slope.md |
| How did the ranking change? | Bump | bump.md |
| What drove the change? | Waterfall | waterfall.md |
| What is the total made of? | Stacked bars, sometimes `arc` | part-to-whole.md |
| Which few make up most of it? | Pareto | pareto.md |
| Do the groups behave the same? | Small multiples | small-multiples.md |
| Where in the grid is it high? | Heatmap | heatmap.md |
| Do two measures go together? | `point` | scatter.md |
| What is normal, and what is unusual? | Strip, histogram, box plot | distribution.md |
| What is the number right now? | `kpi`, with a small `line` without axes | `kpi-sparkline` in the examples |

## When they name a chart

Make the chart they asked for. Then check its "Use something else" list against their fields. If it does not fit, say why in one sentence and offer the better one beside it. Do not swap it without saying so.

| Asked for | What to do |
|---|---|
| Gauge, speedometer | Offer a bullet chart. Draw the gauge as a custom region if they prefer it |
| Pie or donut with more than five parts | Offer sorted bars |
| Combo chart with two axes | Two charts under each other, one time axis |
| Funnel | `bar` in the order of the steps, with the share of the first step as the label. Power BI has its own funnel too |
| Radar | Small multiples, or a dumbbell for two items |
| Treemap, sankey, word cloud | Treemap: part-to-whole.md. Sankey: a custom region, for a few flows. Word cloud: a lollipop |
| Map | Not possible here. Power BI's own map does it |
| 3D anything | The same chart, flat |

## What the fields allow

- A chart that needs two measures, such as a target or last year, cannot be made from one. Add a well for it and say so.
- A well that takes several measures draws one line or one bar per measure in a `chart`. It suits measures on one scale. Sales and a percentage on one axis do not read.
- The field decides how many marks there are. "Region" may have four values and "Customer" four thousand.
- A `kpi` adds up the rows the visual receives. It is wrong for ratios, averages of averages and distinct counts. Leave it out and say a Power BI card shows that number correctly.
- If a core Power BI visual does the whole job, say so, then say what this one adds: a range drag, a layout, or a chart that Power BI does not have.

## Offering alternatives

Two or three proposals should differ in the question they answer best or in how they are read, such as a ranking next to a trend. A change of color is not an alternative. Put the one you would pick first. Its `rationale` says what the reader will see, not which features it uses. When they named a chart, the first proposal is that chart.

Every proposal has to pass the standards of its own chart guide. Do not fill up the list with a form the guide warns about, such as a lollipop for each of 48 days. Two good proposals beat three.
