/** Runs the code inside a built .pbiviz against a mock of the Power BI host, with eval blocked. */
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import JSZip from 'jszip';
import type { Page } from 'playwright';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { generateRows } from '@visual-forge/dummy-data';
import { Forge } from '@visual-forge/server';
import { closeBrowser, openPage } from '../browser/harness.ts';
import { example } from '../examples.ts';

let dir: string;
let page: Page;
const spec = structuredClone(example('range-slicer-line')) as any;
spec.regions[2].chart.mark = 'line';
spec.regions.push({ id: 'dot', type: 'custom', box: { x: 0.95, y: 0, w: 0.05, h: 0.05 }, module: 'regions/dot.ts', fields: ['value'] });
spec.settings.push({ id: 'mode', type: 'choice', label: 'Mode', default: 'a', choices: [{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }] });

beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), 'vf-pack-'));
  const forge = await Forge.create(dir, { name: 'Range slicer', fields: spec.fields });
  await forge.store.write('regions/dot.ts', `import { select } from 'd3';
export function render(el: HTMLElement) { select(el).append('svg').append('circle').attr('class', 'my-dot').attr('r', 4); }`);
  expect(await forge.save(spec)).toEqual([]);
  const built = await forge.build();
  const guid = (await forge.info()).guid;
  const zip = await JSZip.loadAsync((await forge.store.readBytes(built.path))!);
  const js = JSON.parse(await zip.file(`resources/${guid}.pbiviz.json`)!.async('string')).content.js;

  page = await openPage();
  await page.setContent(`<meta http-equiv="Content-Security-Policy" content="script-src 'unsafe-inline'"><div id="v"></div>`);
  await page.addScriptTag({ content: 'window.powerbi = window.powerbi || { visuals: { plugins: {} } };' });
  await page.addScriptTag({ content: js });
  const rows = generateRows(spec.fields);
  await page.evaluate(([id, data]) => {
    const w = window as any;
    const log: any[] = (w.log = []);
    const call = (name: string) => (...a: any[]) => { log.push([name, ...a]); };
    const color = (value: string) => ({ value });
    const host = {
      eventService: { renderingStarted: call('started'), renderingFinished: call('finished'), renderingFailed: call('failed') },
      createSelectionManager: () => ({ select: call('select'), clear: call('clear'), showContextMenu: call('menu'), registerOnSelectCallback: (f: unknown) => { w.onSelect = f; } }),
      createSelectionIdBuilder: () => ({ withTable(_t: unknown, row: number) { (this as any).row = row; return this; }, createSelectionId() { return { row: (this as any).row }; } }),
      applyJsonFilter: call('filter'),
      tooltipService: { show: call('tip'), hide: call('untip') },
      colorPalette: { isHighContrast: false, foreground: color('#222222'), background: color('#ffffff'), getColor: (k: string) => color(['#AA0000', '#00AA00', '#0000AA'][Number(k)] ?? '#777777') },
    };
    const visual = w.powerbi.visuals.plugins[id].create({ element: document.getElementById('v'), host });
    const columns = [
      { displayName: 'Order Date', queryName: 'Sales.Order Date', roles: { date: true } },
      { displayName: 'Sum of Value', queryName: 'Sum(Sales.Value)', roles: { value: true }, format: '$#,0' },
      { displayName: 'Series', queryName: 'Sales.Series', roles: { series: true } },
    ];
    w.visual = visual;
    w.update = (o: any = {}) => visual.update({
      viewport: { width: 640, height: 360 }, type: 2, jsonFilters: o.filters ?? [],
      dataViews: o.empty ? [] : [{ metadata: { columns, objects: o.objects }, table: { columns, rows: data.map((r: any) => [r.date, r.value, r.series]) } }],
    });
  }, [guid, rows] as const);
}, 600_000);
afterAll(async () => { await closeBrowser(); await rm(dir, { recursive: true, force: true }); });

const update = async (o = {}) => { await page.evaluate(x => { (window as any).log.length = 0; (window as any).update(x); }, o); await page.waitForTimeout(250); };
const log = (name: string): Promise<any[]> => page.evaluate(n => (window as any).log.filter((l: any) => l[0] === n).map((l: any) => JSON.parse(JSON.stringify(l))), name);

it('draws with host colours and formats, and reports rendering once', async () => {
  await update();
  expect(await log('failed')).toEqual([]);
  expect(await log('started')).toHaveLength(1);
  expect(await log('finished')).toHaveLength(1);
  expect(await page.locator('[data-vf-state=error]').allInnerTexts()).toEqual([]);
  expect(await page.locator('[data-vf-region=total]').innerText()).toContain('$');
  expect(await page.locator('.mark-line path').first().getAttribute('stroke')).toBe('#AA0000');
  expect(await page.locator('.my-dot').count()).toBe(1);
  await page.locator('#v').screenshot({ path: 'test-results/packaged.png' });
});

it('a click filters by the category values of the row, because this visual also brushes', async () => {
  await update();
  const p = (await page.locator('.mark-symbol path').nth(5).boundingBox())!;
  await page.mouse.click(p.x + p.width / 2, p.y + p.height / 2);
  await expect.poll(() => log('filter')).toHaveLength(1);
  expect(await log('select')).toEqual([]);
  const [, filters, , , action] = (await log('filter'))[0]!;
  expect(action).toBe(0);
  expect(filters).toHaveLength(1);
  expect(filters[0]).toMatchObject({ filterType: 6, operator: 'In', target: [{ table: 'Sales', column: 'Order Date' }, { table: 'Sales', column: 'Series' }] });
  expect(filters[0].values).toHaveLength(1);

  // The picked point comes back with the saved filter, and a click on empty space clears it.
  await update({ filters });
  const picked = () => page.locator('.mark-symbol.role-mark path').evaluateAll(els => els.filter(e => e.getAttribute('opacity') !== '0').length);
  expect(await picked()).toBe(1);
  await page.mouse.click(10, 10);
  await expect.poll(async () => (await log('filter'))[0]?.slice(1)).toEqual([null, 'general', 'filter', 1]);
});

it('a brush applies an advanced filter on the bound column and clears it', async () => {
  await update();
  const box = (await page.locator('[data-vf-region=main] svg').boundingBox())!;
  await page.mouse.move(box.x + 200, box.y + 100);
  await page.mouse.down();
  await page.mouse.move(box.x + 400, box.y + 100, { steps: 5 });
  await page.mouse.up();
  await page.waitForTimeout(150);
  const [, [filter], object, property, action] = (await log('filter'))[0]!;
  expect([object, property, action]).toEqual(['general', 'filter', 0]);
  expect(filter).toMatchObject({ target: { table: 'Sales', column: 'Order Date' }, logicalOperator: 'And' });
  expect(filter.conditions.map((c: any) => c.operator)).toEqual(['GreaterThanOrEqual', 'LessThanOrEqual']);

  await update({ filters: [filter] });
  expect((await page.locator('.brush_brush path, .brush_brush').first().boundingBox())!.width).toBeGreaterThan(150);
  await page.mouse.click(box.x + 560, box.y + 60);
  await page.waitForTimeout(150);
  expect((await log('filter'))[0]!.slice(1)).toEqual([null, 'general', 'filter', 1]);
});

it('reads the format pane and offers it back', async () => {
  await update({ objects: { settings: { showTitle: false, accent: { solid: { color: '#123456' } } } } });
  expect(await page.locator('[data-vf-region=title]').count()).toBe(0);
  expect(await page.locator('.mark-line path').first().getAttribute('stroke')).toBe('#123456');
  const model = await page.evaluate(() => JSON.parse(JSON.stringify((window as any).visual.getFormattingModel())));
  const slices = model.cards[0].groups[0].slices;
  expect(slices.map((s: any) => s.control.type)).toEqual(['ToggleSwitch', 'ColorPicker', 'NumUpDown', 'Dropdown']);
  expect(slices[0].control.properties.value).toBe(false);
  expect(slices[1].control.properties.value).toEqual({ value: '#123456' });
});

it('shows the landing page with no data', async () => {
  await update({ empty: true });
  expect(await page.locator('#v').innerText()).toContain('Add these fields');
  expect(await log('finished')).toHaveLength(1);
});
