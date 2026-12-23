# Features

Visual Forge turns a sketch, a sentence or a picture into a Power BI custom visual. It runs on your own computer. This page goes through it screen by screen: what each part is for, how to use it, and one example.

New here? Start with [getting started](getting-started.md). For ready-made recipes, see [examples](examples.md).

- [Home](#home)
- [Getting around](#getting-around)
- [Start: fields and sketch](#start-fields-and-sketch)
- [Did you mean this?](#did-you-mean-this)
- [Refine](#refine)
- [Build and test](#build-and-test)
- [Settings](#settings)
- [What is in a project folder](#what-is-in-a-project-folder)
- [Limits](#limits)

You need no AI to sketch, refine, test and build. The parts that use an assistant say so. They run through a coding agent you already have, such as Claude Code, Codex or GitHub Copilot.

## Home

![The home screen with a box to name a new visual and the list of recent visuals](images/home.png)

**What it is for.** Making a new visual, or going on with an earlier one.

### Make a new visual

Type a name, such as `Sales by region`, and press **Create**. The visual gets its own folder. The bottom of the screen says where new visuals are saved. By default that is `Visual Forge` in your home folder. If a folder with that name exists, you are asked to pick another name.

### Recent

**Recent** lists the visuals you or your agent worked on, the last one touched first. It includes visuals in other folders, with their path. It shows ten, and **Show all** shows the rest. A visual that an agent or the command line makes while the screen is open appears within a few seconds.

The small cross next to a visual outside your Visual Forge folder takes it off the list. The files stay. Visuals you moved or deleted drop off by themselves.

### Browse

![The Open a visual window, with buttons for common places and the folders below them](images/browse.png)

**Browse** opens a visual from any folder, such as one a colleague sent you.

- Press a place, such as **Documents** or a drive, or type a path and press **Go**.
- Folders that hold a visual come first and have a chart icon. Press one to open it.
- Press any other folder to look inside.

### Picking up where you left off

A visual opens the way you left it: the same screen, the unfinished sketch, the field list and the conversation in the Ask panel. There is no save button. Changes are saved as you make them.

If the layout file is missing or damaged, Visual Forge brings back the last good version and tells you. It keeps the damaged file as `spec.broken.json`. A folder that holds only a layout file becomes a full project when you open it.

**Example.** You draw half a sketch on Friday and close the window. On Monday, press the visual under **Recent**. Your half sketch is on the canvas.

## Getting around

The bar at the top is the same on every screen of a visual:

| Control | What it does |
|---|---|
| House icon | Goes back to all visuals |
| **Start**, **Refine**, **Build and test** | The screens. You can go to any of them at any time |
| **Did you mean this?** | Appears only when there are proposals to look at |
| Undo and redo arrows | Step through the versions of the layout. Also Ctrl+Z and Ctrl+Y |
| **Ask** | Opens or closes the assistant. See [the Ask panel](assistant.md) |
| Gear | Opens [Settings](#settings) |

Visual Forge follows the light or dark mode of Windows. It stops by itself a few seconds after you close its window, unless it is still working on something.

## Start: fields and sketch

![The Start screen with the field list on the left and a sketch of a title and a chart on the canvas](images/start-sketch.png)

**What it is for.** Saying what data the visual takes, and roughly what it looks like.

### What data does it take?

Each entry is a field well in Power BI, under the name you give it. Name it for its job, such as Category, X axis or Measures, not after your data. Press **Add a field**, give it a name, and choose a type:

| Type | Use it for |
|---|---|
| **Date** | Days, months or other dates |
| **Text** | Names to group by, such as region or product |
| **Number to group by** | A number that acts as a group, such as age or week number |
| **Measure** | A number to show, such as sales |

Then choose how many fields the well takes:

| Takes | Use it for |
|---|---|
| **One field** | The axis or the value of a bar chart |
| **Several fields** | Measures side by side, as in a correlation plot or a radar. A chart draws one line or bar for each |
| **Hierarchy to drill** | Levels such as Year, Quarter, Month. Power BI adds its drill buttons to the visual, and the Test view has the same ones. Only for a well you group by, and one per visual |

Under each well are its **sample fields**: the fields that fill it in the preview and the test report. This is where names such as Week and Sales go. A report author never sees them.

A visual takes one to three wells to group by and one to eight for measures. A new visual starts with Date, Value and Series.

You do not connect to your data here. The preview uses made-up sample numbers, or [a CSV file of your own](examples.md#use-your-own-sample-data-from-a-csv). The names of the sample fields matter for the made-up ones. A sample field called Region gets North, South, East and West. A measure called Target or Budget gets numbers close to the first measure.

### Sketch it

1. Pick a shape from the toolbar: seven kinds of chart, a title, text, a big number, a rectangle, an ellipse, a line, or **Anything**.
2. Drag on the canvas to draw it. A click drops one of a useful size.
3. Select a shape to move it, resize it, or type in the box below the canvas.
4. Press **Use this layout**. You go straight to Refine with a working visual.

The box below the canvas holds the wording for a title, text or big number. On other shapes it is a note for the assistant. **Use this layout** ignores those notes, and turns an **Anything** box into a plain rectangle. If notes matter, press **Ask for ideas** instead. That button appears when you have an agent set up.

Undo does not cover the sketch itself. It steps through finished layouts.

**Example.** Set the fields to Product (Text) and Sales (Measure). Draw a **Title** across the top and a **Lollipop chart** below it, then press **Use this layout**. You get a sorted lollipop chart with a number beside each dot, titled "Sales by Product".

## Did you mean this?

![Two or three proposed layouts side by side, each drawn on sample data with a short reason](images/candidates.png)

**What it is for.** Choosing between layouts the assistant proposes. You see this screen after you describe a visual, show a picture, or ask for ideas. A sketch you use as it is skips it.

Each card is a live layout on sample data, with a name and one sentence on what it shows. Press **Use this one** on the closest. You can change everything after that. **None of these. Back to Start** takes you back, and you can also tell the Ask panel what you would rather see.

Choosing a proposal replaces the current layout. Undo brings the earlier one back.

**Example.** You asked for "sales per region over time". One card shows a single chart with a line per region. Another shows a small chart for each region. You pick the second because the lines cross too much.

## Refine

![The Refine screen in Edit mode, with the visual on the canvas and its properties on the right](images/refine-edit.png)

**What it is for.** Getting the visual right. The canvas is in the middle and the properties are beside it. **Edit** and **Test** switch between changing the visual and trying it in a pretend report.

### Move and resize

Every piece has an outline. A piece is a whole thing: a chart, a text, a big number, a shape.

- **Drag** a piece to move it. It snaps to the edges of other pieces and to the edges and middle of the canvas.
- **Select** it and pull a corner or side to resize it.
- **Keyboard:** arrow keys move, Shift with arrow keys resizes, Ctrl makes bigger steps, Delete removes, Escape deselects.
- **Add** puts in another chart, text, big number or shape.

You move whole pieces. You cannot drag a part inside a chart, such as its legend, an axis or a label. Use the properties for those, or ask the assistant.

**Example.** Drag the total from the top right to the top left. Then press the chart and pull its top edge down to make room.

If you have an agent, **Refine from my moves** tidies the rest around what you moved, and **Refine with questions** takes you through a few choices. Both are explained in [the Ask panel](assistant.md#refine-from-my-moves).

### Properties

Nothing selected: the panel shows **This visual**, with its design width and height, its fields and its format pane settings. The size is only the size you design at. The visual scales to whatever space the report gives it.

Something selected: the panel shows what that piece can do.

| Piece | What you can change |
|---|---|
| Chart | **Chart** type, what is on each axis, **Color by**, **Size** (scatter and donut), **Labels**, **Order** (for names on bars, columns and lollipops), color, **Axes**, **Legend**, **Click filters the report**, **Drag to filter a range** |
| Text | The text, inserted field names, **Style**, **Align**, color |
| Big number | **Measure**, **Show the** (sum, average, lowest, highest, first, last), **Label**, **Align**, color |
| Shape | Rectangle, ellipse or line, outline, fill, thickness |
| Vega-Lite chart | Its code, and **Click filters the report** |
| Custom region | The name of the file that draws it |

The arrows at the top of the panel move a piece in front of or behind others.

Colors follow the report theme unless you choose **Fixed color**. A fixed color does not adapt to a dark report.

Many of the special charts, such as a dumbbell or a waterfall, are **Vega-Lite charts**. The panel shows code for them instead of menus. If you do not want to edit code, tell the assistant what to change.

**Example.** Select a bar chart. Set **Chart** to **Lollipop chart**, **Order** to **Largest first**, and **Labels** to Sales. The number now sits beside each dot and the value axis disappears.

### Format pane settings

These are the options a report author gets in Power BI's format pane. A new layout starts with **Accent** and **Label size**, and a **Title** switch when it has a title.

Under **Format pane**, press **Add a setting**:

| Setting | What it does |
|---|---|
| **Show or hide** | A switch for one piece |
| **Color** | The color of one piece, or the accent of the whole visual |
| **Font size** | The text size of one piece, or of all labels |
| **Text**, **Number** | A value that something in the visual has to read. Ask the assistant to connect it |

Type the label people should see, and choose the default. For a setting you add with nothing selected, also choose what it controls.

**Example.** Select the big number and add **Show or hide**. Change the label from "Show" to "Total". Report authors can now turn the total off.

### Undo

Every change is a saved version. The arrows at the top, Ctrl+Z and Ctrl+Y step back and forward, also through changes the assistant made and after you close and reopen the visual. While your cursor is in a text box, Ctrl+Z undoes your typing instead. If you go back and then make a new change, you can no longer redo.

### Test report

![The Test view: the visual beside a bar chart, a list and a Format pane](images/test-report.png)

**Test** shows your visual in a pretend report, next to a bar chart, a list that works as a slicer, and a **Format** pane with your settings.

- Click a mark in your visual. The bar chart follows.
- Drag across a chart that has **Drag to filter a range** on.
- Click a bar or tick the list. Your visual gets fewer rows and redraws.
- Try the settings in the **Format** pane. This is only a trial. It does not change the defaults.
- Pull the corner of your visual to see it in other sizes.

It is close to Power BI, but not the same. A [real report](#test-in-a-real-report) is the proof.

**Example.** Tick North in the list. If your chart now has one lonely bar that fills the whole space, you know how it looks when someone filters a page to one region.

### Themes and No data

The menu at the top right of the canvas switches between **Light theme**, **Dark theme** and **High contrast**. It works in Edit and in Test. In high contrast every series has the same color. That is how Power BI works, and why color should never be the only thing that tells two marks apart.

**No data**, in Test only, shows what people see before they add fields or when a filter leaves nothing.

**Example.** Switch to **Dark theme**. A text that disappears has a fixed color. Select it in Edit and choose a theme color.

## Build and test

![The Build and test screen after a build, with the download button and the two ways to test](images/build.png)

**What it is for.** Making the `.pbiviz` file and trying it in a real Power BI report.

### Build

Press **Build the visual**. Visual Forge checks the layout, packages it with Microsoft's visual tools and checks the result. The first build also installs those tools, so it needs the internet. After that a build takes under ten seconds.

Then press **Download .pbiviz**. The same file is in the `dist` folder of the project.

If the layout has a problem, the screen lists it and the button stays off. With an agent set up you also get **Ask for a fix**.

### Test in a real report

Both ways make a report with your visual, a Power BI chart and a slicer, on the sample data.

- **Open in Power BI Desktop.** Press **Refresh now** when Desktop says the tables have no data. To test again, close that Desktop window first.
- **Publish and test there.** Paste a **Workspace id**, which is the GUID after `/groups/` in the workspace's address. You need to be signed in with the Azure CLI (`az login`) and have the Contributor role or higher. The report then shows on this screen, with a link to open it in Power BI. If publishing fails, Visual Forge opens the test in Desktop and says why.

The workspace test creates or updates a report and a semantic model named "Visual Forge test - " and the name of your visual. It does not touch your other reports.

A blank visual often means your organization blocks custom visuals from files. See [troubleshooting](troubleshooting.md).

**Example.** Press **Open in Power BI Desktop**, refresh, and click one dot in your lollipop chart. The Power BI chart beside it reacts.

To put the visual in your own report, see [sharing the .pbiviz](examples.md#share-the-pbiviz).

## Settings

![The Settings window with the list of agents, the sign-in choice and the model box](images/settings.png)

**What it is for.** Choosing which agent does the AI steps and whose account pays for it. Open it with the gear, on Home or in a visual.

1. Pick an agent under **Agent for the AI steps**. Each one says whether it is installed and signed in. **None** turns the AI steps off.
2. Under **Sign in with**, keep the account the agent is signed in to, or choose the API key that is set on this computer. Visual Forge never stores a key.
3. Leave **Model** empty for the agent's default, or type a model name.
4. Press **Check it works**. The agent gets a small task. That is the only sure test, because an agent can be signed in and still be refused a model.
5. Press **Save**.

**Example.** Claude Code says "Installed, not signed in". Press **Sign in**, finish in the window that opens, come back and press **Check it works**.

More options are in [configuration](configuration.md).

## What is in a project folder

One visual is one folder. You can copy it, put it in Git, or send it to someone, who opens it with **Browse**.

| File or folder | What it holds |
|---|---|
| `spec.json` | The layout. This is the visual |
| `forge.json` | The name, version, author and the fixed ID that Power BI knows the visual by |
| `history/` | Every saved version of the layout |
| `candidates/` | The latest proposals |
| `inputs/` | The last sketch, description or picture you gave |
| `regions/` | Code for custom drawings, when there are any |
| `data/sample.csv` | Your own sample data. You add this file yourself |
| `dist/` | The finished `.pbiviz` |
| `test/` | The test report |
| `.forge/` | The conversation, unfinished work and task files |

Leave the `guid` in `forge.json` alone. Power BI uses it to see that a new build replaces the old one. A copied folder keeps the same ID, so the copy and the original replace each other in a report. For a separate visual, press **Create** on Home.

You can edit `spec.json` in a text editor while the visual is open. Visual Forge picks up the change and adds it to the history, or tells you what is wrong with it. The format is described in [the layout spec](../skills/visual-forge/references/layout-spec.md).

**Example.** To keep a visual under version control, put the folder in a Git repository. The `.gitignore` that comes with it leaves out `.forge`, `dist` and `test`.

## Limits

- **Fields:** one to three to group by and one to eight measures. No matrix or hierarchy data, and no maps.
- **Rows:** a visual receives at most 30,000 rows. With more, numbers look too low. Use fewer or coarser fields.
- **Totals:** the visual adds up the rows it receives. That is wrong for ratios, averages and distinct counts. Use a Power BI card for those. The same goes for a chart that leaves out one of the fields you group by, because it adds up the rows behind each mark.
- **Clicks and ranges:** in a visual where you can drag to filter a range, a click *filters* other visuals instead of *highlighting* them. The click and the range are saved with the report, like a slicer. Power BI does not allow both.
- **Incoming clicks:** when someone clicks another visual, yours shows fewer rows. It cannot show faded bars.
- **Dates:** add the plain date column in Power BI, not the automatic date hierarchy.
- **Layout:** you move whole pieces, not parts inside a chart.

More answers are in the [FAQ](faq.md).
