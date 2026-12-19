# Summary of changes

Running log of change sets, newest first. For users, see the [changelog](./changelog.md).

## 2026-12-19: custom drawings beyond the chart types

- `examples/custom/{radar,network,correlation}`: a layout and a D3 module each, with format pane settings. Modules read roles from `region.options`, not field ids.
- The assistant gets them in its task folder, and `custom-drawing.md` answers to their names. `packages/agent-bridge/src/index.ts`.
- **Tests:** `tests/browser/custom-examples.test.ts` (sizes, themes, no cut-off words, empty and odd rows, clicks, settings), `tests/build/custom-examples.test.ts` (real packages against the mock host).

## 2026-12-19: chart templates, and a beta switch

- **One way to use a chart on other fields:** copy it and swap the field names. `packages/spec/src/template.ts` (`rebind`, `fit`, `applyTemplate`, `brushAxis`). No placeholders, and no change to how charts are stored.
- **Layout:** `interactions.brush` is now allowed on a `vegaLite` chart region. The kernel puts the range on the first view with marks, the builder declares the filter for it, and the checks refuse it where no date or number runs along that axis. `packages/kernel/src/chart.ts`, `packages/builder/src/capabilities.ts`, `packages/spec/src/{validate,edit,make-schema}.ts`.
- **Beta:** `"beta": true` in the home folder's `forge.config.json`, with a switch in Settings that opens the app again. It gates screens only: `apps/studio/src/BetaChart.tsx`, `GET /api/charts`, `PUT /api/beta`.
- **Tests:** `packages/spec/test/template.test.ts`, `tests/browser/{templates,beta}.test.ts`, `tests/build/packaged-vega-brush.test.ts`.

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
