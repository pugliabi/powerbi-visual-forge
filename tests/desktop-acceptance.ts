/**
 * Manual acceptance, scripted: opens a generated test project in Power BI Desktop and checks that a click
 * cross-filters a core chart and a brush filters it by range. Windows with Power BI Desktop only.
 *
 *   node tests/desktop-acceptance.ts <path to VisualForgeTest.pbip> [screenshot folder]
 *
 * Input goes through the WebView2 debugging port, so it does not move your mouse. It starts its own Desktop and closes only that one.
 */
import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { chromium, type Frame, type Page } from 'playwright';

const [pbip, shots] = process.argv.slice(2);
if (!pbip) throw new Error('Usage: node tests/desktop-acceptance.ts <VisualForgeTest.pbip> [screenshot folder]');
const exe = process.env.PBI_DESKTOP ?? 'C:/Program Files/Microsoft Power BI Desktop/bin/PBIDesktop.exe';
const port = 9300 + Math.floor(Math.random() * 600);
// A browser profile of its own. With the profile of a Desktop that is already open, this one joins that browser and the port never opens.
const profile = process.env.WEBVIEW2_USER_DATA_FOLDER ?? mkdtempSync(join(tmpdir(), 'visual-forge-desktop-'));
const desktop = spawn(exe, [resolve(pbip)], { env: { ...process.env, WEBVIEW2_USER_DATA_FOLDER: profile, WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${port}` }, stdio: 'ignore' });

const MARKS = '.mark-symbol.role-mark path, .mark-rect.role-mark path';
const wait = (ms: number) => new Promise(r => setTimeout(r, ms));
async function until<T>(what: string, seconds: number, probe: () => Promise<T | undefined | false>): Promise<T> {
  for (const end = Date.now() + seconds * 1000; Date.now() < end; await wait(1000)) {
    const got = await probe().catch(() => undefined);
    if (got) return got;
  }
  throw new Error(`Timed out waiting for ${what}.`);
}

class Done extends Error {}
let failed = false;
const check = (name: string, ok: boolean, detail: unknown) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}  ${JSON.stringify(detail)}`); failed ||= !ok; };

// Desktop's own window sometimes stops answering during a refresh. Give up then, and leave nothing behind.
setTimeout(() => {
  console.error('Gave up after 4 minutes.');
  spawnSync('taskkill', ['/pid', String(desktop.pid), '/T', '/F'], { windowsHide: true });
  process.exit(2);
}, 4 * 60_000).unref();

try {
  const browser = await until('Desktop to start', 120, () => chromium.connectOverCDP(`http://127.0.0.1:${port}`));
  const find = async (selector: string): Promise<{ page: Page; frame: Frame } | undefined> => {
    for (const page of browser.contexts().flatMap(c => c.pages())) {
      for (const frame of page.frames()) if (await frame.locator(selector).count().catch(() => 0)) return { page, frame };
    }
    return undefined;
  };
  const loaded = await until('the visual to load', 180, () => find('[data-vf-region], [data-vf-state]'));
  console.log('Visual loaded. Refreshing the data.');
  if (!(await loaded.frame.locator('[data-vf-region]').count())) {
    const button = await until('the refresh button', 30, () => find('text="Refresh now"'));
    await button.frame.locator('text="Refresh now"').first().click({ timeout: 20_000 });
  }
  // The refresh dialog is a page of its own and the report may reload, so look again.
  const { page, frame } = await until('the chart to draw', 120, () => find(`[data-vf-region] svg :is(${MARKS})`));
  await wait(2000);
  const shot = async (name: string) => { if (shots) await page.screenshot({ path: `${shots}/${name}.png` }); };

  // The core column chart's bars, with their heights. A filtered-out bar has no height or is gone.
  const bars = () => page.locator('.visual-columnChart rect.column, .visual-columnChart .column, [class*=columnChart] path.column').evaluateAll(els => els.filter(e => e.getBoundingClientRect().height > 1).length);
  const before = await bars();
  // Everything the visual shows, so a change is seen whatever the layout.
  const drawn = () => frame.locator('[data-vf-region]').first().locator('xpath=..').innerHTML();
  const unfiltered = await drawn();
  check('draws, and the core chart has bars', before > 0, { bars: before });
  await shot('1-drawn');

  const center = async (f: Frame, selector: string, n: number) => { const b = (await f.locator(selector).nth(n).boundingBox())!; return [b.x + b.width / 2, b.y + b.height / 2] as const; };
  const at = Math.floor((await frame.locator(MARKS).count()) / 4);
  await page.mouse.click(...(await center(frame, MARKS, at)));
  await wait(2500);
  const clicked = await bars();
  check('a click cross-filters the core chart', clicked === 1, { bars: clicked });
  await shot('2-clicked');

  await page.mouse.click(...(await center(frame, MARKS, at)));
  await wait(2500);
  const cleared = await bars();
  check('a second click clears it', cleared === before, { bars: cleared });

  const other = await page.locator('.slicerText, .slicer-dropdown-popup, [class*=slicerItem]').first();
  await other.click();
  await wait(3000);
  check('a core slicer filters the visual', (await drawn()) !== unfiltered, {});
  await shot('2b-slicer');
  await other.click();
  await wait(2500);

  if (!(await frame.locator('.brush_brush').count())) { console.log('No brush in this visual.'); process.exitCode = failed ? 1 : 0; throw new Done(); }
  const box = (await frame.locator('[data-vf-chart] svg').first().boundingBox())!;
  const y = box.y + box.height * 0.8;
  await page.mouse.move(box.x + box.width * 0.4, y);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.6, y, { steps: 8 });
  await page.mouse.up();
  await wait(3000);
  const brushed = await bars();
  check('a brush filters it by range', brushed > 0 && brushed < before / 3, { bars: brushed, of: before });
  await shot('3-brushed');
  check('the brush is still drawn', (await frame.locator('.brush_brush').count()) > 0, {});

  // Under the axis, out of reach of any point.
  await page.mouse.click(box.x + box.width * 0.9, box.y + box.height - 3);
  await wait(2500);
  const last = await bars();
  check('a click outside clears the range', last === before, { bars: last });
  await shot('4-cleared');
} catch (e) {
  if (!(e instanceof Done)) {
  console.error(e);
  failed = true;
  }
} finally {
  spawnSync('taskkill', ['/pid', String(desktop.pid), '/T', '/F'], { windowsHide: true });
}
process.exit(failed ? 1 : 0);
