import { applyTemplate, fieldsUsed, rebind, templateFrom, type ChartRegion, type ChartTemplate, type Field, type LayoutSpec } from '@visual-forge/spec';
import type { Page } from 'playwright';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { example, EXAMPLES, recipe, RECIPES } from '../examples.ts';
import { bundle, closeBrowser, openPage } from './harness.ts';

const entry = `
import * as kernel from '@visual-forge/kernel';
import { generateRows } from '@visual-forge/dummy-data';
const w = window; w.calls = [];
w.draw = spec => new Promise(done => {
  w.calls.length = 0;
  const log = name => (...args) => { w.calls.push([name, ...args]); };
  const rows = generateRows(spec.fields).map((r, i) => ({ ...r, __row: i }));
  const ctx = { rows, fields: spec.fields, viewport: { width: spec.canvas.width, height: spec.canvas.height }, theme: kernel.lightTheme, settings: {}, signalRendered: done };
  for (const n of ['select','clearSelection','applyRangeFilter','clearFilter','showTooltip','hideTooltip','showContextMenu']) ctx[n] = log(n);
  kernel.render(document.getElementById('v'), spec, ctx, {});
});
w.calledWith = name => w.calls.filter(c => c[0] === name);
`;
let page: Page;
beforeAll(async () => {
  page = await openPage();
  await page.setContent(`<meta http-equiv="Content-Security-Policy" content="script-src 'unsafe-inline'"><div id="v"></div>`);
  await page.addScriptTag({ content: await bundle(entry) });
});
afterAll(closeBrowser);
const draw = (spec: LayoutSpec) => page.evaluate(s => (window as any).draw(s), spec);
const marks = () => page.locator('[data-vf-region] svg .role-mark path, [data-vf-region] svg .role-mark line').count();
const errors = () => page.locator('[data-vf-state=error]').allInnerTexts();
const filters = () => page.evaluate(() => (window as any).calledWith('applyRangeFilter').map((c: any[]) => c[1]));
async function dragAcross() {
  const box = (await page.locator('[data-vf-region] svg').last().boundingBox())!;
  const y = box.y + box.height * 0.5;
  await page.mouse.move(box.x + box.width * 0.35, y);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.5, y, { steps: 4 });
  await page.mouse.move(box.x + box.width * 0.65, y, { steps: 4 });
  await page.mouse.up();
  await page.waitForTimeout(150);
}

const ALL: [string, LayoutSpec][] = [...RECIPES.map(n => [n, recipe(n)] as [string, LayoutSpec]), ...EXAMPLES.map(n => [n, example(n)] as [string, LayoutSpec])];
const MINE: Field[] = [
  { id: 'orderDate', displayName: 'Order date', kind: 'category', type: 'date' },
  { id: 'store', displayName: 'Store', kind: 'category', type: 'text' },
  { id: 'revenue', displayName: 'Revenue', kind: 'measure', type: 'number' },
  { id: 'budget', displayName: 'Budget', kind: 'measure', type: 'number' },
];

it.each(ALL)('%s still draws after every field of its charts is swapped for another', async (_name, spec) => {
  const twins = spec.fields.map(f => ({ ...f, id: `${f.id}2`, displayName: `${f.displayName} two` }));
  const swaps = new Map(spec.fields.map(f => [f.id, `${f.id}2`]));
  const regions = spec.regions.map(r => (r.type === 'chart' ? { ...r, ...(r.chart ? { chart: rebind(r.chart, swaps) } : { vegaLite: rebind(r.vegaLite, swaps) }) } : r));
  for (const r of regions) if (r.type === 'chart') expect(fieldsUsed(r, spec.fields)).toEqual([]);
  await draw({ ...spec, fields: [...spec.fields, ...twins], regions });
  expect(await errors()).toEqual([]);
  expect(await marks()).toBeGreaterThan(2);
}, 25_000);

const templates = RECIPES.map(n => templateFrom(n, 'about', recipe(n))).filter((t): t is ChartTemplate => !!t);
it.each(templates.map(t => [t.name, t] as const))('the %s guide draws on other fields with no agent, or does not fit', async (_name, template) => {
  const region = applyTemplate(template, MINE, { id: 'main', box: { x: 0, y: 0, w: 1, h: 1 } });
  if (!region) return;
  await draw({ specVersion: 1, name: 'x', canvas: { width: 600, height: 360 }, fields: MINE, regions: [region] });
  expect(await errors()).toEqual([]);
  expect(await marks()).toBeGreaterThan(2);
}, 25_000);

it('a range dragged across a Vega-Lite chart filters the report by its date, once', async () => {
  const spec = recipe('line');
  await draw({ ...spec, regions: spec.regions.map(r => (r.type === 'chart' ? { ...r, interactions: { select: 'point', brush: { axis: 'x' } } } as ChartRegion : r)) });
  await dragAcross();
  expect(await filters()).toEqual(['date']);
});

it.each(['waterfall', 'part-to-whole', 'small-multiples', 'heatmap'])('a range asked of the %s guide, which has no axis for one, does nothing and breaks nothing', async name => {
  const spec = recipe(name);
  await draw({ ...spec, regions: spec.regions.map(r => (r.type === 'chart' ? { ...r, interactions: { select: 'point', brush: { axis: 'x' } } } as ChartRegion : r)) });
  await dragAcross();
  expect(await errors()).toEqual([]);
  expect(await filters()).toEqual([]);
  expect(await marks()).toBeGreaterThan(2);
}, 25_000);
