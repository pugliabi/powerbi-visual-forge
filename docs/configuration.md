# Configuration

Most people only need the **Settings** screen. This page lists everything else: the settings file, environment variables, the folders Visual Forge uses, and every command.

"Home folder" means your Windows user folder, `C:\Users\<you>`. On this page it is written as `~`.

## Where settings live

| File | Applies to | Changed by |
|---|---|---|
| `~/forge.config.json` | All your visuals | **Settings**, `visual-forge agent`, or you |
| `forge.config.json` in a visual's folder | That visual only | You, by hand |

Neither file exists until it is needed. Both have the same shape:

```json
{
  "agent": {
    "preset": "claude-code",
    "signIn": "subscription"
  }
}
```

If a visual's own file has an `agent` part, that part is used **instead of** the one in your home folder. The two are not mixed, so write all the settings you need. Settings shows a warning when the open visual has its own file. **Check it works** and `visual-forge agent` always use your home folder's choice.

> **A visual cannot bring its own command.** A visual's own `forge.config.json` may pick a preset. If it holds a `command`, or asks for your API key, Visual Forge refuses it and says so. Those only count in the file in your home folder, so opening someone else's visual never runs a program of theirs. Set the environment variable `VISUAL_FORGE_TRUST_PROJECTS` to `1` to allow it, for example in your own tests.

## Agent settings

### preset

- **What it does:** picks the agent for the AI steps
- **Values:** `claude-code`, `codex`, `copilot`, or `none` to turn the AI steps off
- **Default:** not set, which also means no AI steps
- **In Settings:** **Agent for the AI steps**
- **Note:** `preset` wins over `command`

### signIn

- **What it does:** decides whether the agent may see an API key or token that is set on your computer
- **Values:** `subscription` or `api-key`
- **Default:** `subscription`
- **In Settings:** **Sign in with**
- **Note:** works with a `preset` only

With `subscription`, these variables are hidden from the agent, so it uses the account it is signed in to:

| Agent | Hidden variables | To sign in |
|---|---|---|
| `claude-code` | `ANTHROPIC_API_KEY`, `ANTHROPIC_AUTH_TOKEN` | `claude auth login` |
| `codex` | `CODEX_API_KEY` | `codex login` |
| `copilot` | `COPILOT_GITHUB_TOKEN`, `GH_TOKEN`, `GITHUB_TOKEN` | `copilot login` |

With `api-key`, they are let through. Visual Forge does not store keys. Never put one in `forge.config.json`.

### model

- **What it does:** passes a model name to the agent
- **Values:** letters, digits and `. : / - _`
- **Default:** not set, so the agent uses its own default
- **In Settings:** **Model**
- **Note:** works with a `preset` only. Use a name your account may use. The agent decides whether to accept it

### command

- **What it does:** runs any other agent, with your own command line
- **Values:** a full command that contains `{prompt}`
- **Default:** not set
- **In Settings:** shows as **Your own command** once it is in the file. You can pick it there but not edit it

```json
{ "agent": { "command": "my-agent run --prompt {prompt}" } }
```

Visual Forge puts the quotes around the prompt, so do not add them. The command runs in the visual's folder. The agent must be able to read and write files there without asking. The command applies only when `preset` is not set.

### timeoutMinutes

- **What it does:** stops an agent task that takes too long
- **Default:** `10`
- **Note:** works with a preset or a command. **Check it works** always stops after two minutes

### unsetEnv

- **What it does:** hides more environment variables from the agent
- **Values:** a list of names
- **Default:** empty

```json
{ "agent": { "preset": "claude-code", "timeoutMinutes": 20, "unsetEnv": ["MY_OTHER_KEY"] } }
```

## Beta features

`"beta": true` at the top of the `forge.config.json` in your home folder shows what is being tried out. The **Beta features** switch in Settings writes it, and the app opens again when you switch.

Beta only changes the screens. A layout made with it on is an ordinary layout: it opens, builds and works the same with it off, from the command line and for an agent. Today it gives you:

- The same controls for every chart on **Refine**: chart, fields, click and drag to filter. A chart written in Vega-Lite has them too, with the text under **Advanced**.
- The charts from the [chart guides](charts.md) in the **Chart** list, to use with no agent. One that needs more fields than the visual has says which.

## Environment variables

You do not need any of these for normal use.

| Variable | What it does |
|---|---|
| `VISUAL_FORGE_HOME` | Uses another folder in place of `~/.visual-forge`. It does not move `forge.config.json` or your visuals |
| `VISUAL_FORGE_BROWSER` | Full path of the browser that takes pictures, for when Edge or Chrome is in an unusual place |
| `PBI_DESKTOP` | Full path of `PBIDesktop.exe`, for when Power BI Desktop is in an unusual place. If the path is wrong, Visual Forge does not look anywhere else |
| `FABRIC_TENANT_ID`, `FABRIC_CLIENT_ID`, `FABRIC_CLIENT_SECRET` | Publish the test report with a service principal and not your Azure CLI sign-in. All three must be set |

With a service principal, the published report is not shown inside Visual Forge. You get a link to it.

The agents also read their own variables. `COPILOT_HOME` is the one Visual Forge uses too: it looks there to see whether Copilot is signed in.

## Files in your home folder

| Path | What it is | Safe to delete? |
|---|---|---|
| `~/Visual Forge/` | Visuals you create in the app, one folder each | No. This is your work |
| `~/Visual Forge/visual-forge-error.txt` | Written when the app could not start | Yes |
| `~/forge.config.json` | Your agent choice | Yes. You then choose again |
| `~/.visual-forge/recent.json` | The folders of up to 50 recent visuals | Yes. Visuals outside `~/Visual Forge` leave the Recent list, and their files stay |
| `~/.visual-forge/build-workspace/` | Microsoft's visual tools, shared by all builds | Yes, when no build is running. The next build downloads them again |

The app itself is in `%LOCALAPPDATA%\Programs\Visual Forge`.

Two small choices are kept in the browser and not in a file: whether the Ask panel is open, and the workspace id you last used.

## The project folder

Each visual is one folder. You can copy it, back it up, or put it in Git.

| Path | What it is |
|---|---|
| `forge.json` | Name, version, author and the visual's permanent id |
| `spec.json` | The layout: fields, regions, colors and settings |
| `history/` | Every version of the layout, so undo works |
| `candidates/` | The latest layouts the assistant proposed |
| `inputs/` | The description, picture or sketch you gave |
| `regions/` | Custom drawing code, if the visual has any |
| `data/sample.csv` | Your own sample data, if you add it |
| `dist/<name>.pbiviz` | The finished visual |
| `test/` | The generated test report |
| `forge.config.json` | Agent settings for this visual only, if you add it |
| `spec.broken.json` | A layout that could not be read, kept when the last good one was brought back |
| `.gitignore` | Leaves `.forge`, `dist` and `test` out of Git |

### forge.json

You can edit these by hand in a text editor:

| Key | What it is | Starts as |
|---|---|---|
| `displayName` | The name people see | The name you typed |
| `version` | Four numbers | `1.0.0.0`. It does not go up by itself |
| `description` | A short text | Empty |
| `supportUrl` | Where people get help | A placeholder address |
| `author` | `name` and `email` | Placeholders, unless you gave `--author` and `--email` |

Never change `guid`. Power BI uses it to recognize your visual. Change it, and reports that use the visual will not see the new version as the same one.

### Sample data

To see your visual with your own numbers, save a file as `data/sample.csv` in the project folder.

- Use one column per field. The header must match the field's name. Capital letters do not matter.
- Write dates as `2026-01-31`.
- Optional fields can be left out.

If the file cannot be used, the Refine screen says why and shows made-up numbers.

Sample data goes into the test report, and into the picture the assistant looks at. The agent can also read the file. Do not put confidential data in it unless you are fine with that.

### The .forge folder

This holds working files. Git ignores it.

| Path | What it is |
|---|---|
| `.forge/state.json` | The undo and redo steps |
| `.forge/draft.json` | What is not in the layout yet: your sketch, a changed field list and the screen you were on |
| `.forge/chat.json` | The conversation in the Ask panel, at most 100 entries |
| `.forge/settled.json` | Which versions were made for you, so **Refine from my moves** knows what you moved |
| `.forge/tasks/` | One folder for each job the agent did, with what it was given |
| `.forge/slot.pbiviz` | A copy of the last build that only the test report uses |
| `.forge/picture.png` | The last picture from `visual-forge picture` |

You can delete the whole folder while the visual is closed. You lose the conversation and an unfinished sketch. The layout and its versions stay.

## Command line

Commands that need a visual use the one in the current folder. These flags are shared:

| Flag | What it does |
|---|---|
| `--dir <folder>` | Work on another folder |
| `--json` | Print the result as JSON, for scripts and agents. Works with every command |
| `--help`, `-h` | Show the list of commands |

A command that fails ends with exit code 1. A mistyped command or flag ends with exit code 2. One exception: when `test --service` cannot publish and opens Desktop instead, the exit code is 0. With `--json` you can tell, because `ok` is `false`.

### Open the studio

| Command | What it does |
|---|---|
| `visual-forge app [folder]` | Opens the app on its home screen, as the Start menu does. New visuals go in `folder`, or in `~/Visual Forge` if you leave it out. Stops when you close the window |
| `visual-forge studio [dir]` | Opens one visual. Makes a new one if the folder is empty or does not exist. Press Ctrl+C to stop |
| `visual-forge recent` | Lists recent visuals and where they are |

Both `app` and `studio` take `--port <n>` to use a fixed port, and `--no-open` to start without opening a window. Without `--port`, they use any free one. The studio can only be reached from this computer.

When `studio` makes a new visual, it also takes `--fields`, `--author` and `--email`.

### Create a visual

```
visual-forge new "Sales by region" --fields "Date:date,Region:text,Sales:number"
```

| Flag | What it does |
|---|---|
| `--fields "<list>"` | The fields, as `Name:type`. Types are `date`, `text` and `number`. A number becomes a measure. Put `?` after the type to make a field optional. Default: `Date:date,Value:number,Series:text?` |
| `--author "<name>"` | The author's name in the package |
| `--email <address>` | The author's email in the package |
| `--dir <folder>` | Where to create it. Default: a new folder here, named after the visual |

### Work with the assistant

These need an agent, except where it says otherwise.

| Command | What it does |
|---|---|
| `visual-forge propose --describe "<text>"` | Asks for two or three layouts from a description |
| `visual-forge propose --image <file>` | The same, from a picture |
| `visual-forge propose --sketch <file>` | The same, from a sketch saved as JSON. Without an agent, the sketch becomes the layout |
| `visual-forge accept <n>` | Makes proposal `n` the layout. Needs no agent |
| `visual-forge ask "<message>"` | Talks to the assistant. Takes `--image <file>`, and `--step` with `start`, `candidates`, `refine` (the default) or `build` |
| `visual-forge revise "<instruction>"` | Asks for one change to the layout |
| `visual-forge refine` | Finishes the layout from what you moved by hand |
| `visual-forge questions` | Asks which questions would improve the visual. Answer with `ask` |
| `visual-forge review` | Has the assistant look at a picture and say what to fix |
| `visual-forge region <id> "<instruction>"` | Has the assistant write a custom drawing for one region |
| `visual-forge picture [file.png]` | Saves a picture of the visual in four views. Needs Edge or Chrome, and no agent |

You can use `--describe`, `--image` and `--sketch` together.

### Check, build and test

| Command | What it does |
|---|---|
| `visual-forge validate` | Checks the layout and any custom code |
| `visual-forge build` | Makes `dist/<name>.pbiviz` |
| `visual-forge test --desktop` | Builds, then opens a test report in Power BI Desktop. Add `--no-open` to only write the files to `test/` |
| `visual-forge test --service --workspace <id>` | Builds, then publishes the test report to a workspace and opens it. Add `--no-open` to only publish. If publishing fails, it opens Desktop instead and says why |

The workspace id is the GUID after `/groups/` in the workspace's address.

### visual-forge agent

```
visual-forge agent                                  # show what is installed and signed in
visual-forge agent claude-code --check              # choose Claude Code and test it
visual-forge agent codex --model <name>             # choose Codex with a model
visual-forge agent claude-code --sign-in api-key    # let it use the key on this computer
visual-forge agent none                             # turn the AI steps off
```

| Flag | What it does |
|---|---|
| `--sign-in <kind>` | `subscription` (the default) or `api-key` |
| `--model <name>` | The model to use |
| `--check` | Gives the agent one small task and says whether it worked |

`--sign-in` and `--model` only count when you also name an agent. Each time you name one, both are set again. Leave `--model` out, and a model you chose before is cleared.

### visual-forge doctor

Checks what is installed and signed in, and changes nothing. It looks at Node, Microsoft's visual tools, your agent, Power BI Desktop and your Fabric sign-in. It cannot read your organization's tenant settings. It also does not prove that the agent works. Use `visual-forge agent --check` for that.

## Related

- [Getting started](./getting-started.md)
- [The assistant](./assistant.md)
- [Troubleshooting](./troubleshooting.md)
- [Technical reference](./tech_reference.md)
