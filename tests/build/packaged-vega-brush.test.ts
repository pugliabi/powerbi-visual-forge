/** A range dragged on a chart written in Vega-Lite, in a real package: it must reach Power BI as a filter on the column. */
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import JSZip from 'jszip';
import type { Page } from 'playwright';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { generateRows } from '@visual-forge/dummy-data';
import { Forge } from '@visual-forge/server';
import { closeBrowser, openPage } from '../browser/harness.ts';
import { recipe } from '../examples.ts';

let dir: string, page: Page;
const spec = recipe('line') as any;
spec.regions.find((r: any) => r.type === 'chart').interactions = { select: 'point', brush: { axis: 'x', asFilter: true } };

beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), 'vf-pack-vl-'));
  const forge = await Forge.create(dir, { name: 'Trend', fields: spec.fields });
  expect(await forge.save(spec)).toEqual([]);
  const built = await forge.build();
  const guid = (await forge.info()).guid;
  const zip = await JSZip.loadAsync((await forge.store.readBytes(built.path))!);
  const file = JSON.parse(await zip.file(`resources/${guid}.pbiviz.json`)!.async('string'));
  expect(file.capabilities.objects.general.properties.filter).toEqual({ type: { filter: true } });

  page = await openPage();
  await page.setContent(`<meta http-equiv="Content-Security-Policy" content="script-src 'unsafe-inline'"><div id="v"></div>`);
  await page.addScriptTag({ content: 'window.powerbi = window.powerbi || { visuals: { plugins: {} } };' });
  await page.addScriptTag({ content: file.content.js });
  await page.evaluate(([id, data]) => {
    const w = window as any;
    const log: any[] = (w.log = []);
    const call = (name: string) => (...a: any[]) => { log.push([name, ...a]); };
    const color = (value: string) => ({ value });
    const host = {
      eventService: { renderingStarted: call('started'), renderingFinished: call('finished'), renderingFailed: call('failed') },
      createSelectionManager: () => ({ select: call('select'), clear: call('clear'), showContextMenu: call('menu'), registerOnSelectCallback() {} }),
      createSelectionIdBuilder: () => ({ withTable() { return this; }, createSelectionId() { return {}; } }),
      applyJsonFilter: call('filter'),
      tooltipService: { show: call('tip'), hide: call('untip') },
      colorPalette: { isHighContrast: false, foreground: color('#222222'), background: color('#ffffff'), getColor: () => color('#777777') },
    };
    const visual = w.powerbi.visuals.plugins[id].create({ element: document.getElementById('v'), host });
    const columns = [
      { displayName: 'Order Date', queryName: 'Sales.Order Date', roles: { date: true } },
      { displayName: 'Region', queryName: 'Sales.Region', roles: { region: true } },
      { displayName: 'Sum of Sales', queryName: 'Sum(Sales.Sales)', roles: { sales: true } },
    ];
    visual.update({ viewport: { width: 640, height: 360 }, type: 2, jsonFilters: [], dataViews: [{ metadata: { columns }, table: { columns, rows: data.map((r: any) => [r.date, r.region, r.sales]) } }] });
  }, [guid, generateRows(spec.fields)] as const);
  await page.waitForTimeout(400);
}, 600_000);
afterAll(async () => { await closeBrowser(); await rm(dir, { recursive: true, force: true }); });

it('filters the report by the date column', async () => {
  expect(await page.locator('[data-vf-state=error]').allInnerTexts()).toEqual([]);
  const box = (await page.locator('[data-vf-region=main] svg').boundingBox())!;
  await page.mouse.move(box.x + 200, box.y + 100);
  await page.mouse.down();
  await page.mouse.move(box.x + 400, box.y + 100, { steps: 5 });
  await page.mouse.up();
  await page.waitForTimeout(200);
  const calls = await page.evaluate(() => (window as any).log.filter((l: any) => l[0] === 'filter').map((l: any) => JSON.parse(JSON.stringify(l))));
  expect(calls).toHaveLength(1);
  const [, [filter], object, property, action] = calls[0];
  expect([object, property, action]).toEqual(['general', 'filter', 0]);
  expect(filter).toMatchObject({ target: { table: 'Sales', column: 'Order Date' }, logicalOperator: 'And' });
  expect(filter.conditions.map((c: any) => c.operator)).toEqual(['GreaterThanOrEqual', 'LessThanOrEqual']);
  await page.locator('#v').screenshot({ path: 'test-results/packaged-vega-brush.png' });
});
