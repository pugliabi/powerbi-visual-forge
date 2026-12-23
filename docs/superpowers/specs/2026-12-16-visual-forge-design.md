# Power BI Visual Forge: design spec

- **Date:** 2026-12-16
- **Status:** Version 1 is built (milestones 1 to 7). Both real-report test paths have been run. Section 16 holds the results of the technical checks. Wells that take several fields, hierarchies and drill were added on 2026-12-23 (sections 5, 6, 7 and 9). They were run in Power BI Desktop, not yet in the service.
- **Owner:** Tommy Puglia (Puglia BI Consulting)
- **Deadline:** First working version by Monday 2026-12-21 (Explicit Measures Secret Santa episode). The recipient is Mike Carlo. Keep the repo private until then.

## 1. What this is

Power BI Visual Forge is a local studio that turns a sketch, a description or an uploaded picture into a packaged Power BI custom visual (`.pbiviz`).

You start it with one command. In the browser you sketch boxes and lines, type what you want, or upload an image. The studio answers "did you mean this?" with two or three live candidates on dummy data. You drag, resize and revise until it is right, test it inside a pretend report where clicks filter other charts, then press Build. The studio packages the visual and loads it into a real Power BI report on dummy data so you can test it for real.

It ships with a command line and a skill file, so a coding agent can do every step without the UI.

### Why it exists

On the Explicit Measures Podcast Mike asked for exactly this more than once:

- Episode 555: "I would love to see someone building a custom visual coder skill."
- Episode 557: there is no good custom visual harness yet.
- Episode 574: Microsoft's skill only reuses existing custom visuals. "Until I can say, hey agent, now go build me a custom visual... now we're talking."
- Episode 583: Microsoft should integrate the custom visual build into the report experience. He has not built a custom visual himself.
- Episode 585: he avoids sending screenshots to agents and prefers tools where shapes are stored as code that both he and the agent can read.
- Episode 579: R and Python visuals are being retired in May 2027; agent-built custom visuals are the replacement.

Three of his stated preferences shape the design:

1. **CLI first, then API, then UI** (episodes 571, 572, 575).
2. **Bring your own agent.** The studio holds no AI key. It hands work to the coding agent the user already pays for.
3. **Shapes as code, not screenshots.** The sketch is saved as structured data.

## 2. The flow

Four screens.

1. **Start.** Three ways in: sketch on a blank canvas, describe in words, or upload an image. The last two go through the Ask panel (section 8). The wells are declared here (for example Date, Value, Series), each with the sample fields that fill it in the preview. An agent may change them to fit what is asked.
2. **Did you mean this?** Two or three candidate layouts rendered live on dummy data, each with a one-line reason. Pick one. (The sketch path skips this screen, because the sketch already is the layout.)
3. **Refine.** An editable canvas beside a properties panel. Drag and resize regions, change a chart type, rebind fields, toggle interactions. The Ask panel takes changes in words. An Edit/Test switch turns the canvas into the pretend report (section 7). Every accepted change is a saved version with undo.
4. **Build and test.** Validate, package, and open the real test report (section 9). Download the `.pbiviz`.

The sketch path works with no AI at all. Describe, upload and "ask for a change" need an agent (section 8).

## 3. Architecture

```
                  +------------------- studio (browser) -------------------+
                  |  Start | Candidates | Refine canvas | Test | Build     |
                  +---------------------------+----------------------------+
                                              | HTTP + WebSocket
                  +---------------------------v----------------------------+
                  |               local server (Node)                      |
                  |  ProjectStore   AgentBridge   Builder   TestPublisher  |
                  +------+--------------+------------+-------------+-------+
                         |              |            |             |
                  project folder   your agent   pbiviz tools   Power BI Desktop
                                    (CLI)                      and Fabric REST
```

One idea holds it together: **the kernel**. The kernel is the code that draws a layout spec. The exact same kernel runs in the studio preview and inside the packaged visual. Two thin adapters feed it:

- `PreviewAdapter` builds its inputs from dummy data and a fake Power BI host.
- `PowerBIAdapter` builds the same inputs from the real Power BI visual API.

So what you approve in the studio is what ships.

### Packages (TypeScript monorepo, npm workspaces)

| Package | Responsibility | May depend on |
|---|---|---|
| `packages/spec` | Layout spec types, JSON Schema, validation | nothing |
| `packages/kernel` | Draws a spec into a DOM element given a context (section 6) | `spec`, Vega, Vega-Lite, D3 |
| `packages/dummy-data` | Seeded sample data from a field list | `spec` |
| `packages/fake-host` | Pretend Power BI host and the pretend report | `kernel`, `dummy-data` |
| `packages/visual-template` | The pbiviz project template with `PowerBIAdapter` | `kernel` |
| `packages/builder` | Spec to project to `.pbiviz`; validation gates | `spec`, `visual-template` |
| `packages/agent-bridge` | Task folders, running the agent command, validating results | `spec` |
| `packages/test-publisher` | Generates the test project; Desktop and Fabric paths | `spec`, `dummy-data` |
| `packages/store` | `ProjectStore` interface and `LocalFolderStore` | `spec` |
| `apps/server` | Local Node server wiring the above | all packages |
| `apps/studio` | React + Vite + Fluent UI v9 front end | `spec`, `kernel`, `fake-host` |
| `apps/cli` | The `visual-forge` command | `apps/server` internals |

## 4. The project folder

One visual is one self-contained folder. This is deliberate: it maps one-to-one onto a Fabric item later (section 12).

```
my-visual/
  forge.json              # name, GUID, version, author
  spec.json               # the current layout spec
  history/0001.spec.json  # every accepted version
  candidates/             # the latest proposals from the agent
  inputs/                 # description.txt, upload.png, sketch.json
  regions/                # optional hand- or agent-written region modules
  data/sample.csv         # optional user-supplied sample data
  dist/my-visual.pbiviz   # build output
  test/                   # generated test project (section 9)
  .forge/                 # task folders and caches; git-ignored
```

All reads and writes go through `ProjectStore`. Nothing else touches disk. `LocalFolderStore` is the only implementation in version 1.

### Going on with a visual

`spec.json` is written when a project is created and on every change, so any project can be opened again by the studio, the command line or an agent.

- **Home screen:** Recent lists the projects in `~/Visual Forge` and every project the studio or the command line opened or created elsewhere, the last one touched first. `~/.visual-forge/recent.json` holds the paths. Browse opens any folder.
- **As it was left:** `.forge/draft.json` keeps what is not in the layout yet: the sketch, a changed field list and the screen. `.forge/chat.json` keeps the conversation.
- **Whatever is there:** a folder with only a `spec.json` becomes a project. When `spec.json` is missing or cannot be read, the last good version from `history/` comes back and the broken text is kept as `spec.broken.json`. The studio says so.

## 5. The layout spec

The layout spec is the contract between the person, the agent, the preview and the build. It is JSON, validated by a published JSON Schema (`packages/spec/layout-spec.v1.schema.json`).

### Shape

```json
{
  "specVersion": 1,
  "name": "Range slicer line",
  "description": "A line chart whose brush filters the rest of the report.",
  "canvas": { "width": 640, "height": 360 },
  "fields": [
    { "id": "date",   "displayName": "Date",   "kind": "category", "type": "date",   "sample": [{ "displayName": "Order date" }] },
    { "id": "value",  "displayName": "Value",  "kind": "measure",  "type": "number", "sample": [{ "displayName": "Sales" }] },
    { "id": "series", "displayName": "Series", "kind": "category", "type": "text", "optional": true, "sample": [{ "displayName": "Segment" }] }
  ],
  "regions": [
    {
      "id": "title", "type": "text",
      "box": { "x": 0, "y": 0, "w": 0.7, "h": 0.14 },
      "text": "{{field:value}} over time",
      "style": { "role": "title" }
    },
    {
      "id": "total", "type": "kpi",
      "box": { "x": 0.7, "y": 0, "w": 0.3, "h": 0.14 },
      "value": { "field": "value", "aggregate": "sum" },
      "label": "Total"
    },
    {
      "id": "main", "type": "chart",
      "box": { "x": 0, "y": 0.14, "w": 1, "h": 0.86 },
      "chart": {
        "mark": "line",
        "encoding": {
          "x": { "field": "date" },
          "y": { "field": "value" },
          "color": { "field": "series" }
        },
        "interactions": {
          "select": "point",
          "brush": { "axis": "x", "asFilter": true }
        }
      }
    }
  ],
  "settings": [
    { "id": "showTitle", "type": "toggle",   "label": "Title",      "default": true, "appliesTo": "title" },
    { "id": "accent",    "type": "color",    "label": "Accent",     "default": { "theme": "accent1" } },
    { "id": "labelSize", "type": "fontSize", "label": "Label size", "default": 11 }
  ]
}
```

### Rules

- **Boxes are relative.** `x`, `y`, `w`, `h` are fractions of the canvas from 0 to 1, so the visual scales to any viewport. `canvas` is only the design size.
- **Region types:** `chart`, `text`, `kpi`, `shape` (rect, line, ellipse), and `custom` (section 6).
- **Chart regions** use a small chart object: `mark` (bar, column, lollipop, line, area, point, arc), `encoding` (x, y, color, size, label, tooltip), and `interactions`. The kernel compiles it to Vega-Lite. A region may instead carry a full `vegaLite` object, which the kernel uses as-is after injecting data, size and theme.
- **Fields are wells.** Each entry of `fields` is one well: a place in Power BI where the report author drops fields. `kind` is `category` or `measure`. A visual has one to three category wells and one to eight measure wells.
  - **The name is the well's job.** `displayName` is what Power BI shows on the well: Category, X axis, Values, Measures, Legend, Details. It is never the name of sample data such as "Week" or "Sales".
  - **`accepts` says how many fields it takes.** `one` (the default) is a single field. `many` is several side by side, such as the measures of a correlation plot. `hierarchy` is levels to drill through, for one category well per visual. `max` caps a `many` or `hierarchy` well (default 8 measures, 5 categories).
  - **`sample` holds the test fields.** They fill the well in the preview and the test report, and are the only place sample names live. A `many` or `hierarchy` well needs at least two. Names are unique across the visual, because each is a column of the test model. Without `sample`, a well of one gets one field named after itself, which is how specs from before wells still read.
  - **Row keys.** A well of one is one value per row under its id. A well that takes several has one value per field, under `measures_1`, `measures_2` and so on, in the order the fields sit in the well.
- **`dataMapping`** is `table` or `categorical`. Left out, it is `categorical` when a well is a hierarchy and `table` otherwise (section 16 says why). A visual may ask for `categorical` without a hierarchy. It is never forced on every visual.
- **Colours come from the theme.** A colour is `{ "theme": "accent1" }` (or foreground, background, and so on) unless a hex value is given explicitly. Fonts and sizes come from settings.
- **Settings** become the format pane. Types: toggle, color, fontSize, number, text, choice.
- **KPI regions** aggregate over the rows the visual receives (sum, avg, min, max, first, last). That is wrong for non-additive measures, and the studio says so next to the control.

`examples/range-slicer-line.spec.json` in the repo is this example. Milestone 1 adds two more: a KPI card with a sparkline, and a bar chart with a target marker. Two more came with wells: `measures-lines` (one well of several measures) and `drill-columns` (a hierarchy).

## 6. The kernel

```ts
render(container: HTMLElement, spec: LayoutSpec, ctx: KernelContext): void
```

`KernelContext` is the only thing the kernel knows about its surroundings:

| Member | Meaning |
|---|---|
| `rows` | Flat array of records keyed by field id, each with a hidden `__row` index |
| `fields` | The bound fields with display names and formats, one for each field dropped in a well. In a well that takes several, `well` is the well's id and `id` is the row key |
| `wells` | The same fields by well id, in the order they sit in the well. The kernel fills it in. A hierarchy well lists the levels on show |
| `viewport` | Width and height in pixels |
| `theme` | Palette, foreground, background, font, high-contrast flag |
| `settings` | Current values of the spec's settings |
| `select(rowIndexes, multi)` / `clearSelection()` | Tell the host which rows the user selected |
| `applyRangeFilter(fieldId, min, max)` / `clearFilter(fieldId)` | Filter the rest of the report (the brush) |
| `showTooltip(rowIndex, x, y)` / `hideTooltip()` | Tooltips |
| `showContextMenu(rowIndex, x, y)` | Right-click menu |
| `signalRendered()` | Tell the host rendering finished |
| `ranges` (optional) | Range filters in force, so a brush survives a redraw, a bookmark or a saved report |
| `selected` (optional) | Selected rows, when the host keeps them. Custom regions always get the rows picked in this visual |

`showTooltip` also takes the mark's own values, because a mark can sum several rows. `showContextMenu` takes `null` for empty space.

Behaviour:

- Each region gets an absolutely positioned child element sized from its box.
- Chart regions render with Vega-Lite in interpreter mode (no dynamic code evaluation), so the visual runs inside Power BI's sandbox.
- `interactions.select` wires mark clicks to `ctx.select`. `interactions.brush.asFilter` wires the brush extent to `ctx.applyRangeFilter`.
- The kernel does not redraw between pointer down and pointer up. Power BI updates a visual the moment it gets focus, and a redraw then would break the click or the drag.
- Rows that share every category a chart shows are summed into one mark. A channel's `aggregate` changes that.
- With no rows, the kernel draws a landing state listing the wells to fill.
- A region names a well by its id. For a well that takes several fields the kernel adds one value under that id to every row: the levels of a category joined ("Equipment / Bikes"), or the first measure. So a text, a KPI or a hand-written Vega-Lite spec works whatever the user dropped.
- A chart object draws a well of several measures as one series for each, named after the fields. Lines overlap and bars stand side by side, because different measures do not add up. `stack: true` stacks them.
- Drill needs nothing from the kernel. After a drill the host sends other rows and other fields, and the visual is drawn again.
- Region errors are caught per region and drawn as a small message in that region's box. One bad region never blanks the visual.

### Custom regions (the escape hatch)

A region of type `custom` names a module in `regions/`:

```ts
export function render(el: HTMLElement, region: Region, ctx: KernelContext): void
```

It may use D3 and the context, nothing else. No network calls, no `eval`, no access outside its element. The builder lints for this (section 10). This is how anything the chart object cannot express gets built, and it is what an agent writes when asked for something unusual.

### `PowerBIAdapter` (in the visual template)

- **Data:** one data view mapping, `table` or `categorical` (section 5). Capabilities declare one data role per well, under the well's name, with `max: 1` for a well of one. A hierarchy well is listed under `drilldown`, which gives the visual Power BI's drill buttons. Either mapping is read into the same flat rows, in `src/data.ts` of the template, so the kernel has one way in.
- **Selection:** selection IDs are built per table row, or from every category column of a categorical row, and `ctx.select` calls the selection manager. With a hierarchy in drill mode, Power BI takes that selection as "drill into this item". The right-click menu is told which well drills. In a visual with a filtering brush, clicks go through the filter API instead (see section 16). Because the table mapping does not support incoming highlights, selections made in other visuals arrive as filtered rows, which is the behaviour the pretend report copies.
- **Brush filter:** `ctx.applyRangeFilter` applies an advanced filter on the bound column through the host's filter API. The filter property is declared only when the spec needs it.
- **Format pane:** a formatting model generated from `settings`.
- **Theme:** colours from the host colour palette, including high-contrast mode.
- **Also wired:** tooltips, context menu, rendering started and finished events.

## 7. Preview and the pretend report

`packages/fake-host` gives the kernel a `PreviewAdapter` and a page that behaves like a small report:

- The visual under test, in a resizable frame.
- A plain bar chart by the first category field, and a list slicer, on the same dummy data.
- Clicking a mark in the visual filters the companions. Clicking a companion or the slicer filters the rows the visual receives. The brush filters the companions by range.
- A mock format pane generated from `settings`.
- Switches for light theme, dark theme and high contrast, and an "empty data" switch to check the landing state.
- For a visual with a hierarchy, the four drill buttons of Power BI, with the same names: drill up, drill mode, go to the next level, expand all down one level. The visual gets the rows summed to the levels on show, and the fields of those levels. In drill mode a click on a data point drills into that item, and the companions are filtered to it.

The preview runs inside a sandboxed iframe with scripts allowed and same-origin access denied, which mirrors how Power BI isolates visuals and contains agent-written region code.

**Dummy data** comes from `packages/dummy-data`: seeded and deterministic, one column per sample field, shaped by its type and name (dates become a daily or monthly sequence, text becomes a short category list, numbers become a seeded random walk). Every measure is a number. The levels of a hierarchy nest: each product sits in one product category, each month in one quarter. A user can drop a CSV at `data/sample.csv` instead, with a header per sample field.

## 8. The agent bridge

The studio never calls a model API. It runs the user's own agent as a command.

### How a task runs

1. The server writes a task folder `.forge/tasks/<id>/` containing `task.md` (what to do and where to write the answer), the inputs (description text, sketch JSON, or the uploaded image), the JSON Schema, and the example specs.
2. It runs the configured command in the project folder with a one-line prompt pointing at `task.md`.
3. The agent writes its answer as files: `candidates/*.spec.json` for proposals, `spec.json` for a revision, `regions/*.ts` for a custom region.
4. The server validates every file against the schema and the rules in section 10. On failure it runs the agent once more with the validation errors attached. A second failure is shown to the user with the errors.

### Tasks

| Task | Input | Output |
|---|---|---|
| `propose` | description, image, or rough sketch, plus the wells the user has now | Two or three candidate specs, each with a one-line `rationale`. A proposal keeps the wells when they fit and defines its own when the visual needs others |
| `revise` | current spec, the user's canvas edits, an instruction in words | A new spec |
| `custom-region` | spec, region id, an instruction | A module in `regions/` and an updated spec |
| `questions` | a picture of the visual, the spec, what was moved | Three to five questions with answers to choose from |
| `review` | a picture of the visual in four views, the spec | A reply with problems and offered fixes |
| `ask` | a message, plus what the studio knows (below) | A reply, and at most one of: a new spec, or two or three candidates |

### The Ask panel

One conversation, on every screen, through the `ask` task. The studio uses only this task, `questions` and `review`; `propose`, `revise` and `custom-region` stay for the command line.

- **What the agent gets:** the screen, the message, the last 12 turns, the fields, the selected region, the sketch or picture, the proposals on screen, the layout's problems, and the error when the user pressed "Ask for help".
- **What it answers with:** `forge-reply.json` holds the text, short answers to offer with a question, and a button to offer (the test report, or Build and test). The studio moves nothing forward by itself. The file sits in the project folder for the length of the task.
- **What it may change:** on Start and "Did you mean this?" only `candidates/`. Later, `spec.json` or `candidates/`, and new files in `regions/`. It may not overwrite a region module, so undo always works.
- **Chart guides:** `references/charts/` has one file for each of 14 kinds of chart. It says when to use the chart and when not, gives its standards, and holds one complete spec. The tests take the spec from that same file, then validate it, draw it at two sizes and click it, so the advice and the chart cannot drift apart. `chart-standards.md` holds the rules they share and names the sources. When a message names a chart, also with a typo, the bridge puts that guide first.
- **Guides:** `skills/visual-forge/references/` has one short guide per topic: understanding the request, choosing a chart, editing the layout, clicks and filters, custom drawing, fixing Power BI problems. The bridge names the ones for the moment and lists the rest. They are plain files, so every agent can read them, and the skill uses the same ones.
- **Memory:** `.forge/chat.json`, at most 100 entries.

### Refining by hand, and with questions

- **Refine from my moves** is an `ask` with two extra inputs: a picture of the visual, and what the user moved or resized, from where to where. Moves count from the last version made for the user (by the agent, from a proposal or from the sketch), along the undo steps. `.forge/settled.json` holds those versions. The bridge rejects an answer that moves those things more than 0.15 of the canvas or changes their size by about half, and asks once more with the boxes the user chose.
- **Refine with questions** runs the `questions` task. It returns three to five questions with two to four answers each and changes nothing. The studio shows them one at a time. The answers go to the `ask` task in one message, so the whole round takes two agent runs and no waiting in between.

### The reviewer

**Check how it looks** runs the `review` task. It changes nothing.

- **The picture:** `packages/fake-host/src/snapshot.ts` opens the same sandboxed preview frame in the Edge or Chrome that is already installed, without a window and without network. One sheet shows the visual as designed, at half size, in a dark report and in high contrast. `visual-forge picture` saves it without an agent.
- **Fresh eyes:** the agent gets the picture, the layout and the guide `reviewing-the-look.md`. It does not get the conversation, so it judges what is there and not what was meant.
- **The answer:** a verdict, up to four problems, and fixes to press. A pressed fix goes to the `ask` task as the next message.

Left for later: suggestion cards that need no AI, and a guide for replacing R and Python visuals.

### Configuration

`forge.config.json` in the user's home folder or the project:

```json
{ "agent": { "preset": "claude-code" } }
```

Presets ship for Claude Code (`claude-code`), Codex (`codex`) and GitHub Copilot (`copilot`). `none` turns the AI steps off. Any other agent works through a custom command, which applies when no preset is set:

```json
{ "agent": { "command": "my-agent run --prompt {prompt}" } }
```

Optional next to `preset`:

- `signIn`: `subscription` (default) uses the account the agent itself is signed in to, and hides the keys and tokens that would override it (`ANTHROPIC_API_KEY`, `CODEX_API_KEY`, `GH_TOKEN` and the like). `api-key` lets them through. No key is ever stored here.
- `model`: passed to the agent.

`timeoutMinutes` (default 10) and `unsetEnv` (more variables to hide) work with a preset or a command.

The studio's Settings screen and `visual-forge agent` edit the home folder's file, show what is installed and signed in, and can check an agent by having it write one small file. That check is the only sure one: an agent can be signed in and still be refused a model or blocked by a company policy.

A project can come from someone else. So its own `forge.config.json` may pick a preset, but one with a `command`, or one that asks for an API key, is refused. Those only count in the home folder's file. `VISUAL_FORGE_TRUST_PROJECTS=1` lifts this, for tests.

With no agent configured, the Ask panel says so and links to Settings, and the sketch path still works end to end.

### The skill

`skills/visual-forge/SKILL.md` teaches an agent the layout spec, the rules, the commands and the build loop, so an agent can use Visual Forge directly from a chat without the studio. This is the "custom visual coder skill" Mike asked for.

## 9. Testing in a real report

Every build produces two packages from the same code:

- `dist/<name>.pbiviz`, with the visual's own GUID. This is the deliverable.
- A **slot build** with one fixed GUID that never changes, used only for testing.

The whole test project is generated. No template and no manual step is needed: the report format lets a report register a private custom visual as a `CustomVisual` resource package, and Power BI Desktop loads it from the report's `CustomVisuals` folder.

For each test, the publisher generates `test/` in the project folder:

1. A semantic model (TMDL) with one table whose rows are the dummy data, defined inline. It has one column per sample field, under the sample's name.
2. A report (PBIR) with three visuals: the slot visual with every well filled by its sample fields, a core bar chart, and a core slicer. A hierarchy starts at its top level, as it does when a user fills the well.
3. The slot build, unpacked into `CustomVisuals/<slot GUID>/` and registered in `report.json`.

Two ways to open it:

| Path | Command | What happens |
|---|---|---|
| Desktop | `visual-forge test --desktop` | Opens the generated project in Power BI Desktop |
| Service | `visual-forge test --service --workspace <id>` | Publishes model and report to a Fabric workspace through the REST API, refreshes the model, and embeds the report in the studio's Build screen |

Desktop opens the project with empty tables. Press **Refresh now** once to load the sample rows.

**Prerequisite:** the tenant setting that allows visuals created with the Power BI SDK must be enabled for the user. `visual-forge doctor` says so if a test fails for that reason.

## 10. Build pipeline and validation gates

`visual-forge build` runs these in order and stops at the first failure:

1. **Schema:** `spec.json` validates against the JSON Schema.
2. **Bindings:** every field a region uses exists; every required field is used at least once.
3. **Layout:** every box lies inside the canvas; no region has zero size.
4. **Settings:** every setting referenced exists; every setting has a default.
5. **Custom code lint:** modules in `regions/` contain no network calls, no dynamic evaluation, and no imports beyond D3 and the kernel types.
6. **Generate:** fill the visual template: metadata from `forge.json`, capabilities (data roles, table mapping, format objects) from the spec, the spec itself embedded as a module.
7. **Package:** run Microsoft's `pbiviz package` in a persistent build workspace whose dependencies are installed once, so later builds only swap generated files.
8. **Verify:** the output file exists, opens as an archive, and its metadata GUID and name match `forge.json`.

Packaging sits behind a `Packager` interface. `PbivizCliPackager` is the only implementation in version 1 (section 12 explains why the interface exists).

## 11. Command line

One entry point, `visual-forge`. Every command accepts `--json`.

| Command | Does |
|---|---|
| `visual-forge app [folder]` | Opens the studio on its home screen (section 4). New visuals go in the folder (default `~/Visual Forge`). Runs in its own window and stops when that closes |
| `visual-forge studio [dir]` | Starts the local server and opens the studio |
| `visual-forge recent` | Lists the visuals worked on lately, wherever they are |
| `visual-forge new <name> [--fields "Date:date,Value:number"]` | Creates a project folder. `Measures:number:many` is a well of several fields, `Category:text:hierarchy` one to drill through |
| `visual-forge propose --describe "<text>" \| --image <file> \| --sketch <file>` | Runs the `propose` task |
| `visual-forge accept <n>` | Makes proposal n the current spec |
| `visual-forge ask "<message>" [--step <screen>] [--image <file>]` | Runs the `ask` task, as the Ask panel does |
| `visual-forge picture [file.png]` | Saves a picture of the visual in four views. Needs no agent |
| `visual-forge refine` | Finishes the layout from what was moved by hand |
| `visual-forge questions` | Runs the `questions` task |
| `visual-forge review` | Runs the `review` task |
| `visual-forge revise "<instruction>"` | Runs the `revise` task on the current spec |
| `visual-forge region <id> "<instruction>"` | Runs the `custom-region` task |
| `visual-forge validate` | Runs gates 1 to 5 |
| `visual-forge build` | Runs the whole pipeline |
| `visual-forge test --desktop \| --service --workspace <id>` | Section 9 |
| `visual-forge agent [id] [--sign-in subscription\|api-key] [--model <name>] [--check]` | Chooses the agent for the AI steps, or shows what is there |
| `visual-forge doctor` | Checks Node, pbiviz tools, agent command, Desktop, Fabric sign-in, tenant setting |

Fabric sign-in for the service path uses the Azure CLI's signed-in user by default, or a service principal from environment variables for publishing only. Embedding the report in the studio needs a user token.

### Installing

`npm run install-app` (Windows, no administrator rights) puts a copy of the app in `%LOCALAPPDATA%\Programs\Visual Forge`, links the `visual-forge` command through npm's global folder, and adds a Start menu app that runs `visual-forge app`. `npm run uninstall-app` takes all three away and keeps the visuals.

It is an installer and not a plain `npm install -g`, because Node does not run TypeScript from inside `node_modules`. The copy carries its own Node, so changing the Node version does not break the Start menu app.

## 12. The workload path (after Monday)

The local studio is built so it can become a Fabric workload: a hosted web app that Fabric loads in a frame, signs the user in to, and lets contribute its own item type.

### What the workload would look like

A **Custom visual** item you can create in any workspace. Opening it shows the studio canvas inside Fabric. Its layout, region code, history and built `.pbiviz` are stored with the item in OneLake. The test model and report are created beside it in the same workspace. The item follows workspace permissions and can be created and edited through the Fabric API.

### What carries over and what changes

| Piece | Local studio | Workload |
|---|---|---|
| Studio screens | `apps/studio` | Same app, hosted, wrapped by the workload manifest |
| Storage | `LocalFolderStore` | A new `FabricItemStore` behind the same `ProjectStore` interface |
| Kernel, preview, pretend report | Browser | Unchanged |
| Packaging | `PbivizCliPackager` (Node) | A new `BrowserPackager` or a small build service behind the same `Packager` interface |
| AI | Runs a local agent command | Cannot run local commands. Either a model endpoint the user connects, or outside agents writing the spec into the item through the Fabric item API |
| Real report test | Fabric REST with the user's sign-in | Same calls with the token Fabric provides |

### Five rules the local build follows now, so this stays cheap

1. Only `ProjectStore` touches storage.
2. One visual is one self-contained folder.
3. Packaging sits behind `Packager`, and the generated code stays simple enough to bundle in a browser.
4. The agent sits behind `AgentBridge`; the studio UI only knows "run task, get result".
5. The studio uses Fabric's design system (Fluent UI v9).

### Not decided yet

Hosting, the Entra app registration, the manifest, and whether to publish beyond one tenant. Those belong in a separate spec once the local version is in use.

## 13. Error handling

| Situation | Behaviour |
|---|---|
| Agent command missing or fails to start | The task fails with the command and its error output shown; the sketch path keeps working |
| Agent returns an invalid spec | One automatic retry with the validation errors; then show the errors |
| Agent writes outside its allowed outputs | The files are ignored and listed in a warning |
| A region throws while drawing | That region shows a small error; the rest renders |
| `pbiviz package` fails | Show its output and which generated file it points at |
| First build with no dependencies installed | `build` installs them into the build workspace and says it is doing so |
| Test publish rejected by the service | Fall back to the Desktop path and say why |
| No Power BI Desktop found | The Desktop test is disabled with a hint; service test still offered |
| User edits `spec.json` by hand while the studio is open | The studio reloads it and adds a history entry |

## 14. Testing

- **Unit tests:** schema validation (valid and invalid fixtures), chart object to Vega-Lite compilation, the dummy data generator (same seed, same data), each validation gate, capabilities generation from a spec.
- **Kernel tests** in a headless browser: each example spec renders; a click calls `ctx.select` with the right rows; a brush calls `ctx.applyRangeFilter` with the right range; empty rows draw the landing state; a throwing custom region is contained.
- **Agent bridge tests** with a fake agent command that writes canned files: valid output accepted; invalid output triggers exactly one retry; stray files ignored.
- **Build smoke test:** each example spec builds to a `.pbiviz` that passes gate 8.
- **Manual acceptance** (scripted in `tests/desktop-acceptance.ts`): the range-slicer example, built and loaded through the Desktop test path, draws, cross-filters a core chart when a point is clicked, and filters it by range when brushed.

## 15. Scope and build order

Each milestone is usable without the next.

| Milestone | Contents | Needed for Monday |
|---|---|---|
| 1. Spec and kernel | `spec`, `kernel`, `dummy-data`, three example specs, a bare preview page | Yes |
| 2. Builder | Template, `PowerBIAdapter`, gates, `validate`, `build`; an example loads by hand in Power BI Desktop | Yes |
| 3. Pretend report | `fake-host`, companions, theme and empty-data switches, mock format pane | Yes |
| 4. Studio | Start (sketch), Refine, Test, Build screens; history and undo. No AI | Yes |
| 5. Agent bridge and skill | `propose`, `revise`, the Candidates screen, describe and upload inputs, `SKILL.md` | Yes |
| 6. Real report test | Generated test project, Desktop path, then service path with embedding | Target |
| 7. Custom regions | `custom-region` task, lint, sandbox checks | Target |

**Out of scope for version 1:** the workload itself, a shared gallery, publishing to the organisational visual store or AppSource, certification, converting R or Python visuals, animation, matrix data, more than one hierarchy in a visual, mobile layouts.

## 16. Technical checks to run before or during the build

Unknowns, each with a fallback. Results are from 2026-12-16, with Power BI Desktop 2.159 and pbiviz tools 7.2.2.

| Check | Result | Fallback if it fails |
|---|---|---|
| Vega-Lite in interpreter mode runs inside the Power BI visual sandbox at acceptable size and speed | **Passed.** Draws in Desktop. A package is about 280 KB. Tests run it with `eval` blocked | Render the basic marks with D3 inside the kernel and drop the `vegaLite` passthrough |
| Selection IDs built from table rows cross-filter other visuals | **Passed, with a catch.** See the note below | Switch the adapter to a categorical mapping |
| The host filter API accepts a range filter from a table-mapped visual | **Passed** in Desktop, on a date column | Make the brush select rows instead of filtering |
| Replacing the registered slot visual's files in a project works in Desktop for a visual with different data roles | **Passed, and simpler than planned.** The whole project is generated, so nothing is replaced | Regenerate the template test project per visual with a scripted Desktop step |
| The service accepts the swapped report through the REST API and renders the visual | **Passed.** Created and then updated in a Fabric workspace, in about 30 seconds. Clicks and brushes filter the core chart | Desktop path only |
| A user token from the Azure CLI can embed a report in the local studio | **Passed.** The studio also links to the report | Open the report in a new browser tab instead of embedding |
| A semantic model with inline rows refreshes through the API without credentials | **Passed** in Desktop and in the service | Ship the dummy data as a calculated table |
| `pbiviz package` build time with a shared dependency folder (target: under 30 seconds after the first build) | **Passed.** 5 to 9 seconds. The first build took about 20 to 25 | Accept slower builds; show progress |
| Headless command lines for each agent preset | **Claude Code passed** for `propose` (text and image) and `custom-region`. **Codex passed** for `propose` with `model` set (the model in the local Codex settings was refused for a ChatGPT account). **GitHub Copilot not confirmed:** it starts and is signed in, but the account's Copilot policy denies the CLI | Document the custom command form for that agent |
| The installed Edge can take a picture of the visual in the background | **Passed.** About a second. Sandboxed frames must share the page's process (`IsolateSandboxedIframes` off), or views are missing from the picture | Say that a picture needs Edge or Chrome |
| A `.pbiviz` assembled in the browser loads in Power BI (needed only for the workload) | Not run | Use a build service for the workload |
| A table-mapped visual can drill a hierarchy (2026-12-22, with throwaway probe visuals: one well held Category, Product and Region, another held two measures) | **Passed in part, so the fallback is in use.** With `drilldown` on the well, Desktop shows the drill buttons. Next level, expand and drill up change the table's columns and rows as expected. Drilling into one clicked item (drill mode, or Drill down in the right-click menu) did nothing in two tries with table row identities. With a categorical mapping both worked. A well without `drilldown` gets all its fields as columns, one row per combination | Use a categorical mapping for a visual with a hierarchy well |
| A generated visual with a hierarchy well drills in Desktop (2026-12-23, `examples/drill-columns` through the Desktop test path) | **Passed.** The landing state lists the wells by name. The four drill buttons show. Next level, expand, drill up and a click in drill mode each give the rows of that level, and a plain click cross-filters the core chart. After a drill into one item Power BI still sends the level above, the same in every row, so the kernel leaves it out of the name. The script's first press of Expand after selecting the visual did not register, in both runs, and the second did | Table mapping with whole-level drill only |
| One well takes several measures in Desktop (2026-12-23, `examples/measures-lines`, and a correlation plot with six measures in one well) | **Passed.** Each measure arrives as its own column, in the order of the well, under the name of the field that was dropped. No drill buttons show | One well per measure, as before |

**The catch with selections.** Power BI ignores every selection from a visual that declares a `general.filter` property, and the brush needs that property. A categorical mapping would not change this. So the builder declares the property only when a chart has a filtering brush (or a custom region calls `applyRangeFilter`), and in those visuals the adapter sends clicks through the filter API too, as a tuple filter beside the range. Such a click filters other visuals where a selection would highlight them, and it is saved with the report, like a slicer.

## 17. Decisions already made

| Decision | Chosen | Why |
|---|---|---|
| Where it runs | Local studio first; workload later | Fastest route to something working by Monday; Tommy also wants the workload explored in parallel |
| AI | The user's own agent, run as a command | No key to store; matches Mike's bring-your-own-agent stance |
| Chart rendering | Vega-Lite inside free-form regions | Agents write it well, Microsoft is moving the same way, and it avoids inventing a chart grammar |
| Unusual visuals | Custom region modules in D3 | Keeps the common path declarative without capping what can be built |
| Preview fidelity | One kernel shared by preview and package | What you approve is what ships |
| Data shape | Flat rows, from a table mapping, or from a categorical one when a well is a hierarchy | Flat rows are simple for people and agents; incoming selections arrive as filters. Only the categorical mapping drills into one clicked item |
| Field wells | A well has its own name, takes one field, several or a hierarchy, and carries its sample fields | A report author must see what a well is for, not the name of test data. One well of several measures replaces "Measure 1" to "Measure 8" |
| Real report test | A generated project with a fixed-GUID slot visual | Desktop loads a registered private visual from the project files, so no template is needed |
| Sketch storage | Structured JSON, never a screenshot | Mike's stated preference, and cheaper for agents to read |
| Name | Power BI Visual Forge | Tommy's choice |
