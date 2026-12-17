# The Ask panel

The Ask panel is an assistant that sits beside every screen of a visual. Describe a visual, show it a picture, ask which chart fits, or say what to change. It answers, asks one question back, or makes a change you can undo.

![Typing a request in the Ask panel and getting layouts to choose from](images/ask.gif)

- [What you need](#what-you-need)
- [What it can do at each step](#what-it-can-do-at-each-step)
- [Example requests](#example-requests)
- [Refine from my moves](#refine-from-my-moves)
- [Refine with questions](#refine-with-questions)
- [Check how it looks](#check-how-it-looks)
- [Ask for help](#ask-for-help)
- [Pictures](#pictures)
- [What it can and cannot change](#what-it-can-and-cannot-change)
- [Undo](#undo)
- [What is sent to the agent](#what-is-sent-to-the-agent)
- [The guides, and how to edit them](#the-guides-and-how-to-edit-them)
- [Speed](#speed)
- [Good and poor ways to ask](#good-and-poor-ways-to-ask)

## What you need

Visual Forge has no AI of its own. It runs a coding agent on your computer: Claude Code, Codex or GitHub Copilot. The agent uses its own account, and that account pays.

Open [Settings](features.md#settings), pick one, and press **Check it works**. Any other agent that runs from a command also works. See [configuration](configuration.md).

Without an agent, the panel shows **Choose an agent**. Sketching, refining by hand, testing and building still work.

## What it can do at each step

Open the panel with **Ask** at the top right. There is one conversation per visual. It goes with you from screen to screen and is still there when you reopen the visual. The icon at the top of the panel starts a new one.

| Screen | What it is good for | What it can change |
|---|---|---|
| **Start** | Turning a sentence, a sketch or a picture into layouts. Saying which chart fits your data | Writes two or three proposals |
| **Did you mean this?** | Explaining how the proposals differ. Making others | Replaces the proposals |
| **Refine** | Changing the visual in words, from your moves, or with questions | Changes the layout, or writes proposals if you want a fresh start |
| **Build and test** | Build errors, Desktop, workspaces, and getting the visual into your report | Can fix the layout. It never builds or publishes |

On Refine, select something first and the panel shows **About:** with its name. "This" and "it" then mean that thing.

When it asks a question, press one of its answers or type your own. When a next step makes sense, it offers a button, such as **Try it in the test report** or **Go to Build and test**. Nothing moves until you press it.

## Example requests

The answers come from an AI, so the wording and the details differ each time.

| Screen | You type | What you get |
|---|---|---|
| Start | `Which chart would show who sells the most?` | An answer, and no change |
| Start | `A line per region that I can drag across to filter the page` | Two or three layouts, the closest first |
| Start | `Actual against budget per department, for finance` | Layouts that follow the [variance guide](charts.md#variance), if your fields include both measures |
| Start | `Show me layouts based on my sketch.` | Layouts that keep your arrangement. This is what **Ask for ideas** types for you |
| Did you mean this? | `Like the second one, but as bars` | New proposals |
| Refine | `Put the total under the title` | The total moves, and what is next to it makes room |
| Refine, with a chart selected | `Show only the top value in color, the rest gray` | That chart changes |
| Refine | `Let report authors hide the title` | A new switch in the format pane |
| Refine | `Why does a click filter instead of highlight?` | An explanation, and no change |
| Build and test | `How do I add this to my own report?` | The steps |

## Refine from my moves

![Making the chart narrower by hand, pressing Refine from my moves, and the rest lining up around it](images/refine-moves.gif)

Use this when you know roughly where things go and do not want to line everything up yourself.

1. On Refine, in **Edit**, move and resize things by hand. The button counts them: **Refine from my moves (2)**.
2. Press the button.
3. The assistant keeps what you moved where you put it. It adjusts the rest: it fills empty space, makes way for overlaps, evens out gaps and fits text to its new size.
4. It says in one sentence what it thinks you were after, so you can correct it.

Your arrangement is the starting point. It may shift your pieces a little to line them up. If it moves one far, or changes its size a lot, Visual Forge rejects the answer and has it try once more.

The count starts again after the assistant makes a change, you pick a proposal, or you use a sketch. Things you added count too. You move whole pieces only, not a legend inside a chart.

**Example.** You make the total twice as big and drag it to the top left, so it covers the title. The assistant moves the title below it and gives the chart the space that is left.

## Refine with questions

![A question in the Ask panel with answers to press, a box for your own answer and a Skip button](images/refine-questions.png)

Use this when the visual is not right yet and you cannot say why.

1. On Refine, press **Refine with questions**.
2. The assistant looks at your visual and comes back with three to five questions about it, one at a time.
3. Press an answer, type your own and press **Next**, or press **Skip**. **Back** lets you change an answer.
4. At the end you see your answers. Press **Refine with these answers**.

It then makes all the changes at once. Nothing changes before that last button.

**Example.** "Should the regions stay in one chart?" You press "No, a small chart for each".

## Check how it looks

![A review in the Ask panel that names problems and offers fixes as buttons](images/review.png)

Use this on **Refine** or **Build and test** before you share a visual. The assistant looks at a picture of your visual in four views: as designed, at half size, in a dark report and in high contrast.

![One sheet with four views of the same visual](images/four-views.png)

It gives a verdict and up to four problems, worst first. Fixes appear as buttons, such as "Fix all of these". A review changes nothing until you press one. "It reads well as it is" is also a possible answer.

It does not see your conversation, so it judges what is there and not what you meant. It sees a still picture, so it cannot judge clicks or your real data.

The picture needs Microsoft Edge or Google Chrome on your computer. To save it without an agent, run `visual-forge picture look.png` in the project folder.

## Ask for help

When something fails, such as a build, the red bar has an **Ask for help** button. It opens the panel with the error attached and a question typed in: "What went wrong, and what should I do?" Add what you were doing, and press **Send**.

On **Build and test**, a layout with a problem also gets an **Ask for a fix** button.

The button is not there when the assistant itself is what failed. Open Settings and press **Check it works** then, or look in [troubleshooting](troubleshooting.md).

## Pictures

Add a picture with the image button, paste it, or drop it on the box at the bottom of the panel. PNG, JPEG, GIF and WebP work, up to 15 MB.

- Press **Send** with no text, and it makes a visual like the picture.
- Add a sentence to be more exact: `Like this, but with a line per region`.
- It copies the structure: how many parts, where they sit, what kind of chart. It does not copy the numbers, and it takes colors from your report theme unless you ask otherwise.
- It matches what it sees to your fields, so set the field list first. It should leave out what has no field and say so.
- A picture of a whole dashboard is several visuals. Say which part you want.

The picture is sent along again with your next messages, until it is about six exchanges back. A new picture replaces it. A new conversation drops it.

## What it can and cannot change

It can:

- write two or three proposals
- change the layout: pieces, charts, text, colors, clicks and format pane settings
- write code for a custom drawing, such as a gauge, when no chart type can do it

It cannot:

- build, test or publish. Only you press those buttons
- change the ID or version of the visual, or your sample data. Visual Forge puts those text files back if an agent touches them
- overwrite the code of an earlier custom drawing. It writes a new file, so undo keeps working
- see your Power BI data or your semantic model

Every layout it writes is checked before you see it. If it breaks a rule, the assistant gets the errors and one more try. After that you see the error, and your layout stays as it was. A valid layout can still look wrong, so look at it.

Code for a custom drawing is checked and runs in a closed-off frame with no network. The check catches mistakes, not someone who sets out to fool it. Read that code before you share the visual.

## Undo

After a change, the reply has an **Undo this change** button. It stays until you change something else or send another message. After that, use the undo arrow or Ctrl+Z, which steps back through your changes and the assistant's.

Choosing one of its proposals can be undone the same way. The conversation itself is not undone, so tell the assistant if you went back.

## What is sent to the agent

Visual Forge puts a task in the project folder and starts your agent there. The agent sends what it reads to its own AI service, under the terms of your account. For a message you type, the task holds:

- which screen you are on and your message
- the last 12 entries of the conversation
- the layout, the field names and types, and any problems with the layout
- what you selected, your sketch and your picture
- the proposals on screen
- the error, when you pressed **Ask for help**
- the guides

The three buttons also send a picture of the visual. **Refine from my moves** and **Refine with questions** add what you moved. **Refine with questions** and **Check how it looks** leave out the conversation.

**About your data.** Visual Forge is not connected to your Power BI data, so that is never sent. If you added `data/sample.csv`, its values show in the pictures, and the agent can open the file because it works in that folder. Use made-up or cleaned numbers if that matters.

Visual Forge stores no key. If you use your agent's own sign-in, API keys set on your computer are hidden from it.

The task files stay in `.forge/tasks` in the project folder, so you can read exactly what was sent.

## The guides, and how to edit them

The assistant does not work from memory alone. For each message it gets short guides on choosing a chart, editing a layout, clicks and filters, fixing Power BI problems, and more. There is also one for each of the [14 kinds of chart](charts.md). When you name a chart, also with a typo, its guide goes first.

The guides are plain text files in [`skills/visual-forge/references`](../skills/visual-forge/references/). Agents that work [from a chat](examples.md#build-a-visual-from-a-chat-with-the-skill) read the same ones.

To change how the assistant works, edit a guide. For example, add your house rules to [`chart-standards.md`](../skills/visual-forge/references/chart-standards.md): "Titles in sentence case. Never use a pie chart."

1. Open the file in a text editor. The app you installed reads its own copy, in `%LOCALAPPDATA%\Programs\Visual Forge\skills\visual-forge\references`.
2. Change the text. Keep the lines between the `---` marks at the top. They tell the assistant when to read the guide.
3. Save. The next message uses it.

Installing again replaces the installed copy. To keep your changes, edit the files in the source folder and run `npm run install-app` there. If you change the example layout in a chart guide, it has to stay valid, because the tests draw it.

## Speed

The time depends on your agent, its model and the request. While it works, the panel shows what the agent prints, and you cannot change the visual.

- A question takes less work than a change. Proposals are the most work.
- An answer that fails the checks is done once more, so it takes about twice as long.
- **Refine with questions** runs the agent twice: once for the questions and once for the changes. There is no wait between questions.
- After 10 minutes a run is stopped. You can [change that limit](configuration.md).
- To go faster, try a smaller model in Settings, or make small changes by hand. Dragging, changing a chart type and changing a color are instant.

## Good and poor ways to ask

Say what people should learn from the visual, and what they do with it. Name things the way you see them.

| Poor | Better | Why |
|---|---|---|
| `Make a nice sales chart` | `Show which products sell the most, biggest first` | It names the question to answer |
| `Make it better` | `The total gets lost. Make it the first thing people see` | It says what is wrong |
| `Fix the layout` | Move the main things yourself, then press **Refine from my moves** | Showing is easier than describing |
| `Change the color` | Select the chart, then `Use one color and make the highest bar stand out` | It knows which thing, and why |
| `Add the target` | Add a Target field first, then `Mark the target on each bar` | It cannot show a field that is not there |
| `Make a dashboard with sales, margin, stock and returns` | One visual at a time | A visual answers one question |

Ask for one thing at a time when it matters, so undo takes back exactly that. If you only want an answer, ask a question: "why", "which" and "can it" get an answer, and "make", "add" and "move" get a change.

The panel also works from the command line. See [doing it all from the command line](examples.md#do-it-all-from-the-command-line).
