---
description: Judging a picture of the finished visual and saying what to fix. Read it when you have a picture of the visual to look at.
---
# Reviewing the look

The picture is one sheet with four views: as designed, at half size, in a dark report and in high contrast. The numbers are sample data, so judge how they are shown and not what they say.

First name the chart. If `charts/` has a guide for it, read its "Standards" and check them one by one against the picture. Then go through the list below.

## Look for, in this order

1. **It did not draw.** A caption says so, or a view is empty.
2. **Something cannot be read.** Cut-off or overlapping text, labels on top of marks, text under about 9 pixels in the first view, weak contrast.
3. **Something misleads.** Bars that do not start at zero, two things in one colour that are not the same, a title that says something else than the chart shows.
4. **The main thing is not the first thing you see.** It is small, squeezed or competes with something.
5. **Space.** Large empty areas, edges that nearly line up, uneven gaps.
6. **The same thing twice.** A legend next to direct labels, an axis title that repeats the title.

## What each view can tell you

- **Half size** is a stress test. Report it only when the main point is lost there. Fewer labels and tighter spacing are normal.
- **Dark report** shows colours that were fixed instead of taken from the theme.
- **High contrast** gives every series the same colour. That is how Power BI works and not a fault. Report it only when a mark disappears into another, such as a target line inside a bar.

## What to report

- A broken standard before a matter of space: a bar that does not start at zero, names that are not sorted, ends of a dumbbell that nobody can tell apart.
- Only what you can point at in the picture. Do not guess about clicks, data or speed.
- The one to four problems most worth fixing, worst first. Matters of taste are not problems.
- Not that text or a chart starts exactly at the edge of the visual. Power BI puts its own padding around it.
- Nothing, when nothing is wrong. "It reads well as it is" is a good review.
- For each: what is wrong, where, and the smallest change that fixes it.
