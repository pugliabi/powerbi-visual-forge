# Getting started

This guide takes you from nothing to a custom visual in your own Power BI report. You do not need to write code. For the two-minute version, see the [README](../README.md#quickstart).

## What you need

- **Windows.** The installer and Power BI Desktop are for Windows only.
- **Node.js 22.18 or newer.** Run `node --version` in a terminal to see what you have.
- **An internet connection** for the install and for your first build. Both download packages with `npm`, which comes with Node.
- **Microsoft Edge or Google Chrome** if you want the assistant to look at a picture of your visual. Edge also gives the app a window of its own.

These are optional:

| You want to | You also need |
|---|---|
| Describe a visual in words, or show a picture of one | A coding agent: Claude Code, Codex or GitHub Copilot |
| Test in a real report on this computer | Power BI Desktop |
| Test in a workspace | The Azure CLI, signed in, and the Contributor role or higher in that workspace |

Sketching, refining, the pretend report and building all work without an agent.

## Install the app

Open a terminal in the Visual Forge folder and run:

```
npm run install-app
```

You do not need administrator rights. The installer builds the studio, copies it to a folder of its own, adds the `visual-forge` command and adds **Visual Forge** to the Start menu. When it is done it says `Installed. Open "Visual Forge" from the Start menu, or run: visual-forge --help`.

Check that everything is in place. Open a new terminal, in any folder, and run:

```
visual-forge doctor
```

Lines marked `ok` are fine. `MISSING` needs fixing. `note` is something only some features need, so you can leave it until you want that feature.

### What lands where

| Place | What it is |
|---|---|
| `%LOCALAPPDATA%\Programs\Visual Forge` | The app, with its own copy of Node |
| Start menu, **Visual Forge** | The shortcut that opens the app |
| npm's global folder | The `visual-forge` command |
| `Visual Forge` in your home folder | Visuals you make in the app |
| `.visual-forge` in your home folder | Microsoft's visual tools, added by the first build, and the list of recent visuals |
| `forge.config.json` in your home folder | Your agent choice, once you save one |

The app is a copy. You can move or delete the folder you installed from. Keep it if you want to update later. [Configuration](./configuration.md) describes each of these files.

### Update

1. Get the newer version of the Visual Forge folder.
2. Close the app window and wait ten seconds.
3. Run `npm run install-app` in the folder again.

Your visuals and settings stay as they are. If the install fails after it has moved the old version aside, it puts the old version back.

### Uninstall

Close the app, then run this in the Visual Forge folder:

```
npm run uninstall-app
```

This removes the app, the command and the Start menu shortcut. It keeps your visuals. It also leaves `.visual-forge` and `forge.config.json` in your home folder. Delete those two by hand if you want nothing left.

## Open it for the first time

Open **Visual Forge** from the Start menu. It opens in a window of its own when you have Edge, and in your normal browser when you do not.

![The home screen, with a box to name a new visual and a list of recent ones](./images/home.png)

- **Create** makes a new visual. Type a name first, such as "Sales by region".
- **Recent** lists the visuals you or your agent worked on, wherever they are. It is empty the first time.
- **Browse** opens a visual from any folder. Folders that hold a visual come first in the list.

![The Open a visual window, with folders that hold a visual at the top](./images/browse.png)

Everything saves as you work. When you open a visual again, it is the way you left it, with the same screen, sketch and conversation.

The app stops about ten seconds after you close its window. If a build or an agent task is running, it finishes that first.

## Choose an agent

Skip this if you only want to sketch. You can come back to it at any time.

An agent does the AI steps. Visual Forge has no AI of its own and stores no key. It runs a coding agent that you install and sign in to yourself.

1. Install one of the three: Claude Code, Codex or GitHub Copilot's command line tool. Follow its maker's instructions.
2. In Visual Forge, press the gear (**Settings**).
3. Under **Agent for the AI steps**, pick your agent. The gray text says whether it is installed and signed in. One that is not installed cannot be picked.
4. Under **Sign in with**, leave the first option on. It uses the account you signed in to the agent with.
5. If it is not signed in, press **Sign in**. A terminal opens with the agent's own sign-in. Finish it there and in your browser, then come back.
6. Leave **Model** empty to use the agent's default.
7. Press **Check it works**. The agent gets one small task. This can take up to two minutes.
8. When it says **It works.**, press **Save**.

![The Settings window with the choice of agent, sign-in and model](./images/settings.png)

Do not skip **Check it works**. An agent can be signed in and still be refused, because of the model or a company policy. Only a real task shows that.

### Subscription or API key

| Option under **Sign in with** | What happens |
|---|---|
| **Your Claude subscription**, **Your ChatGPT account** or **Your GitHub account** | The agent uses the account you are signed in to. Visual Forge hides any API key on your computer from it, so a key you set for another tool is not charged by accident |
| The name of a key, such as **ANTHROPIC_API_KEY** | The agent can see the key that is set on your computer. The text beside it says whether one is set |

You never type a key into Visual Forge.

### What has been confirmed

| Agent | Result of our own tests |
|---|---|
| Claude Code | Wrote layouts from a description and from a picture, and made custom drawings |
| Codex | Wrote layouts once **Model** was set. The model in its own settings was refused for a ChatGPT account. Enter one your account may use |
| GitHub Copilot | Not confirmed. It started and was signed in, but the account's Copilot policy blocked it |

You can also choose from the command line. See [`visual-forge agent`](./configuration.md#visual-forge-agent).

## Make your first visual

This example is a line chart you can drag across to filter the page.

### 1. Say what data it takes

On the **Start** screen, look at **What data does it take?** A new visual starts with a date, a measure and an optional text field. Rename them, change their type, or press **Add a field**.

Each one is a field well in Power BI, under the name you give it here. Name it for its job, such as Category or Values. Choose whether it takes **One field**, **Several fields** or a **Hierarchy to drill**, and type the **sample fields** that fill it in the preview. You need one to three wells to group by and one to eight for measures.

You do not connect your data here. The preview uses made-up numbers. To use your own, see [sample data](./configuration.md#sample-data).

### 2. Sketch it, or describe it

**To sketch:** pick a shape under **Sketch it**, then drag on the canvas. Draw a line chart across most of it and a title above. Press **Use this layout**. This needs no agent, and you go straight to step 4.

**To describe:** type in the **Ask** panel on the right, then press **Send**. For example:

> A line per region that I can drag across to filter the page

You can also paste or drop a picture of a chart there. The assistant may ask a question back first. See [The assistant](./assistant.md).

### 3. Pick a layout

When you describe a visual, the assistant writes two or three layouts. They show up under **Did you mean this?** with live sample data. Press **Use this one** on the closest. You can change everything next.

![Two or three proposed layouts side by side, each with a reason and a Use this one button](./images/candidates.png)

### 4. Refine it

On the **Refine** screen:

- Drag things where you want them. Select one and pull a corner to resize it.
- Use the panel on the right to change the chart type, fields, colors and text.
- To filter the page by dragging, select the chart and tick **Drag to filter a range**. It needs a date or a number to group by on its axis.
- Press Ctrl+Z to undo. Every change is kept as a version.

![The Refine screen in Edit mode, with a chart selected on the canvas and its properties beside it](./images/refine-edit.png)

With an agent set up, you can also move a few things and press **Refine from my moves**, or press **Refine with questions**.

### 5. Try the clicks

Switch from **Edit** to **Test**. Your visual now sits in a pretend report beside a bar chart and a list. Click a mark or drag across the chart and watch the others. Turn on **No data** to see what people get before they add fields, and try the dark and high contrast themes.

### 6. Build it

Go to **Build and test** and press **Build the visual**.

![The Build and test screen after a build, with the Download .pbiviz button](./images/build.png)

The first build also downloads Microsoft's visual tools, which can take about a minute. Later builds took 5 to 9 seconds in our tests.

Then press **Download .pbiviz**. The same file is in the `dist` folder of your visual.

### 7. Test it in a real report

This step is optional, but a real report is the only real proof. Press **Open in Power BI Desktop**. A report opens with your visual, a Power BI chart and a slicer, all on the sample data.

When Desktop says the tables have no data, press **Refresh now**.

### 8. Put it in your own report

1. Open your report in Power BI Desktop.
2. In the **Visualizations** pane, press the three dots and choose to import a visual from a file.
3. Pick the `.pbiviz` file you downloaded.
4. Click its new icon to add it to the page.
5. Drag your fields into its field wells. For dates, choose the plain date column, not the date hierarchy.

To give it to someone else, send them the `.pbiviz` file. They do not need Visual Forge. Their organization must allow custom visuals from files.

To change the visual later, edit it in Visual Forge, build again and import the new file. It replaces the old one, and your field choices stay as long as you kept the same fields.

## Next steps

- [Features](./features.md): everything the studio does
- [Charts](./charts.md): the charts it knows and when to use each
- [Examples](./examples.md): finished visuals to learn from
- [Troubleshooting](./troubleshooting.md): when something goes wrong
- [FAQ](./faq.md): short answers
