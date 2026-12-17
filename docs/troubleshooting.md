# Troubleshooting

Find the message or symptom you see. Each entry gives the cause and the fix.

Two things help with almost any problem:

- Run `visual-forge doctor` in a terminal. It lists what is installed, what is missing and what is signed in.
- Press **Ask for help** when the red error bar in the app offers it. The assistant gets the full error. This needs a working [agent](./getting-started.md#choose-an-agent).

## Installing

### "Visual Forge is in use"

**Cause:** the app is still running, so Windows will not let the installer replace it.

**Fix:** close the app window, wait ten seconds and run the installer again. If a build or an agent task is running, let it finish first. Also stop any terminal that runs `visual-forge studio`.

### The installer stops with an error about a `.ts` file

**Cause:** Node is older than 22.18. Older versions cannot run these files.

**Fix:** run `node --version`. Install Node 22.18 or newer, open a new terminal and try again.

### The installer fails while npm is running

**Cause:** npm could not download packages. This is usually the internet connection or a company proxy.

**Fix:** read npm's message above the last line. Fix the connection, then run `npm run install-app` again. If you had a working version, it was put back.

### "The installer is for Windows"

**Cause:** you are on a Mac or Linux.

**Fix:** there is no installer for those. The message gives a command that adds `visual-forge` from the source folder. Power BI Desktop does not run there, and the app is made for Windows.

### `visual-forge` is not recognized

**Cause:** the terminal was open before the install, or npm's global folder is not on your `PATH`.

**Fix:** open a new terminal. If that does not help, run `npm prefix --global` and add the folder it prints to your `PATH`. The Start menu app does not need this.

### Nothing opens, or Notepad opens with an error

**Cause:** the app could not start.

**Fix:** read the text in Notepad. It is also saved as `visual-forge-error.txt` in the `Visual Forge` folder in your home folder. If nothing opens at all, run `visual-forge app` in a terminal, where you can see the message. Running the installer again repairs a damaged copy.

### A visual is missing from Recent

**Cause:** its folder was moved, renamed or deleted, or it was never opened on this computer.

**Fix:** press **Browse** and open its folder. It is then back on the list.

## Agent sign-in

### The agent says "Not installed"

**Cause:** Windows cannot find the agent's command: `claude`, `codex` or `copilot`.

**Fix:** install it, then run its command with `--version` in a new terminal, such as `claude --version`. When that works, close Visual Forge, wait ten seconds and open it again. An app that was already open does not see newly installed programs.

### "Installed, not signed in"

**Cause:** the agent has no account yet. Codex also shows this when it is signed in with an API key, because Visual Forge looks for a ChatGPT account.

**Fix:** press **Sign in** in **Settings** and finish in the terminal and browser that open. Or run the command yourself: `claude auth login`, `codex login` or `copilot login`. Settings updates when you return to it.

### It says only "Installed"

**Cause:** the agent did not say whether it is signed in.

**Fix:** press **Check it works**. That gives the real answer.

### An API key is used, or is not used

**Cause:** with the account option under **Sign in with**, Visual Forge hides keys such as `ANTHROPIC_API_KEY` from the agent. With the key option, it lets them through, and the agent may prefer the key over your account.

**Fix:** pick the one you want in **Settings**. If the text beside the key says **Not set on this computer**, set it in Windows first, then restart Visual Forge. See [signIn](./configuration.md#signin).

### "No agent is set up"

**Cause:** no agent is chosen, or it is set to **None**.

**Fix:** choose one in **Settings**, or run `visual-forge agent claude-code --check`. If Settings looks right, check whether the visual has its own `forge.config.json`. That one wins.

## Agent tasks

### The model is refused

**Cause:** the account may not use that model. In our tests this happened with Codex: the model in its own settings was refused for a ChatGPT account.

**Fix:** open **Settings**, type a model your account may use in **Model**, and press **Check it works**. Or leave **Model** empty to use the agent's default. From the command line, run `visual-forge agent codex --model <name> --check`.

### GitHub Copilot is signed in but refuses to work

**Cause:** a policy on the account can block Copilot's command line tool. Being signed in does not help then. This is what happened in our own test.

**Fix:** if an organization manages your Copilot, ask its admin whether the Copilot command line is allowed. If it is your own plan, look at the policy settings of your GitHub account. Until then, pick Claude Code or Codex.

We have not yet seen Copilot finish a Visual Forge task. Treat it as unconfirmed.

### "did not do a small test task"

**Cause:** the agent ran but wrote no file. The sign-in, the model, a policy or its permissions stopped it.

**Fix:** read the agent's own message below that line. It usually names the reason.

### "did not answer within two minutes" or "did not finish within 10 minutes"

**Cause:** the agent is slow, or is waiting for something.

**Fix:** try again. For long tasks, raise [`timeoutMinutes`](./configuration.md#timeoutminutes). The two minutes of **Check it works** cannot be changed.

### "The agent command failed"

**Cause:** the agent stopped with an error. Its output is in the message.

**Fix:** read the last lines. If it is about signing in, a limit or a model, fix that and press **Check it works** in **Settings**.

### "The agent's answer did not pass the checks"

**Cause:** the assistant wrote a layout that breaks a rule, twice. Visual Forge had already asked it once to correct itself. Your layout is as it was.

**Fix:** ask for less at once, or say it another way. You can also make the change by hand.

### "Move or resize something first"

**Cause:** **Refine from my moves** starts from what you moved, and nothing has moved since the last layout that was made for you.

**Fix:** move, resize or add something on the canvas first.

## Building

### The Build button is gray and a warning is shown

**Cause:** the layout breaks a rule. The warning names the part, such as `/regions/0/box`.

**Fix:** correct that part on **Refine**, or press **Ask for a fix**.

### "Could not install the Power BI visual tools"

**Cause:** the first build downloads Microsoft's tools with npm, and the download failed.

**Fix:** check your internet connection and any company proxy. Check that `npm --version` works in a terminal. Then build again.

### "pbiviz package failed"

**Cause:** Microsoft's tool refused the project. Its output is below the message.

**Fix:** look for the file it names. `src` or `vendor/regions` points at custom drawing code. Ask the assistant to correct it, or remove that region.

### "which is outside the region" and other messages about a `regions/` file

**Cause:** custom drawing code does something that is not allowed, such as reaching the network or the rest of the page.

**Fix:** ask the assistant to rewrite it without that. These checks are there on purpose.

### "The package does not open", or the GUID or name is not the expected one

**Cause:** the finished file is damaged.

**Fix:** build again. Never edit `guid` in `forge.json`.

### "Waiting for another build to finish"

**Cause:** another build is running. If a build was cut off, its lock can also be left behind.

**Fix:** wait. A lock that was left behind is cleared after ten minutes. If you are sure that no build is running, delete the `.lock` folder in `.visual-forge\build-workspace` in your home folder.

## Power BI Desktop

### The tables have no data

**Cause:** Desktop opens the test report with empty tables. This is normal.

**Fix:** press **Refresh now** in the yellow bar.

### "Power BI Desktop was not found"

**Cause:** it is not installed, or it is in an unusual folder.

**Fix:** install it. If it is installed, set [`PBI_DESKTOP`](./configuration.md#environment-variables) to the full path of `PBIDesktop.exe`. You can also test in a workspace.

### "The test project is open in Power BI Desktop"

**Cause:** the last test is still open, so its files cannot be replaced.

**Fix:** close that Desktop window and test again.

### Desktop is slow or does not finish opening

**Cause:** usually too little free memory.

**Fix:** see [low memory](#low-memory).

## Publishing to a workspace

### "Not signed in to Azure"

**Cause:** publishing uses the Azure CLI's sign-in. It is not installed, or the sign-in has run out.

**Fix:** install the Azure CLI if you do not have it. Run `az login` in a terminal, then try again.

### "The workspace must be a workspace id"

**Cause:** you gave a name or a whole address.

**Fix:** open the workspace in your browser and copy only the GUID after `/groups/`.

### "failed (401)" or "failed (403)"

**Cause:** the signed-in account may not publish there.

**Fix:** get the Contributor role or higher in that workspace, or use another workspace.

### "failed (404)"

**Cause:** the workspace id is wrong, or your account cannot see the workspace.

**Fix:** copy the id again. Check that `az login` used the right account.

### "The model did not refresh"

**Cause:** Power BI refused to load the sample data.

**Fix:** read the rest of the message. It holds Power BI's reason.

### The test opened Power BI Desktop instead

**Cause:** publishing failed, so Visual Forge used Desktop. The message starts with "The service test failed" and then gives the reason.

**Fix:** look up that reason in this section.

### It was published, but is not shown in the app

**Cause:** the report could not be shown inside Visual Forge. This is always so with a service principal.

**Fix:** press **Open the report in Power BI**.

## A blank or wrong visual

### The visual is blank, blocked or shows an error in Power BI

**Cause:** your organization may have turned off custom visuals from files. Visual Forge cannot read that setting.

**Fix:** ask a Power BI admin to turn on **Allow visuals created using the Power BI SDK**, under Tenant settings > Power BI visuals.

### It shows only a hint to add data

**Cause:** a required field well is empty.

**Fix:** add a field to each well that is not optional.

### One part shows an error and the rest is fine

**Cause:** that region could not draw. One bad region does not stop the others.

**Fix:** open the visual in Visual Forge and look at that region on **Refine**. The message is shown below the canvas.

### Dates show as Year, Quarter, Month, or the line is wrong

**Cause:** the date hierarchy was added.

**Fix:** in the field well, choose the plain date column.

### A big number does not match Power BI's total

**Cause:** it adds up the rows the visual receives. That is wrong for ratios and distinct counts.

**Fix:** use a Power BI card for those.

### Numbers look too low with a lot of data

**Cause:** the visual receives at most 30,000 rows.

**Fix:** group by fewer fields, or by coarser ones, such as month and not day.

### A click filters other visuals and does not highlight them

**Cause:** the visual has **Drag to filter a range** turned on. Power BI does not allow both. The click is also saved with the report.

**Fix:** turn that option off if highlighting matters more to you.

### The report still shows the old version

**Cause:** a report keeps its own copy of the visual.

**Fix:** import the new `.pbiviz` file. It replaces the old one.

## Pictures and memory

### "A picture needs Microsoft Edge or Google Chrome"

**Cause:** **Check how it looks** takes a picture with one of those browsers, and neither was found.

**Fix:** install one. If you have one in an unusual folder, set [`VISUAL_FORGE_BROWSER`](./configuration.md#environment-variables) to its full path.

**Refine from my moves** and **Refine with questions** go on without a picture.

### "The browser did not take the picture"

**Cause:** the browser could not start or finish. Too little free memory is a common reason. Visual Forge had already tried twice.

**Fix:** close some programs and try again.

### Low memory

**Cause:** Power BI Desktop, a browser, an agent and a build all need memory.

**Fix:**

1. Close other Power BI Desktop windows.
2. Close browser tabs and programs you do not need.
3. Do one thing at a time. Let a build finish before you open Desktop.
4. Use the pretend report (**Test** on the Refine screen), which needs far less than Desktop.
5. Or test in a workspace, where Power BI does the work.

## Your files

### "The layout could not be read" or "The layout was missing"

**Cause:** `spec.json` was damaged or deleted.

**Fix:** usually nothing. The last good version is brought back, and the damaged text is kept as `spec.broken.json`. If there was no earlier version, you get a new start.

### "spec.json was edited, but it is not valid yet"

**Cause:** you or an agent changed the file while the visual was open, and it breaks a rule.

**Fix:** correct the part the message names and save again. The app reloads it.

### "data/sample.csv was not used"

**Cause:** a column is missing, or a value is not a date or a number.

**Fix:** the message names the column or line. See [sample data](./configuration.md#sample-data).

## Still stuck?

Run the command that failed in a terminal. You then see all of its output. Add `visual-forge doctor` and the exact message when you ask someone for help. Read both first, and take out anything private.
