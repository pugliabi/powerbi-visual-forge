# Charts

Visual Forge has a guide for 14 kinds of chart. Each guide says when the chart fits, when it does not, and which standards it follows, and it holds a tested layout. The assistant reads the guide before it makes the chart. This page sums them up.

![A gallery of the kinds of chart Visual Forge has guides for](images/chart-gallery.png)

- [Pick by question](#pick-by-question)
- [The basic charts](#the-basic-charts)
- [The 14 guides](#the-14-guides)
- [Rules that every chart follows](#rules-that-every-chart-follows)
- [What it does not do](#what-it-does-not-do)
- [Where the standards come from](#where-the-standards-come-from)

## Pick by question

| The question | Chart |
|---|---|
| Who is highest? | Bars for a few names, [lollipop](#lollipop) for many or close values |
| How did it move? | [Line](#line), or columns for up to six moments |
| Are we above or below plan? | [Variance](#variance) |
| Did each one reach its target? | [Bullet](#bullet) |
| How big is the gap between two values? | [Dumbbell](#dumbbell) |
| Who rose and who fell? | [Slope](#slope) |
| How did the ranking change? | [Bump](#bump) |
| What drove the change? | [Waterfall](#waterfall) |
| What is the total made of? | [Part to whole](#part-to-whole) |
| Which few make up most of it? | [Pareto](#pareto) |
| Do the groups behave the same? | [Small multiples](#small-multiples) |
| Where in the grid is it high? | [Heatmap](#heatmap) |
| Do two measures go together? | [Scatter](#scatter) |
| What is normal, and what is unusual? | [Distribution](#distribution) |
| What is the number right now? | Big number |

## The basic charts

These are in the toolbar on Start, under **Add** on Refine, and in the **Chart** menu in the properties. You can make and change them without the assistant.

| Chart | Question | Fields | Main standard | Use something else when |
|---|---|---|---|---|
| **Bar chart** (lying down) | Who is highest? | A name and a measure | Starts at zero, largest first | There are many close values: [lollipop](#lollipop) |
| **Column chart** (standing up) | How do a few ordered groups compare? | A date or group and a measure | Starts at zero, up to about 12 with short names | Names are long: bars. There are many dates: line |
| **Lollipop chart** | Who is highest, with many names? | A name and a measure | See [lollipop](#lollipop) | There are two to five names: bars |
| **Line chart** | How did it move? | A date and a measure | See [line](#line) | The axis holds names and not dates: bars |
| **Area chart** | How did an amount, or a mix of up to four parts, move? | A date and a measure | Starts at zero, because the fill is an amount | Only the movement matters: line |
| **Scatter chart** | Do two measures go together? | Two measures and a field for the dots | See [scatter](#scatter) | There are fewer than about eight items: bars |
| **Donut chart** | How does one total split? | A measure and a category | Two to five parts | You want to compare the parts: sorted bars |
| **Big number** | What is the number now? | A measure | One per visual is usually enough | The measure is a ratio or distinct count: a Power BI card |

All but the scatter and the donut take one measure on an axis. Most can also be split with **Color by**.

The rest of the 14 are drawn with layers, so you get them through the assistant or an agent. Ask for them by name, such as `Make this a dumbbell chart`. In the properties they show as a **Vega-Lite chart** with code instead of menus.

## The 14 guides

"Needs" lists the fields to add on Start. Names in the links open the full guide.

### Lollipop

- **Answers:** who is highest, and by how much, down a list of names. Best for 8 to about 25 names.
- **Needs:** one text field and one measure.
- **Main standard:** lying down, sorted from large to small, starting at zero. One dot size, one color, and the number beside the dot.
- **Use something else:** plain bars for two to five names. A line or columns for dates. A dumbbell for two values per name.
- **Guide:** [lollipop.md](../skills/visual-forge/references/charts/lollipop.md)

### Variance

- **Answers:** where are we above or below plan, by how much, and is that a lot?
- **Needs:** one text field, the actual measure, and the plan, budget or last year as a second measure.
- **Main standard:** amounts are bars and percentages are pins, as in IBCS reports. Color means good or bad for the business, so for costs the two colors swap. Differences carry a plus or minus sign. No percentage when the plan is zero or negative.
- **Use something else:** a waterfall to show how you got from plan to actual. A bullet chart for a yes or no per target.
- **Guide:** [variance.md](../skills/visual-forge/references/charts/variance.md)

### Dumbbell

- **Answers:** how big is the gap between two values, and for whom is it biggest? Best for 5 to about 20 names.
- **Needs:** one text field and two measures in the same unit.
- **Main standard:** say right under the title which dot is which, and put both values on one axis.
- **Use something else:** a bullet chart if one value is a target. A slope chart if the direction matters more. Small multiples for three or more values.
- **Guide:** [dumbbell.md](../skills/visual-forge/references/charts/dumbbell.md)

### Slope

- **Answers:** who went up, who went down, and who overtook whom between two moments? Best for 3 to about 10 names.
- **Needs:** one text field and two measures in the same unit, the earlier and the later one.
- **Main standard:** name and value at both ends, no axis and no legend. Color shows the direction, or points at one line.
- **Use something else:** a dumbbell for the exact gap. A line for more than two or three moments.
- **Guide:** [slope.md](../skills/visual-forge/references/charts/slope.md)

### Bullet

- **Answers:** did each one reach its target, and by how much did it miss? Best for 1 to about 12 names. It is also the better choice when you think of a gauge.
- **Needs:** one text field, the actual and the target in the same unit.
- **Main standard:** a bar from zero for the actual, with a short dark line across it for the target. A caption says what the line is.
- **Use something else:** variance when the size of the difference is the story. You can still have a gauge, drawn as a custom region.
- **Guide:** [bullet.md](../skills/visual-forge/references/charts/bullet.md)

### Waterfall

- **Answers:** which parts pushed the total up, and which pulled it down? Best for 3 to about 10 steps.
- **Needs:** one text field for the steps and one measure that can be negative.
- **Main standard:** gains first, then losses, each by size. Every step has a label with a sign, and the total stands on zero.
- **Use something else:** sorted bars when all parts are positive. Power BI has its own waterfall. Use that if it does the whole job.
- **Guide:** [waterfall.md](../skills/visual-forge/references/charts/waterfall.md)

### Part to whole

Stacked bars, 100% stacked bars, and what to do with pies, donuts and treemaps.

- **Answers:** what is the total made of, and how does that mix differ?
- **Needs:** one measure that adds up, one field for the parts, and optionally one for the groups to compare.
- **Main standard:** at most five or six parts, with the rest in "Other". The part that matters sits on the baseline. Never stack averages or rates.
- **Use something else:** sorted bars to compare or rank the parts of one total.
- **Guide:** [part-to-whole.md](../skills/visual-forge/references/charts/part-to-whole.md)

### Small multiples

- **Answers:** do the groups follow the same pattern, and which one is different? Best for 4 to about 12 groups.
- **Needs:** one field for the panels, plus what one small chart needs, such as a date and a measure.
- **Main standard:** one scale for all panels. Otherwise a small group looks as big as a large one.
- **Use something else:** one chart when there are fewer than four groups.
- **Guide:** [small-multiples.md](../skills/visual-forge/references/charts/small-multiples.md)

### Line

- **Answers:** how does it move over time, and do the groups move together?
- **Needs:** a date, one measure, and optionally a text field for the lines.
- **Main standard:** name each line at its end instead of in a legend. The axis may start above zero. No smoothing, because that draws values that never happened.
- **Use something else:** columns for fewer than about six moments. Small multiples for more than four lines. Two charts for two measures in different units.
- **Good to know:** dragging a range to filter the page needs the basic **Line chart**, which has a legend. The version with names at the ends cannot do that.
- **Guide:** [line.md](../skills/visual-forge/references/charts/line.md)

### Heatmap

- **Answers:** where in this grid is it high or low?
- **Needs:** two fields to group by and one measure.
- **Main standard:** one color from light to dark, both axes in an order that means something, and the number in the cell when there is room. An empty cell stays empty, because blank is not zero.
- **Use something else:** bars for exact comparisons. A Power BI matrix with conditional formatting can do this too.
- **Guide:** [heatmap.md](../skills/visual-forge/references/charts/heatmap.md)

### Scatter

- **Answers:** do these two measures go together, and which items do not fit?
- **Needs:** one field for the dots and two measures. A third measure can set the size.
- **Main standard:** one dot is one thing, both axes have a title, and there are at most three or four colors. Two measures that rise together do not prove a cause.
- **Use something else:** bars side by side for fewer than about eight items. A line if one of the two is time.
- **Guide:** [scatter.md](../skills/visual-forge/references/charts/scatter.md)

### Distribution

Strips, histograms and box plots.

- **Answers:** what is normal here, how wide is the spread, and what is unusual?
- **Needs:** one measure and a field that gives many rows, such as a date, order or customer. A second field splits it into groups.
- **Main standard:** show the median and name it. Never only a bar for the average, because it hides the spread.
- **Good to know:** Power BI only sends the rows your fields make. Without a field with many values there is one number per group and no spread to show.
- **Guide:** [distribution.md](../skills/visual-forge/references/charts/distribution.md)

### Bump

- **Answers:** how did the order change from period to period? Best for 3 to about 10 names and up to about 12 periods.
- **Needs:** a date, a text field and one measure. The chart works out the rank.
- **Main standard:** first place at the top, with the names at the end of the lines.
- **Use something else:** a line when the size of the gaps matters. A rank hides whether first place won by a little or a lot. A slope chart for two moments.
- **Guide:** [bump.md](../skills/visual-forge/references/charts/bump.md)

### Pareto

- **Answers:** how few of these make up most of the total?
- **Needs:** one text field and one measure that adds up and has no negative values.
- **Main standard:** bars from large to small, with a line for the running share from 0 to 100%. This is the one chart here with two value axes.
- **Use something else:** a lollipop when only the ranking matters.
- **Guide:** [pareto.md](../skills/visual-forge/references/charts/pareto.md)

## Rules that every chart follows

In short, from [chart-standards.md](../skills/visual-forge/references/chart-standards.md):

- Bars, columns, areas and lollipops start at zero.
- Names are sorted by value. Dates and steps keep their own order.
- The number goes on the mark or on the axis, not both.
- Color does one job at a time, and is never the only thing that carries the meaning.
- A title says what is measured and how it is split. It does not draw a conclusion, because tomorrow's data can make it wrong.
- No 3D.

How much fits before a chart gets hard to read:

| Chart | Up to about |
|---|---|
| Bars lying down, lollipop | 20 names |
| Columns | 12, with short names |
| Lines in one chart | 4 |
| Colors for groups | 5 or 6, then "Other" |
| Pie or donut | 5 parts |
| Small multiples | 12 panels |

The sample data may have fewer names than yours. If your field has hundreds, add a Top N filter in Power BI.

The assistant makes the chart you ask for. When another one suits your data better, it is told to say so and offer that one too. To change a rule, [edit the guide](assistant.md#the-guides-and-how-to-edit-them).

## What it does not do

| You want | What to do |
|---|---|
| A map | Not possible here. Use Power BI's own map |
| A matrix or hierarchy | Not possible. A visual takes one to three fields to group by |
| A combo chart with two axes | Two charts under each other with the same dates |
| A gauge | A [bullet chart](#bullet), or ask for a gauge as a custom drawing |
| A funnel | Bars in the order of the steps. Power BI has its own funnel too |
| A radar chart | Small multiples, or a dumbbell for two items |
| A word cloud | A lollipop |
| A sankey | A custom drawing, for a few flows |

## Where the standards come from

The guides were rewritten for this tool from these sources:

- Microsoft's Power BI report design and planning skills
- the IBCS Standards 2.0 (CC BY-SA 4.0, ibcs.com)
- the Financial Times Visual Vocabulary
- From Data to Viz
- the Datawrapper guides and the Storytelling with Data guides
- Visa's chart guidelines

They do not agree on everything. Where one advised shading bars by their value or smoothing lines, the guides here do not, because both show something that is not in the data.

To go from a question to a chart in a few steps, see [examples](examples.md). The full chooser is in [choosing-a-chart.md](../skills/visual-forge/references/choosing-a-chart.md).
