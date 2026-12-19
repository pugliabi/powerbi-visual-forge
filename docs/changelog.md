# Changelog

What changed, for people who use Visual Forge.

## Unreleased

### Beta features, off unless you switch them on in Settings
- Every chart has the same controls, also one written in Vega-Lite: pick the chart, pick its fields, click to filter, drag a range to filter.
- 13 charts from the chart guides can be picked with no agent, such as a waterfall or a bullet chart.

### For everyone
- A chart written in Vega-Lite can filter the report by a range dragged along a date or number axis.
- Three finished custom drawings to open, change or learn from, in `examples/custom`: a radar (spider) chart, a network chart and a correlation plot. Each has its own format pane choices.
- Ask for a radar, a network or a correlation plot, and the assistant starts from those.

## [0.1.0] - 2026-12-17

The first version.

### Make a visual
- Describe it, show a picture of one, or sketch it with no AI.
- Pick from two or three live layouts.
- Move, resize and change everything on a canvas, with undo. Add format pane settings for report authors.
- Charts: bar, column, lollipop, line, area, scatter and donut, anything Vega-Lite can draw, and custom drawings in D3.

### The assistant
- One **Ask** panel on every screen of a visual. It answers, asks one question back, proposes layouts, or makes a change you can undo.
- **Refine from my moves** finishes the layout around what you placed by hand.
- **Refine with questions** asks three to five questions and then makes all the changes at once.
- **Check how it looks** has it look at a picture of the visual in four views.
- **Ask for help** on a failed build or test.
- Guides with standards and a tested layout for 14 kinds of chart.
- Works with Claude Code and Codex. GitHub Copilot is there, but not confirmed.

### Test and build
- A pretend report where clicks and drags filter other visuals.
- A real `.pbiviz`, made with Microsoft's own tools.
- A test report in Power BI Desktop or in a workspace.

### The app
- A Windows installer with a Start menu app and the `visual-forge` command.
- Recent visuals, and opening any folder.
- A visual opens the way you left it. A missing or broken layout comes back from its history.
- A visual from someone else cannot run a command on your computer through its settings file.
