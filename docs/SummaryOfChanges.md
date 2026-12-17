# Summary of changes

Running log of change sets, newest first. For users, see the [changelog](./changelog.md).

## 2026-12-17: refining by hand and with questions, and these docs

- **Refine:** the canvas is now called Edit and outlines every region. Refine from my moves and Refine with questions, in the Ask panel and under the canvas when the panel is closed. `packages/agent-bridge/src/ask.ts`, `apps/server/src/forge.ts`, `apps/studio/src/{AskPanel,Questions,Refine}.tsx`.
- **Safety:** a project's own settings file can no longer bring a command or use your API key. `packages/agent-bridge/src/config.ts`.
- **Fixes:** the guides now say that a range drag filters unless `asFilter` is false. `revise` and `region` reset what counts as moved by hand. American spelling in the app and the guides.
- **Wrong order fixed:** Vega-Lite drops some sorts without a word. In the variance chart that put a product's difference on another product's row. The kernel now keeps the order. `packages/kernel/src/chart-view.ts`. Rebuild visuals made from the variance guide before this.
- **Docs:** this folder, the README, and `scripts/record-docs.ts`, which records the pictures and the video.

## 2026-12-17: charts

- Guides for 14 kinds of chart, each with a spec that the tests draw. `skills/visual-forge/references/charts`, `chart-standards.md`.
- Lollipop as a chart type. Theme colors `vfGood` and `vfBad`. Small multiples fit their region.

## 2026-12-17: reviewer, recent visuals, picking up where you left off

- `packages/fake-host/src/snapshot.ts`, `packages/store/src/recent.ts`, `apps/server/src/places.ts`, `apps/studio/src/{Home,Browse}.tsx`.

## 2026-12-17: the Ask panel

- One assistant for every step, with guides. `packages/agent-bridge/src/ask.ts`, `apps/studio/src/AskPanel.tsx`.

## 2026-12-16: installer, home screen and agent settings

- `scripts/install.ts`, `apps/studio/src/{Home,Settings}.tsx`, `packages/agent-bridge/src/status.ts`.

## 2026-12-16: version 1

- Everything in the design spec: kernel, builder, pretend report, studio, agent bridge, real report tests, custom regions.
