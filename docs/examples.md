# Examples

Recipes you can follow from start to finish. Each stands on its own and lists the fields, what to click or type, and what you get.

| Recipe | Needs an agent |
|---|---|
| [A ranked lollipop from a sentence](#a-ranked-lollipop-from-a-sentence) | Yes |
| [Budget against actual for finance](#budget-against-actual-for-finance) | Yes |
| [A visual from a picture](#a-visual-from-a-picture) | Yes |
| [A line that filters the page by date range](#a-line-that-filters-the-page-by-date-range) | No |
| [Finish a layout you arranged by hand](#finish-a-layout-you-arranged-by-hand) | Yes |
| [Replace a gauge](#replace-a-gauge) | Yes |
| [Use your own sample data from a CSV](#use-your-own-sample-data-from-a-csv) | No |
| [Do it all from the command line](#do-it-all-from-the-command-line) | Partly |
| [Build a visual from a chat with the skill](#build-a-visual-from-a-chat-with-the-skill) | Yes |
| [Share the .pbiviz](#share-the-pbiviz) | No |

Recipes with an agent use [the Ask panel](assistant.md). The answers come from an AI, so yours can look a little different from what is described here. On Home, every recipe in the app starts with a name and **Create**.

## A ranked lollipop from a sentence

**Use it when** you want to see who is highest in a list of names.

**Fields:** Product (**Text**), Sales (**Measure**)

1. On **Start**, change the field list to these two. Remove the others.
2. In the **Ask** panel, type:

   ```
   A lollipop chart that ranks products by sales, biggest first
   ```

3. On **Did you mean this?**, press **Use this one** on the lollipop.

**You get** one line per product with a dot at the end, sorted from large to small, with the number beside each dot. A click on a dot filters or highlights the rest of the page.

**Without an agent:** pick **Lollipop chart** in the toolbar, drag it on the canvas, and press **Use this layout**. It is sorted and labeled already.

**Good to know:** with hundreds of products, add a Top N filter in Power BI. About 20 to 25 names fit.

## Budget against actual for finance

**Use it when** people ask where you are over or under budget, and whether that is a lot.

**Fields:** Department (**Text**), Actual (**Measure**), Budget (**Measure**)

1. Set the fields on **Start**. The sample numbers for a measure called Budget land close to the actuals, so the preview looks real.
2. Ask:

   ```
   Actual against budget per department in IBCS style. These are costs, so over budget is bad.
   ```

3. Pick the proposal with the bars and the pins.
4. On **Refine**, press **Check how it looks**.

**You get** three parts that read straight across: the actuals as bars, the difference as bars to the left and right of zero, and the difference in percent as pins.

**Good to know:** say whether these are costs or sales. It decides which side gets the "bad" color. Check this yourself, because the assistant can get it wrong. A department without a budget has no percentage, because dividing by zero means nothing. The standards are in [the variance guide](charts.md#variance).

## A visual from a picture

**Use it when** you saw a chart you like, or drew one on paper.

**Fields:** the ones the picture needs. For a chart with a line per region: Date (**Date**), Region (**Text**), Sales (**Measure**)

1. Set the fields first. The assistant can only use fields that are in the list.
2. Take a screenshot or a photo. Paste it in the message box of the **Ask** panel, drop it there, or use the image button.
3. Press **Send**, or first add what should be different:

   ```
   Like this, but without the legend
   ```

4. Pick the closest proposal, then go on in words:

   ```
   The title in the picture was smaller
   ```

**You get** two or three layouts with the same structure as the picture, on sample numbers and in your theme colors.

**Good to know:** it copies the arrangement and the kinds of chart, not the numbers. For a picture of a whole dashboard, say which part you want. Only use pictures you are allowed to send to your agent's AI service.

## A line that filters the page by date range

**Use it when** you want a chart that doubles as a date slicer. This needs no agent.

**Fields:** Date (**Date**), Sales (**Measure**), Region (**Text**)

1. Set the fields on **Start**.
2. Pick **Title** and drag it across the top. Pick **Line chart** and drag it over the rest.
3. Press **Use this layout**.
4. On **Refine**, select the chart. **Drag to filter a range** is already on for a line with dates.
5. Press **Test** and drag across the lines.

**You get** a line per region. Dragging a range filters every visual on the page to those dates. A click on empty space in the chart clears the range.

**Good to know:** in this visual a click *filters* the other visuals. It does not *highlight* them with faded bars, and the range and the click are saved with the report, like a slicer. Power BI does not allow both. If you want highlighting, turn **Drag to filter a range** off. In Power BI, use the plain date column and not the date hierarchy.

## Finish a layout you arranged by hand

**Use it when** you know what should be big and where it goes, but do not want to line everything up.

**Fields:** Month (**Date**), Sales (**Measure**)

1. Draw a **Title**, a **Big number** and a **Column chart** on **Start**, and press **Use this layout**.
2. On **Refine**, drag the big number to the top left and make it twice as big. Do not worry about the overlap.
3. Press **Refine from my moves**.
4. Read the one sentence that says what it thinks you were after. If that is wrong, say so, or press **Undo this change**.

**You get** your big number where you put it, with the title and chart lined up around it.

![Moving a piece by hand and letting the assistant line up the rest](images/refine-moves.gif)

**Good to know:** you move whole pieces. For something inside a chart, such as the legend, select the chart and type what you want. More in [Refine from my moves](assistant.md#refine-from-my-moves).

## Replace a gauge

**Use it when** a page has a row of gauges and nobody can compare them.

**Fields:** Region (**Text**), Actual (**Measure**), Target (**Measure**)

1. Set the fields on **Start**.
2. Ask:

   ```
   I have a gauge per region for actual against target. What would be easier to read?
   ```

3. The assistant should suggest a bullet chart. Then type:

   ```
   Make it
   ```

4. Pick the bullet chart.

**You get** one bar per region with a short line across it for the target, and a caption that says what the line is. All regions share one scale, so you can compare them.

**Good to know:** if you still want a gauge, ask for it: `Draw a real gauge with a needle`. The assistant writes code for that. Read the code before you share the visual. If your regions differ a lot in size, use percent of target for all of them.

## Use your own sample data from a CSV

**Use it when** the made-up numbers do not look like yours, for example because your names are longer or your amounts are much bigger.

**Fields:** Date (**Date**), Region (**Text**), Sales (**Measure**)

1. Set the fields on **Start**, draw a chart, and press **Use this layout**. The fields are now part of the project.
2. Open the project folder. Home shows where new visuals are saved.
3. Make a folder called `data` in it and save your file there as `sample.csv`:

   ```
   Date,Region,Sales
   2026-01-01,North America,125000
   2026-01-01,Europe,98000
   2026-02-01,North America,131500
   2026-02-01,Europe,91200
   ```

4. Go back to Home with the house icon and open the visual again.

**You get** your own names and numbers in the preview, in the test report, and in the reviewer's picture.

**Good to know:**

- The column names must match the field names. Capitals do not matter, and extra columns are ignored.
- Write dates as `2026-01-31`. Numbers may have a currency sign, thousands commas or a percent sign.
- If the file has a problem, the sample numbers stay and Refine says what is wrong.
- The test report holds these values, and the pictures an agent looks at show them. Leave out anything confidential. They are not packaged in the `.pbiviz`.

## Do it all from the command line

**Use it when** you prefer typing, or want to script it. [Getting started](getting-started.md) covers installing the `visual-forge` command.

**Fields:** Date, Region and Sales

```
visual-forge new "Sales by region" --fields "Date:date,Region:text,Sales:number"
cd sales-by-region
visual-forge propose --describe "a line per region I can drag across to filter the page"
visual-forge accept 1
visual-forge revise "make the title smaller"
visual-forge picture look.png
visual-forge validate
visual-forge build
visual-forge test --desktop
```

**You get** the packaged visual at `dist/sales-by-region.pbiviz`, a picture of it in four views at `look.png`, and a test report open in Power BI Desktop.

- `propose` and `revise` need an agent. Choose one with `visual-forge agent claude-code --check`.
- `accept 1` takes the first proposal. `propose` prints the list.
- Field types are `date`, `text` and `number`. A number becomes a measure. Add `?` to make a field optional, as in `Region:text?`.
- Every command works on the current folder, or on another one with `--dir <folder>`. Add `--json` for output a script can read.

To do it without an agent, skip `propose`, `accept` and `revise`. A new project already has a title and a chart. To see it and change it by hand, run `visual-forge studio`.

`visual-forge --help` lists every command. Each one is explained in [Configuration](configuration.md).

## Build a visual from a chat with the skill

**Use it when** you already work in a coding agent, such as Claude Code, and want to ask for a visual there.

**Fields:** say them in your message

The skill is a text file that teaches an agent how to use Visual Forge. It is [`skills/visual-forge/SKILL.md`](../skills/visual-forge/SKILL.md) in this repository. The installed app has a copy in `%LOCALAPPDATA%\Programs\Visual Forge\skills\visual-forge`.

1. Install Visual Forge, so the agent can run the `visual-forge` command.
2. Start your agent in a folder where the visual may go, and type:

   ```
   Read SKILL.md in %LOCALAPPDATA%\Programs\Visual Forge\skills\visual-forge and follow it.
   Build a Power BI visual that shows this year and last year per store as a dumbbell.
   Fields: Store (text), This year (number), Last year (number).
   ```

3. When it asks you to look, it can open the studio for you with `visual-forge studio`. The preview updates when the agent saves the layout.
4. Tell it what to change, then ask it to build.

**You get** a project folder with the layout and, after the build, the `.pbiviz`. The visual also shows up under **Recent** in the app, so you can go on there by hand.

**Good to know:** in a chat, the agent runs commands itself, including the build. In the Ask panel it cannot. Your agent asks for permission the way it always does.

## Share the .pbiviz

**Use it when** the visual is done and should go into a real report, yours or a colleague's.

**Fields:** the ones you made. People fill them in Power BI.

1. On **Build and test**, press **Build the visual**, then **Download .pbiviz**.
2. Test it first with **Open in Power BI Desktop**.
3. In your own report, open the three dots in the **Visualizations** pane, choose **Import a visual from a file**, and pick the file.
4. Put the new visual on the page and drag your fields into its wells.

**You get** your visual in the report, with its settings in the format pane. Send the same file to a colleague. They do not need Visual Forge to use it.

**Good to know:**

- **To update it,** build again and import the new file in the report. It replaces the old one, because the ID stays the same.
- **To let a colleague change the design,** send the whole project folder. They open it with **Browse**.
- **If it is blocked or blank,** your organization may not allow visuals from files. An admin can turn on "Allow visuals created using the Power BI SDK" in the tenant settings. See [troubleshooting](troubleshooting.md).
- **If it has a custom drawing,** read the code in `regions` before you share it.
- **Check the numbers with real data.** Totals are wrong for ratios and distinct counts, and a visual receives at most 30,000 rows. See [limits](features.md#limits).
