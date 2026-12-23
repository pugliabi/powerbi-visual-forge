---
description: Build errors, Power BI Desktop, publishing to a workspace, and a visual that comes up empty or wrong in a real report. Read it when something failed or does not look right in Power BI.
---
# Fixing Power BI problems

Start from the exact error. Say what it means in one sentence, then the one thing to do next. If the error is not here and the message does not explain itself, say so. Do not guess a cause.

## While building

The build checks in this order and stops at the first failure.

| It says | Meaning | Fix |
|---|---|---|
| A path such as `/regions/0/box` with a message | The layout breaks a rule | Fix that part of `spec.json` |
| `uses "…", which is outside the region` and other messages about a `regions/` file | Custom code does something not allowed | Rewrite that line. See custom-drawing.md |
| `Could not install the Power BI visual tools` | The first build downloads Microsoft's tools with npm | Check the internet connection, a company proxy, and that `npm` runs in a terminal. Then build again |
| `pbiviz package failed` | Microsoft's tool refused the project. Its output is below the message | The output names the file. `src/` or `vendor/regions` points at custom region code |
| `The package does not open`, or the GUID or name is not the expected one | The result is damaged | Build again. Never edit the `guid` in `forge.json` |

## In Power BI Desktop

| What happens | Fix |
|---|---|
| The tables have no data | Press **Refresh now** in the yellow bar |
| `Power BI Desktop was not found` | Install it, or test in a workspace instead |
| `The test project is open in Power BI Desktop` | Close that Desktop window and test again |
| Desktop is slow or does not finish opening | It needs a lot of memory. Close other Desktop windows and try again |
| The visual is blocked or blank | Custom visuals from files may be turned off by the organization. See the tenant setting below |

## In a workspace

| It says | Fix |
|---|---|
| `Not signed in to Azure` | Run `az login` in a terminal, then try again |
| `The workspace must be a workspace id` | Copy the GUID after `/groups/` in the workspace's address |
| `failed (401)` or `failed (403)` | The account needs the Contributor role or higher in that workspace |
| `failed (404)` | The workspace id is wrong, or that account cannot see it |
| `The model did not refresh` | The message holds Power BI's reason |
| Published, but the visual is blank or shows an error | Tenant setting: an admin turns on **Allow visuals created using the Power BI SDK** under Tenant settings > Power BI visuals |

## In someone's own report

| What they see | Why |
|---|---|
| Nothing but a hint to add data | A required field well is empty |
| Dates show as Year, Quarter, Month, or the line is wrong | The date hierarchy was added to a well that takes one field. In the field well, choose the plain date column, or make the well a `hierarchy` |
| No drill buttons on the visual | No well is a `hierarchy`, or it holds one field. Drill needs two levels or more |
| A well takes only one field | Its `accepts` is not `many` or `hierarchy` |
| A total that does not match Power BI's | A KPI adds up the rows it receives. Wrong for ratios and distinct counts. Use a card for those |
| Numbers look too low with a lot of data | The visual receives at most 30,000 rows. Group by fewer or coarser fields |
| A click filters other visuals and does not highlight them | The visual has a filtering brush. See clicks-and-filters.md |
| The old version still shows | Import the new `.pbiviz` again. It replaces the old one, because the GUID is the same |
