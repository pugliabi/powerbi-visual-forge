/** The three custom drawings in examples/custom: a radar chart, a network chart and a correlation plot. */
import { readFileSync } from 'node:fs';
import type { LayoutSpec } from '@visual-forge/spec';
import type { Page } from 'playwright';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { bundle, closeBrowser, openPage } from './harness.ts';

const load = (name: string): LayoutSpec => JSON.parse(readFileSync(new URL(`../../examples/custom/${name}/spec.json`, import.meta.url), 'utf8'));
const entry = `
import * as kernel from '@visual-forge/kernel';
import { generateRows } from '@visual-forge/dummy-data';
import * as radar from '../../examples/custom/radar/regions/radar.ts';
import * as network from '../../examples/custom/network/regions/network.ts';
import * as correlation from '../../examples/custom/correlation/regions/correlation.ts';
const modules = { 'regions/radar.ts': radar, 'regions/network.ts': network, 'regions/correlation.ts': correlation };
const w = window; w.calls = [];
w.draw = (spec, o = {}) => new Promise(done => {
  w.calls.length = 0;
  const log = name => (...args) => { w.calls.push([name, ...args]); };
  const rows = (o.rows ?? generateRows(spec.fields)).map((r, i) => ({ ...r, __row: i }));
  w.rows = rows;
  const fields = spec.fields.filter(f => !(o.without ?? []).includes(f.id));
  const size = o.size ?? 1;
  const el = document.getElementById('v');
  el.style.width = spec.canvas.width * size + 'px'; el.style.height = spec.canvas.height * size + 'px';
  const ctx = { rows, fields, viewport: { width: spec.canvas.width * size, height: spec.canvas.height * size }, theme: kernel[o.theme ?? 'lightTheme'],
    settings: { ...Object.fromEntries((spec.settings ?? []).map(s => [s.id, s.default])), ...o.settings }, signalRendered: done };
  for (const n of ['select','clearSelection','applyRangeFilter','clearFilter','showTooltip','hideTooltip','showContextMenu']) ctx[n] = log(n);
  kernel.render(el, spec, ctx, modules);
});
w.calledWith = name => w.calls.filter(c => c[0] === name);
`;
let page: Page;
beforeAll(async () => {
  page = await openPage();
  await page.setContent(`<meta http-equiv="Content-Security-Policy" content="script-src 'unsafe-inline'"><div id="v" style="position:relative"></div>`);
  await page.addScriptTag({ content: await bundle(entry) });
});
afterAll(closeBrowser);
const draw = (spec: LayoutSpec, o = {}) => page.evaluate(([s, opts]) => (window as any).draw(s, opts), [spec, o] as const);
const called = (name: string): Promise<any[]> => page.evaluate(n => (window as any).calledWith(n), name);
const errors = () => page.locator('[data-vf-state=error]').allInnerTexts();
const inside = (id: string) => page.locator(`[data-vf-region=${id}] svg`);
const spills = (id: string) => inside(id).evaluate(svg => {
  const box = svg.getBoundingClientRect();
  return [...svg.querySelectorAll('text')].filter(t => { const b = t.getBoundingClientRect(); return b.width && (b.left < box.left - 1 || b.right > box.right + 1 || b.top < box.top - 1 || b.bottom > box.bottom + 1); }).map(t => t.textContent);
});

const CASES = [['radar', 'radar'], ['network', 'network'], ['correlation', 'matrix']] as const;
it.each(CASES)('the %s example draws at every size and in every theme, with no words cut off', async (name, region) => {
  const spec = load(name);
  for (const size of [1, 0.5, 2]) {
    for (const theme of ['lightTheme', 'darkTheme', 'highContrastTheme']) {
      await draw(spec, { size, theme });
      expect(await errors()).toEqual([]);
      expect(await inside(region).locator('circle, path, line, rect').count()).toBeGreaterThan(5);
      expect(await spills(region), `${name} at ${size} in ${theme}`).toEqual([]);
    }
  }
});

it.each(CASES)('the %s example copes with no rows, one row, blanks and a missing optional field', async (name, region) => {
  const spec = load(name);
  const optional = spec.fields.filter(f => f.optional).map(f => f.id);
  const one = { ...Object.fromEntries(spec.fields.map(f => [f.id, f.kind === 'measure' ? 5 : f.type === 'date' ? new Date(2026, 0, 1) : 'A'])) };
  const blanks = [one, { ...one, ...Object.fromEntries(spec.fields.map(f => [f.id, null])) }, { ...one, [spec.fields.find(f => f.kind === 'measure')!.id]: -3 }];
  for (const o of [{ rows: [one] }, { rows: blanks }, { without: optional }]) {
    await draw(spec, o);
    expect(await errors()).toEqual([]);
    expect(await inside(region).count()).toBe(1);
  }
});

it('radar: a dot selects the rows behind it, a series name selects its whole shape, and the format pane changes the drawing', async () => {
  const spec = load('radar');
  await draw(spec);
  expect(await inside('radar').locator('path[stroke-width="2"]').count()).toBe(4); // one shape per region
  await inside('radar').locator('g > circle[stroke]').nth(8).click(); // a real click: nothing may lie over a dot
  const [, rows] = (await called('select'))[0]!;
  expect(rows.length).toBeGreaterThan(0);
  const behind = await page.evaluate(r => r.map((i: number) => [(window as any).rows[i].product, (window as any).rows[i].region]), rows);
  expect(new Set(behind.map((b: string[]) => b.join())).size).toBe(1);
  // The pick dims the other shapes on the redraw.
  expect(await inside('radar').locator('path[opacity="0.25"]').count()).toBe(3);

  await draw(spec, { settings: { grid: 'circles', fill: false, rings: 6 } });
  expect(await inside('radar').locator('g[fill=none] circle').count()).toBeGreaterThan(3);
  expect(await inside('radar').locator('path[fill=none][stroke-width="2"]').count()).toBe(4);
  await draw(spec, { without: ['region'] });
  expect(await inside('radar').locator('path[stroke-width="2"]').count()).toBe(1);
});

it('network: a dot selects every row that touches it, a link its own rows, and small links can be hidden', async () => {
  const spec = load('network');
  const rows = [['Sales', 'Solutions', 42], ['Solutions', 'Engineering', 37], ['Engineering', 'QA', 48], ['QA', 'Engineering', 19], ['Sales', 'Legal', 3]]
    .map(([fromTeam, toTeam, handoffs]) => ({ fromTeam, toTeam, handoffs }));
  await draw(spec, { rows });
  expect(await inside('network').locator('circle').count()).toBe(5);
  expect(await inside('network').locator('line').count()).toBe(5);
  const dots = await inside('network').locator('circle').evaluateAll(els => els.map(e => Number(e.getAttribute('r'))));
  await inside('network').locator('circle').nth(dots.indexOf(Math.max(...dots))).click({ force: true }); // Engineering, the busiest
  expect((await called('select'))[0]![1].sort()).toEqual([1, 2, 3]);

  await draw(spec, { rows, settings: { minLink: 20, direction: true } });
  expect(await inside('network').locator('g > path').count()).toBe(4); // wedges, without the smallest link
  expect(await inside('network').locator('circle').count()).toBe(4);   // Legal has no link left
  // The same rows give the same picture.
  const where = () => inside('network').locator('circle').evaluateAll(els => els.map(e => [e.getAttribute('cx'), e.getAttribute('cy')]));
  const first = await where();
  await draw(spec, { rows, settings: { minLink: 20, direction: true } });
  expect(await where()).toEqual(first);
});

it('correlation: the numbers are right, and it tells without selecting', async () => {
  const spec = load('correlation');
  // b rises with a exactly, c falls with a exactly, d does not move.
  const rows = [1, 2, 3, 4, 5, 6].map(i => ({ week: new Date(2026, 0, i), sales: i, units: i * 3 + 2, discount: 10 - i, returns: 7, adSpend: [3, 1, 4, 1, 5, 9][i - 1], rainDays: null }));
  await draw(spec, { rows });
  const text = await inside('matrix').locator('text').allTextContents();
  expect(text).toContain('1.00');   // units with sales
  expect(text).toContain('−1.00');  // discount with sales
  expect(text).toContain('–');      // returns never changes, so there is nothing to tell
  expect(text).toContain('0.70');   // ad spend with sales, worked out apart from this code: 19.5 / sqrt(17.5 * 44.83)
  await inside('matrix').locator('g[fill=transparent] rect').first().click({ force: true });
  expect(await called('select')).toEqual([]);
  await inside('matrix').locator('g[fill=transparent] rect').first().hover({ force: true });
  expect((await called('showTooltip')).at(-1)![4]).toEqual([{ name: 'Units and Sales', value: '1.00', color: '#118DFF' }, { name: 'Rows compared', value: '6' }]);

  await draw(spec, { rows, settings: { half: false, shape: 'square', numbers: false } });
  expect(await inside('matrix').locator('rect[rx="2"]').count()).toBeGreaterThan(8);
  expect(await inside('matrix').locator('text').allTextContents()).not.toContain('1.00');
});
