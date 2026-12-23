---
description: Changing a layout that exists: spacing, sizes, labels, colors and format pane options. Read it before editing spec.json.
---
# Editing the layout

Change what was asked and nothing else. The user may have placed things by hand.

## Never change

- **Field ids.** They are the field wells saved in reports. Changing one empties that well. A well's `displayName` and its `sample` are free to change.
- **Setting ids.** They hold the format pane choices people saved.
- **Region ids.** Settings point at them through `appliesTo`.

Change `displayName`, `label` or `text` when someone asks for another name.

## Space

- A title takes 0.12 to 0.16 of the height, a KPI at least 0.14, the chart the rest.
- Keep 0.02 between regions and line up their edges.
- When one region grows, shrink or move its neighbor in the same edit. Boxes may not overlap or leave the canvas.
- Check the smallest size the visual will be used at. If a chart would end up under about a third of the height, take something out.

## Changing the chart type

Read the guide for the new chart in `charts/` first. Keep the fields, region ids and settings. Take over what still makes sense, such as clicks and the accent color, and say what was lost, such as a range drag.

## Labels and color

- Give an axis a `title` only when the visual's title does not already say it.
- Turn the legend off when there is one series, or when the colors are named elsewhere.
- Use theme colors (`accent1` to `accent8`, `muted`, `good`, `bad`). Use a hex value only when the user names that exact color. Theme colors also work in dark reports and in high contrast.
- One accent and greys reads better than many colors. Never let color alone carry the meaning.

## Format pane options

Add a setting for what a report author will want to change later: showing the title, the accent color, the label size. Three to five is plenty. Each needs a default that looks right, and `appliesTo` when it belongs to one region.

## When something is asked that the chart cannot do

Try a full `vegaLite` spec next, for layers, reference lines, small multiples or labels on marks. Only then write a custom region.
