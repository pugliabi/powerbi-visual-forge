---
description: How clicking, dragging a range and filters work between this visual and the rest of a Power BI report. Read it for anything about selecting, highlighting, cross-filtering or slicing.
---
# Clicks and filters

| What happens | Setting | Effect on the rest of the page |
|---|---|---|
| Click a mark | `"select": "point"` | The other visuals highlight or filter to it |
| Ctrl+click | the same | Adds to what is selected |
| Click it again, or click empty space | the same | Clears it |
| Drag a range, only to look | `"brush": { "axis": "x", "asFilter": false }` | None |
| Drag a range that filters | `"brush": { "axis": "x", "asFilter": true }` | Filters every visual on the page |

Put `"select": "point"` on every chart unless the user wants it still. A brush needs a date or number category on its axis. It does not work on text.

## The catch with a filtering brush

Power BI ignores selections from a visual that can filter. So with `"asFilter": true`, or a custom region that calls `ctx.applyRangeFilter`, clicks go out as a filter too:

- Other visuals **filter** to the click. They do not **highlight** it (the faded bars).
- The click and the range are saved with the report, like a slicer.

Tell the user this when you add a filtering brush. If highlighting matters more to them, set `"asFilter": false`. Leaving it out means true. Power BI does not allow both.

## Filters coming in

Slicers and other visuals filter this one automatically. It receives fewer rows and redraws. There is nothing to set.

## How to check it

The **Test** switch on the Refine screen shows the visual beside a bar chart and a list that filter each other. It is close, but a real report is the proof: use the Build and test screen.

If a click does nothing in a real report, check under Format > Edit interactions that the other visual is not set to None.
