# Power BI Visual Forge v1 implementation plan

**Goal:** Build milestones 1 to 7 of the spec, in order, each one working before the next starts.

**Spec:** `docs/superpowers/specs/2026-12-16-visual-forge-design.md` (wins over this plan).

**Execution:** inline, test as each milestone lands.

## Decisions the spec leaves open

| Topic | Decision |
|---|---|
| Running TypeScript | Node runs the packages' `.ts` files directly (type stripping, Node 22.18+). No build step except the studio and the browser bundles. Erasable syntax only, `.ts` import extensions. |
| Package names | `@visual-forge/<folder>` |
| Kernel in the visual | `esbuild` bundles `packages/kernel` to one ES module that the generated pbiviz project imports. Same source as the preview bundle. |
| Project disk access | `ProjectStore` only. Builder, publisher and bridge receive and return in-memory file maps. The pbiviz build workspace (`~/.visual-forge/build-workspace`) belongs to `PbivizCliPackager` and is not project data. |
| Slot build | Derived from the deliverable by replacing the GUID, so both builds are the same code by construction. |
| Preview isolation | `/preview.html` served with a CSP (`connect-src 'none'`) inside `<iframe sandbox="allow-scripts">`. The studio and the frame talk by `postMessage`. |
| Local server safety | Binds 127.0.0.1 and rejects foreign `Host` and `Origin` headers, because it can run commands. |
| Undo | Versions are never deleted. `.forge/state.json` holds the undo and redo stacks of version numbers. |
| Setting references | A colour, size or text may be `{ "setting": "<id>" }`. A toggle with `appliesTo` shows or hides regions. A colour or font size with no `appliesTo` is the visual-wide default. |

## Shared interfaces

```ts
// @visual-forge/spec
interface Issue { gate: 'schema'|'bindings'|'layout'|'settings'|'lint'; path: string; message: string }
validateSpec(value: unknown): Issue[]                       // gates 1-4
sketchToSpec(sketch: Sketch, fields: Field[], name): LayoutSpec
// @visual-forge/kernel
render(el, spec, ctx, modules?: Record<string, RegionModule>): void
compileChart(region, env): VegaLiteSpec
// @visual-forge/dummy-data
generateRows(fields, { seed?, periods? }): Row[];  rowsFromCsv(text, fields): Row[]
// @visual-forge/store
interface ProjectStore { readText, readBytes, write, list, remove, exists, saveSpec, undo, redo, versions, watchSpec }
// @visual-forge/builder
interface Packager { package(files: FileMap, log): Promise<Uint8Array> }
lintRegion(path, source): Issue[];  generateProject(spec, forge, regions): Promise<FileMap>;  verifyPackage(bytes, forge): Promise<void>
// @visual-forge/agent-bridge
runTask(store, config, task): Promise<TaskResult>
// @visual-forge/test-publisher
generateTestProject({ spec, rows, slotPackage }): Promise<FileMap>
```

## Milestones and their checks

- [x] **1. Spec and kernel** - `packages/spec`, `packages/kernel`, `packages/dummy-data`, three examples, bare preview page. *Check:* unit tests; headless browser tests for render, click, brush, landing, contained failure.
- [x] **2. Builder** - `packages/visual-template`, `packages/builder`, `packages/store`, CLI `new`, `validate`, `build`, `doctor`. *Check:* gate tests; all three examples build and pass verify.
- [x] **3. Pretend report** - `packages/fake-host`. *Check:* browser tests: cross-filter both ways, brush filters companions, theme and empty switches.
- [x] **4. Studio** - `apps/server`, `apps/studio`: Start (sketch), Refine, Test, Build, undo. *Check:* drive sketch to `.pbiviz` in a browser.
- [x] **5. Agent bridge and skill** - `packages/agent-bridge`, Candidates screen, `skills/visual-forge/SKILL.md`. *Check:* fake-agent tests; one live run with a real agent.
- [ ] **6. Real report test** (Desktop done, service not run) - `packages/test-publisher`, Desktop path, then service path. *Check:* open the range slicer in Power BI Desktop. Service publishing needs Tommy's go-ahead before it touches a workspace.
- [x] **7. Custom regions** - `custom-region` task, lint, sandbox checks.

After each: record the outcome of any section 16 check in the spec.
