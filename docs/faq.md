# FAQ

**Do I need to know how to code?**
No. You draw boxes or describe what you want, and press a button to build. See [Getting started](./getting-started.md).

**Do I need an AI agent?**
No. Sketching, refining, the pretend report, building and testing all work without one. You need an agent to describe a visual in words, start from a picture, or ask for help. See [The assistant](./assistant.md).

**Which agents work?**
There are settings for Claude Code, Codex and GitHub Copilot. Claude Code worked in our tests. Codex worked after the model was set to one the account may use. Copilot is not confirmed: it was signed in, but the account's policy blocked it. Any other agent that runs from a command line can be tried with [your own command](./configuration.md#command).

**What does the AI cost?**
Visual Forge itself charges nothing. Your agent uses your own subscription, account or key, with that plan's limits and prices. Pressing a button such as **Send**, **Check how it looks** or **Check it works** starts the agent. Nothing runs it in the background.

**Will it use my API key without telling me?**
No. Unless you pick the key under **Sign in with**, Visual Forge hides the usual API key variables from the agent. It never stores a key. See [signIn](./configuration.md#signin).

**Does it see my company's data?**
Visual Forge does not connect to your reports or models. It works on made-up numbers, or on a `sample.csv` you add yourself. Your real data meets the visual only inside Power BI. If you do add a `sample.csv`, the agent can read it, and the test report contains it.

**What is sent over the internet?**
Your agent sends what it works on to its own provider. That can be your message, your layout, pictures you add and a picture of the visual on sample data. The install and the first build download packages with npm. **Publish and test there** sends the test report to the workspace you name. The app itself can only be reached from your own computer.

**Where are my visuals?**
Those you make in the app are in `Visual Forge` in your home folder, one folder each. Visuals made from the command line are where you made them. You can copy or back up a whole folder. See [the project folder](./configuration.md#the-project-folder).

**Can I undo what the assistant did?**
Yes. Press **Undo this change** under its answer, or Ctrl+Z. Every change to the layout is kept as a version. The assistant never builds or publishes by itself.

**How do I share a visual with someone?**
Send them the `.pbiviz` file, and they import it into their report. They do not need Visual Forge. Their organization must allow custom visuals from files. If the visual has custom drawing code, read that code before you share it.

**How do I update a visual that is already in a report?**
Change it, build again and import the new `.pbiviz` file. It replaces the old one, because its permanent id stays the same. Do this in each report that uses it.

**Is the visual certified by Microsoft? Can I put it in AppSource?**
No. It is a private visual that you import from a file. Certification and publishing to AppSource or an organization's visual store are not part of this version.

**What can't it make?**
A visual takes one to three fields to group by and one to eight measures. Matrix and hierarchical data, animation and mobile layouts are not supported. For a drawing the chart types cannot make, such as a gauge, the assistant can write a custom region. See [Charts](./charts.md).

**Why does my total differ from Power BI's?**
A big number adds up the rows the visual receives. That works for sales and not for ratios or distinct counts. Use a Power BI card for those. A visual also receives at most 30,000 rows.

**Why do other visuals filter and not highlight when I click?**
Your visual has **Drag to filter a range** turned on. Power BI ignores normal selections from a visual that can filter, so clicks are sent as a filter too. You can have one or the other.

**Is the preview the same as the real thing?**
The same drawing code runs in the preview and in the finished visual. The pretend report around it is an imitation, so test in Power BI Desktop or a workspace before you rely on it.

**Does it run on a Mac?**
The installer does not, and neither does Power BI Desktop. The app is made for and tested on Windows.

**Is it made by Microsoft?**
No. It is an independent community project. It uses Microsoft's own tools to package the visual, but Microsoft does not endorse it.

More help: [Troubleshooting](./troubleshooting.md), [Configuration](./configuration.md), [Features](./features.md).
