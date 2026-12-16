# Power BI Visual Forge

A local studio that turns a sketch, a description or an uploaded picture into a packaged Power BI custom visual (`.pbiviz`).

Sketch boxes and lines, type what you want, or upload an image. The studio answers "did you mean this?" with live candidates on dummy data. Drag, resize and revise, test the visual inside a pretend report where clicks filter other charts, then build it and load it into a real Power BI report.

It uses your own coding agent for the AI steps and stores no model key. Every step also works from the command line, and a skill file teaches agents to use it directly.

## Status

Design only. No code yet.

- Design spec: [`docs/superpowers/specs/2026-12-16-visual-forge-design.md`](docs/superpowers/specs/2026-12-16-visual-forge-design.md)
- Example layout: [`examples/range-slicer-line.spec.json`](examples/range-slicer-line.spec.json)

## Planned commands

```
visual-forge studio
visual-forge new <name> --fields "Date:date,Value:number"
visual-forge propose --describe "a line chart I can brush to filter the page"
visual-forge validate
visual-forge build
visual-forge test --desktop
```

See the spec for the full list and behaviour.

---

This is an independent community project. It is not affiliated with or endorsed by Microsoft. Power BI and Microsoft Fabric are trademarks of Microsoft.
