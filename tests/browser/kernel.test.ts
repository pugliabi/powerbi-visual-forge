import type { LayoutSpec } from '@visual-forge/spec';
import type { Page } from 'playwright';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { example, EXAMPLES, recipe, RECIPES } from '../examples.ts';
import { bundle, closeBrowser, openPage } from './harness.ts';

/** A bare page: the kernel, dummy rows, and a context that records calls. */
const entry = `
import * as kernel from '@visual-forge/kernel';
import { generateRows } from '@visual-forge/dummy-data';
import { sampleColumns } from '@visual-forge/spec';
const w = window;
w.calls = [];
w.draw = (spec, o = {}) => new Promise(done => {
  w.calls.length = 0;
  const log = name => (...args) => { w.calls.push([name, ...args]); };
  const rows = o.empty ? [] : generateRows(spec.fields).map((r, i) => ({ ...r, __row: i }));
  w.rows = rows;
  const ctx = { rows, fields: sampleColumns(spec.fields), viewport: { width: spec.canvas.width * (o.size ?? 1), height: spec.canvas.height * (o.size ?? 1) }, selected: o.selected, theme: kernel.lightTheme, settings: o.settings ?? {}, signalRendered: done };
  for (const n of ['select','clearSelection','applyRangeFilter','clearFilter','showTooltip','hideTooltip','showContextMenu']) ctx[n] = log(n);
  kernel.render(document.getElementById('v'), spec, ctx, {
    'regions/bad.ts': { render() { throw new Error('boom'); } },
    'regions/dots.ts': { render(el, region, c) {
      for (const r of c.rows) { const b = document.createElement('button'); b.textContent = c.selected.includes(r.__row) ? 'on' : 'off'; b.onclick = e => c.select([r.__row], e.ctrlKey); el.append(b); }
    } },
  });
});
w.calledWith = name => w.calls.filter(c => c[0] === name);
`;

let page: Page;
beforeAll(async () => {
  page = await openPage();
  // The CSP proves the interpreter works: without 'unsafe-eval' any generated code would fail.
  await page.setContent(`<meta http-equiv="Content-Security-Policy" content="script-src 'unsafe-inline'"><div id="v"></div>`);
  await page.addScriptTag({ content: await bundle(entry) });
});
afterAll(closeBrowser);

const draw = (spec: LayoutSpec, o = {}) => page.evaluate(([s, opts]) => (window as any).draw(s, opts), [spec, o] as const);
const called = (name: string): Promise<any[]> => page.evaluate(n => (window as any).calledWith(n), name);

describe('kernel in a browser with eval blocked', () => {
  it.each(RECIPES)('draws the %s recipe at any size, and a click selects', async name => {
    const spec = recipe(name);
    for (const size of [1, 0.4]) {
      await draw(spec, { size });
      expect(await page.locator('[data-vf-state=error]').allInnerTexts()).toEqual([]);
      expect(await page.locator('[data-vf-region] svg .role-mark path, [data-vf-region] svg .role-mark line').count()).toBeGreaterThan(2);
      const spill = await page.evaluate(() => [...document.querySelectorAll('[data-vf-region] svg')].map(s => s.getBoundingClientRect().width - s.parentElement!.getBoundingClientRect().width));
      expect(Math.max(...spill)).toBeLessThanOrEqual(4);
    }
    await draw(spec);
    // Any mark that stands for data. Totals and averages stand for all rows and select nothing.
    for (const mark of await page.locator('.mark-symbol.role-mark path, .mark-rect.role-mark path').all()) {
      await mark.click({ force: true });
      if ((await called('select')).length) break;
    }
    expect((await called('select')).length).toBeGreaterThan(0);
  });

  it('keeps gains on the right and losses on the left when there is little room', async () => {
    await draw(recipe('variance'), { size: 0.4 });
    const sides = await page.evaluate(() => {
      const region = document.querySelector('[data-vf-region=diff]')!;
      const zero = region.querySelector('.mark-rule line')!.getBoundingClientRect().x;
      return [...region.querySelectorAll('.mark-rect path')].map(b => { const r = b.getBoundingClientRect(); const d = (b as any).__data__.datum.diff; return d === 0 || (d > 0) === (r.x + r.width / 2 > zero); });
    });
    expect(sides).toHaveLength(6);
    expect(sides.every(Boolean)).toBe(true);
  });

  it.each([['variance', ['amount', 'diff', 'pct']]])('puts the same name on the same row in every panel of %s', async (name, panels) => {
    await draw(recipe(name));
    const orders = await page.evaluate(ids => ids.map(id => {
      const marks = [...document.querySelectorAll(`[data-vf-region=${id}] .mark-rect.role-mark path, [data-vf-region=${id}] .mark-symbol.role-mark path`)] as any[];
      return [...new Set(marks.map(m => [m.getBoundingClientRect().y + m.getBoundingClientRect().height / 2, m.__data__.datum.product] as [number, string]).sort((a, b) => a[0] - b[0]).map(m => m[1]))];
    }), panels);
    expect(orders[0]).toHaveLength(6);
    for (const o of orders) expect(o).toEqual(orders[0]);
  });

  it.each([{ field: 'sales', op: 'sum', order: 'descending' }, '-x'])('keeps the order %j when a layer filters, which Vega-Lite would drop', async sort => {
    const spec = structuredClone(recipe('lollipop')) as any;
    delete spec.regions[1].chart;
    spec.regions[1].vegaLite = {
      encoding: { y: { field: 'product', type: 'nominal', sort }, x: { field: 'sales', type: 'quantitative' } },
      layer: [{ mark: 'bar' }, { transform: [{ filter: 'datum.sales > 300' }], mark: 'text', encoding: { text: { field: 'product' } } }],
    };
    await draw(spec);
    const widths = await page.locator('[data-vf-region=main] .mark-rect.role-mark path').evaluateAll(bars => bars.map(b => b.getBoundingClientRect()).sort((a, b) => a.y - b.y).map(r => r.width));
    expect(widths).toHaveLength(6);
    expect(widths).toEqual([...widths].sort((a, b) => b - a));
  });

  it('dims the rest when a summed mark is picked', async () => {
    await draw(recipe('dumbbell'), { selected: [0] });
    const lit = await page.locator('[data-vf-region=main] .mark-symbol.role-mark path').evaluateAll(ps => ps.map(p => Number((p as any).__data__.opacity)));
    expect(new Set(lit)).toEqual(new Set([1, 0.3]));
  });

  it.each(EXAMPLES)('draws every region of %s', async name => {
    const spec = example(name);
    await draw(spec);
    expect(await page.locator('[data-vf-region]').count()).toBe(spec.regions.length);
    expect(await page.locator('[data-vf-state=error]').count()).toBe(0);
    expect(await page.locator('svg .mark-group, svg path, svg rect').count()).toBeGreaterThan(0);
    await page.locator('#v').screenshot({ path: `test-results/${name}.png` });
  });

  it('click on a bar selects its row, click again clears', async () => {
    await draw(example('bar-target'));
    await page.locator('.mark-rect path').nth(2).click();
    await expect.poll(() => called('select')).toHaveLength(1);
    const [, rows, multi] = (await called('select'))[0]!;
    const label = await page.evaluate(i => (window as any).rows[i].category, rows[0]);
    expect(rows).toHaveLength(1);
    expect(multi).toBe(false);
    expect(await page.locator('.mark-rect path').nth(2).getAttribute('aria-label')).toContain(label);
    await page.waitForTimeout(100);
    await page.locator('.mark-rect path').nth(2).click();
    await expect.poll(() => called('clearSelection')).toHaveLength(1);
  });

  it('click on a line point selects the rows behind it', async () => {
    const spec = structuredClone(example('range-slicer-line')) as any;
    delete spec.regions[2].chart.encoding.color;
    await draw(spec);
    const point = (await page.locator('.mark-symbol path').nth(20).boundingBox())!;
    await page.mouse.click(point.x + point.width / 2, point.y + point.height / 2);
    await expect.poll(() => called('select')).toHaveLength(1);
    const [, rows] = (await called('select'))[0]!;
    expect(rows).toHaveLength(3);
    expect(await page.evaluate(r => new Set(r.map((i: number) => +(window as any).rows[i].date)).size, rows)).toBe(1);
  });

  it('a drag calls applyRangeFilter once with the range, and a click clears it', async () => {
    await draw(example('range-slicer-line'));
    const box = (await page.locator('[data-vf-region=main] svg').boundingBox())!;
    const at = (f: number) => box.x + box.width * f;
    const y = box.y + box.height * 0.5;
    await page.mouse.move(at(0.3), y);
    await page.mouse.down();
    await page.mouse.move(at(0.4), y, { steps: 4 });
    await page.mouse.move(at(0.6), y, { steps: 4 });
    await page.mouse.up();
    await page.waitForTimeout(150);
    const calls = await page.evaluate(() => (window as any).calledWith('applyRangeFilter').map(([, f, a, b]: any) => [f, +a, +b]));
    expect(calls).toHaveLength(1);
    const [field, min, max] = calls[0];
    const start = +new Date(2026, 0, 1), span = 47 * 864e5;
    expect(field).toBe('date');
    expect((min - start) / span).toBeGreaterThan(0.18);
    expect((min - start) / span).toBeLessThan(0.36);
    expect((max - start) / span).toBeGreaterThan(0.5);
    expect((max - start) / span).toBeLessThan(0.68);
    expect(await called('select')).toHaveLength(0);
    await page.mouse.click(at(0.8), box.y + box.height * 0.2);
    await page.waitForTimeout(150);
    expect(await called('clearFilter')).toEqual([['clearFilter', 'date']]);
  });

  it('hover shows the mark values and right click opens the context menu', async () => {
    await draw(example('bar-target'));
    const bar = page.locator('.mark-rect path').first();
    await bar.hover();
    const [, , , , items] = (await called('showTooltip'))[0]!;
    // The names of the fields in the wells, not of the wells.
    expect(items.map((i: any) => i.name)).toEqual(['Product', 'Sales', 'Sales target']);
    await bar.click({ button: 'right' });
    expect((await called('showContextMenu'))[0]![1]).toBeTypeOf('number');
  });

  it('no rows draws the landing state with the fields', async () => {
    await draw(example('range-slicer-line'), { empty: true });
    expect(await page.locator('#v').getAttribute('data-vf-state')).toBe('landing');
    expect(await page.locator('#v').innerText()).toMatch(/Date[\s\S]*Value[\s\S]*Series \(optional\)/);
  });

  it('contains a region that throws', async () => {
    const spec = structuredClone(example('kpi-sparkline'));
    spec.regions.push({ id: 'bad', type: 'custom', box: { x: 0, y: 0, w: 0.2, h: 0.2 }, module: 'regions/bad.ts' });
    await draw(spec);
    expect(await page.locator('[data-vf-region=bad]').innerText()).toBe('boom');
    expect(await page.locator('[data-vf-state=error]').count()).toBe(1);
    expect(await page.locator('[data-vf-region=spark] svg').count()).toBe(1);
  });

  // Power BI focuses a visual on mouse down and sends an update before mouse up.
  it('survives an update between mouse down and mouse up', async () => {
    const spec = example('range-slicer-line');
    await draw(spec);
    const p = (await page.locator('.mark-symbol path').nth(60).boundingBox())!;
    const row = await page.locator('.mark-symbol path').nth(60).evaluate(e => (e as any).__data__.datum.__row);
    await page.mouse.move(p.x + p.width / 2, p.y + p.height / 2);
    await page.mouse.down();
    const redraw = draw(spec);
    await page.waitForTimeout(80);
    await page.mouse.up();
    await redraw;
    expect((await called('select')).map(c => c.slice(1))).toEqual([[[row], false]]);

    await draw(spec);
    const box = (await page.locator('[data-vf-region=main] svg').boundingBox())!;
    await page.mouse.move(box.x + box.width * 0.3, box.y + box.height * 0.5);
    await page.mouse.down();
    const again = draw(spec);
    await page.waitForTimeout(80);
    await page.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.5, { steps: 5 });
    await page.mouse.up();
    await again;
    expect(await called('applyRangeFilter')).toHaveLength(1);
  });

  it('a click beside a point picks the nearest one, never the first of the line', async () => {
    const spec = example('range-slicer-line');
    await draw(spec);
    const path = page.locator('.mark-symbol path').nth(35);
    const p = (await path.boundingBox())!;
    const row = await path.evaluate(e => (e as any).__data__.datum.__row);
    await page.mouse.click(p.x + p.width / 2 + 2, p.y - 4);
    await expect.poll(async () => (await called('select'))[0]?.[1]).toEqual([row]);
    // Far from every point is empty space: it clears.
    await page.waitForTimeout(100);
    const box = (await page.locator('[data-vf-region=main] svg').boundingBox())!;
    await page.mouse.click(box.x + box.width * 0.5, box.y + box.height - 45);
    await expect.poll(() => called('clearSelection')).toHaveLength(1);
  });

  it('a custom region sees its own selection, and a click outside clears it', async () => {
    const spec = structuredClone(example('bar-target'));
    spec.regions[1] = { id: 'dots', type: 'custom', box: spec.regions[1]!.box, module: 'regions/dots.ts' };
    await draw(spec);
    const dots = () => page.locator('[data-vf-region=dots] button').allInnerTexts();
    await page.locator('[data-vf-region=dots] button').nth(2).click();
    await expect.poll(dots).toEqual(['off', 'off', 'on', 'off', 'off', 'off']);
    await page.locator('[data-vf-region=dots] button').nth(0).click({ modifiers: ['Control'] });
    await expect.poll(dots).toEqual(['on', 'off', 'on', 'off', 'off', 'off']);
    await page.locator('[data-vf-region=title]').click();
    await expect.poll(dots).toEqual(Array(6).fill('off'));
    expect((await called('select')).length).toBe(2);
    expect((await called('clearSelection')).length).toBe(1);
  });

  it('a toggle hides its region', async () => {
    await draw(example('range-slicer-line'), { settings: { showTitle: false } });
    expect(await page.locator('[data-vf-region=title]').count()).toBe(0);
  });
});
