/** The custom drawings in examples/custom, as real packages run against a mock of the Power BI host with eval blocked. */
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import JSZip from 'jszip';
import type { Page } from 'playwright';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { generateRows } from '@visual-forge/dummy-data';
import { Forge } from '@visual-forge/server';
import type { LayoutSpec } from '@visual-forge/spec';
import { closeBrowser, openPage } from '../browser/harness.ts';

const from = (name: string, file: string) => readFile(new URL(`../../examples/custom/${name}/${file}`, import.meta.url), 'utf8');
const dirs: string[] = [];
let page: Page;
beforeAll(async () => { page = await openPage(); });
afterAll(async () => { await closeBrowser(); for (const d of dirs) await rm(d, { recursive: true, force: true }); });

it.each([['radar', 'radar', 'circle[stroke]'], ['network', 'network', 'circle'], ['correlation', 'matrix', undefined]] as const)(
  'the %s example builds, draws inside Power BI\'s rules and selects through the host', async (name, region, clickable) => {
    const spec = JSON.parse(await from(name, 'spec.json')) as LayoutSpec;
    const dir = await mkdtemp(join(tmpdir(), `vf-custom-${name}-`));
    dirs.push(dir);
    const forge = await Forge.create(dir, { name: spec.name, fields: spec.fields });
    await forge.store.write(`regions/${name}.ts`, await from(name, `regions/${name}.ts`));
    expect(await forge.save(spec)).toEqual([]);
    const built = await forge.build();
    const guid = (await forge.info()).guid;
    const zip = await JSZip.loadAsync((await forge.store.readBytes(built.path))!);
    const file = JSON.parse(await zip.file(`resources/${guid}.pbiviz.json`)!.async('string'));
    expect(file.capabilities.dataRoles.map((r: any) => r.name)).toEqual(spec.fields.map(f => f.id));
    expect(Object.keys(file.capabilities.objects.settings.properties)).toEqual(spec.settings!.map(s => s.id));

    await page.setContent(`<meta http-equiv="Content-Security-Policy" content="script-src 'unsafe-inline'"><div id="v"></div>`);
    await page.addScriptTag({ content: 'window.powerbi = window.powerbi || { visuals: { plugins: {} } };' });
    await page.addScriptTag({ content: file.content.js });
    await page.evaluate(([id, fields, data]) => {
      const w = window as any;
      const log: any[] = (w.log = []);
      const call = (n: string) => (...a: any[]) => { log.push([n, ...a]); };
      const color = (value: string) => ({ value });
      const host = {
        eventService: { renderingStarted: call('started'), renderingFinished: call('finished'), renderingFailed: call('failed') },
        createSelectionManager: () => ({ select: call('select'), clear: call('clear'), showContextMenu: call('menu'), registerOnSelectCallback() {} }),
        createSelectionIdBuilder: () => ({ withTable(_t: unknown, row: number) { (this as any).row = row; return this; }, createSelectionId() { return { row: (this as any).row }; } }),
        applyJsonFilter: call('filter'),
        tooltipService: { show: call('tip'), hide: call('untip') },
        colorPalette: { isHighContrast: false, foreground: color('#222222'), background: color('#ffffff'), getColor: (k: string) => color(['#AA0000', '#00AA00', '#0000AA'][Number(k)] ?? '#777777') },
      };
      const visual = w.powerbi.visuals.plugins[id].create({ element: document.getElementById('v'), host });
      const columns = fields.map((f: any) => ({ displayName: f.displayName, queryName: `T.${f.displayName}`, roles: { [f.id]: true } }));
      visual.update({ viewport: { width: 640, height: 420 }, type: 2, jsonFilters: [], dataViews: [{ metadata: { columns }, table: { columns, rows: data.map((r: any) => fields.map((f: any) => r[f.id])) } }] });
    }, [guid, spec.fields, generateRows(spec.fields)] as const);
    await page.waitForTimeout(500);
    const log = (n: string): Promise<any[]> => page.evaluate(x => (window as any).log.filter((l: any) => l[0] === x).map((l: any) => JSON.parse(JSON.stringify(l))), n);
    expect(await log('failed')).toEqual([]);
    expect(await log('finished')).toHaveLength(1);
    expect(await page.locator('[data-vf-state=error]').allInnerTexts()).toEqual([]);
    expect(await page.locator(`[data-vf-region=${region}] svg`).locator('circle, path, rect').count()).toBeGreaterThan(5);
    await page.locator('#v').screenshot({ path: `test-results/packaged-${name}.png` });
    if (!clickable) return;
    await page.locator(`[data-vf-region=${region}] svg ${clickable}`).first().click({ force: true });
    await expect.poll(() => log('select')).toHaveLength(1);
    expect((await log('select'))[0]![1].length).toBeGreaterThan(0);
  }, 600_000);
