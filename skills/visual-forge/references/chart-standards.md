---
description: The rules every chart here follows, for scales, order, labels, colour and numbers. Read it before you make or judge any chart.
---
# Chart standards

Report authors reuse a visual on data you will never see. So it must stay right when the values, the names and the size change.

## Honest scales

- **Bars, columns, areas and lollipops start at zero.** Their length is the value. Lines and dots may start higher, because they show a position.
- If the differences are too small to see, plot the differences. Do not cut the axis.
- **One value axis.** Two measures in different units get two charts with the same categories. A Pareto chart is the one exception.
- Charts that are read together use the same scale.
- No 3D. No logarithmic scale with bars. With lines, only when the title says so.
- Only add up what adds up. Averages, rates and distinct counts do not.

## Order

- Names: by value, largest first. Dates, steps and sizes: in their own order. From A to Z only for looking something up.

## How much fits

| Chart | Up to about |
|---|---|
| Bars lying down, lollipop | 20 names |
| Columns standing up | 12, with short names |
| Lines in one chart | 4, then small multiples |
| Colours for groups | 5 or 6, then "Other" |
| Pie | 5 parts |
| Small multiples | 12 panels |

The sample data may have fewer names than the real data. If a field sounds long, such as customers, choose a form that still works with many, and tell the user to add a Top N filter in Power BI.

## Labels

- **The number on the mark or on the axis, not both.** With `label` set to the measure, bars and lollipops drop the value axis by themselves.
- Name lines and groups where they are. A legend is the second choice.
- Nothing turned on its side. If names do not fit, lay the chart down.
- Short numbers: 12.9K, not 12,904. Percent for rates, with a `format` such as `"0%"`. A plus sign for differences.
- Field names that people use: "Sales", not "Sum of sales_amt".

## Colour

Colour does one job at a time:

| Job | Colours |
|---|---|
| Nothing, the names are on the axis | One colour |
| Point at one thing | One accent, the rest grey |
| Tell groups apart | Theme colours in their own order |
| Show an amount, as in a heatmap | One colour, light to dark |
| Show good and bad | `good` and `bad`, plus a sign or a position |

- **Do not shade bars by their own value.** The length already says it, and the shade looks like a second meaning.
- Never colour alone: about one man in twelve cannot tell red from green, and high contrast mode has one colour. Add order, a label, a position or an outline.
- Text has the text colour, also next to a coloured mark.

## Titles

Say what is measured and how it is split: "Sales by region". Do not write a conclusion such as "North leads", because tomorrow's data can make it wrong. The report author adds the conclusion.

## Finance reports

Teams that use IBCS expect: actual solid, plan as an outline, last year lighter, forecast hatched. Amounts as bars, percentages as pins. Time from left to right, everything else from top to bottom. Ask whether they follow it if they mention it, or plan against actual for finance.

## Draw it quietly

Thin lines, light solid grid or none, no borders around marks, no shadows. A thin gap in the background colour separates touching marks. Dashes mean a target, an average or a forecast.

## Where this comes from

Rewritten for this tool from: Microsoft's Power BI report design and planning skills, the IBCS Standards 2.0 (CC BY-SA 4.0, ibcs.com), the Financial Times Visual Vocabulary, From Data to Viz, the Datawrapper and Storytelling with Data guides, and Visa's chart guidelines. Sources do not agree on everything. Where one advised shading bars by value or smoothing lines, this guide does not, because both show something that is not in the data.
