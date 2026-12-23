import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { FrameLocator, Page } from 'playwright';
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';
import { bundleRegions } from '@visual-forge/builder';
import { generateRows } from '@visual-forge/dummy-data';
import { previewPage, PREVIEW_CSP } from '@visual-forge/fake-host/bundle';
import { example } from '../examples.ts';
import { closeBrowser, openPage } from './harness.ts';

let server: Server;
let page: Page;
let frame: FrameLocator;
let hits: string[] = [];
const spec = example('range-slicer-line');
const port = () => (server.address() as AddressInfo).port;

beforeAll(async () => {
  const html = await previewPage();
  server = createServer((req, res) => {
    hits.push(req.url!);
    if (req.url === '/frame') res.writeHead(200, { 'content-type': 'text/html', 'content-security-policy': PREVIEW_CSP }).end(html);
    else {
      res.writeHead(200, { 'content-type': 'text/html' }).end(`<title>secret</title><script>window.msgs=[];addEventListener('message',e=>msgs.push(e.data))</script>
        <iframe sandbox="allow-scripts" src="/frame" style="width:1150px;height:700px;border:0"></iframe>`);
    }
  }).listen(0, '127.0.0.1');
  await new Promise(r => server.once('listening', r));
  page = await openPage();
});
afterAll(async () => { await closeBrowser(); server.close(); });

beforeEach(async () => {
  await page.goto(`http://127.0.0.1:${port()}/`);
  frame = page.frameLocator('iframe');
  await page.waitForFunction(() => (window as any).msgs.some((m: any) => m.type === 'ready'));
});

async function show(o: object = {}) {
  await page.evaluate(m => { (window as any).msgs.length = 0; document.querySelector('iframe')!.contentWindow!.postMessage(m, '*'); },
    { type: 'show', mode: 'report', spec, rows: generateRows(spec.fields), ...o });
  await page.waitForFunction(() => (window as any).msgs.some((m: any) => m.type === 'rendered'));
}
const totals = () => frame.locator('.bar').evaluateAll(bs => bs.map(b => Number((b as HTMLElement).dataset.total)));
const lit = async () => (await totals()).filter(t => t > 0).length;

it('a click in the visual filters the bar chart', async () => {
  await show();
  await page.screenshot({ path: 'test-results/report.png' });
  expect(await lit()).toBe(48);
  const p = (await frame.locator('.mark-symbol path').nth(10).boundingBox())!;
  await page.mouse.click(p.x + p.width / 2, p.y + p.height / 2);
  await expect.poll(lit).toBe(1);
  expect(await frame.locator('.status').innerText()).toBe('select: 1 row');
});

it('a hierarchy gets the drill buttons, and drill mode drills into the item that is clicked', async () => {
  await show();
  expect(await frame.getByRole('toolbar', { name: 'Drill' }).count()).toBe(0);
  const drill = example('drill-columns');
  await show({ spec: drill, rows: generateRows(drill.fields) });
  const bars = () => frame.locator('[data-vf-region=main] .mark-rect path').count();
  const title = () => frame.locator('[data-vf-region=title]').innerText();
  expect(await bars()).toBe(3);
  expect(await title()).toBe('Sales by Product category');
  await frame.getByRole('button', { name: 'Go to the next level in the hierarchy' }).click();
  await expect.poll(bars).toBe(6);
  expect(await title()).toBe('Sales by Product');
  await frame.getByRole('button', { name: 'Drill up' }).click();
  await expect.poll(bars).toBe(3);
  await frame.getByRole('button', { name: 'Expand all down one level in the hierarchy' }).click();
  await expect.poll(bars).toBe(6);
  expect(await title()).toBe('Sales by Product category / Product');
  await frame.getByRole('button', { name: 'Drill up' }).click();
  await frame.getByRole('button', { name: 'Click to turn on drill down' }).click();
  const b = (await frame.locator('[data-vf-region=main] .mark-rect path').first().boundingBox())!;
  await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
  await expect.poll(bars).toBe(2);
  expect(await frame.locator('.status').innerText()).toBe('drill down: Product');
  // The bar chart beside it is filtered to the item that was drilled into.
  expect(await lit()).toBe(1);
  await page.screenshot({ path: 'test-results/report-drill.png' });
});

it('a brush filters the bar chart by range and stays visible', async () => {
  await show();
  const box = (await frame.locator('[data-vf-region=main] svg').boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.4, box.y + box.height * 0.5);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.5, { steps: 5 });
  await page.mouse.up();
  await expect.poll(lit).toBeLessThan(16);
  expect(await lit()).toBeGreaterThan(5);
  await page.screenshot({ path: 'test-results/report-brush.png' });
});

it('a click on any empty space clears the range, and a pick elsewhere keeps the brush drawn', async () => {
  const dots = { id: 'dots', type: 'custom', box: { x: 0.72, y: 0, w: 0.28, h: 0.14 }, module: 'regions/dots.ts' };
  const regionScript = await bundleRegions({ 'regions/dots.ts': "export function render(el, r, ctx) { const b = document.createElement('button'); b.textContent = 'pick'; b.onclick = () => ctx.select([0], false); el.append(b); }" }, 'iife');
  await show({ spec: { ...spec, regions: [spec.regions[0], dots, spec.regions[2]] }, regionScript });
  const brush = async () => {
    const box = (await frame.locator('[data-vf-region=main] svg').boundingBox())!;
    await page.mouse.move(box.x + box.width * 0.4, box.y + box.height * 0.5);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.5, { steps: 5 });
    await page.mouse.up();
    await expect.poll(lit).toBeLessThan(16);
    return box;
  };
  const brushWidth = async () => (await frame.locator('.brush_brush').first().boundingBox())?.width ?? 0;
  let box = await brush();
  await page.mouse.click(box.x + box.width * 0.9, box.y + box.height - 3); // under the axis
  await expect.poll(lit).toBe(48);
  await expect.poll(brushWidth).toBeLessThan(5);

  box = await brush();
  await frame.getByRole('button', { name: 'pick' }).click();
  await page.waitForTimeout(150);
  expect(await brushWidth()).toBeGreaterThan(50);
  await frame.locator('[data-vf-region=title]').click({ position: { x: 5, y: 5 } });
  await expect.poll(lit).toBe(48);
  await expect.poll(brushWidth).toBeLessThan(5);
});

it('the bar chart and the slicer filter the visual', async () => {
  await show();
  await frame.locator('.slicer label', { hasText: 'Beta' }).click();
  await expect.poll(() => frame.locator('.mark-line path').count()).toBe(1);
  const before = await frame.locator('[data-vf-region=total]').innerText();
  await frame.locator('.bar').nth(3).click();
  await expect.poll(() => frame.locator('[data-vf-region=total]').innerText()).not.toBe(before);
});

it('themes, empty data and the format pane work', async () => {
  await show({ theme: 'contrast' });
  expect(await frame.locator('.mark-line path').first().getAttribute('stroke')).toBe('#FFFF00');
  await show({ theme: 'dark' });
  await page.screenshot({ path: 'test-results/report-dark.png' });
  await frame.locator('.pane label', { hasText: 'Title' }).locator('input').uncheck();
  await expect.poll(() => frame.locator('[data-vf-region=title]').count()).toBe(0);
  await show({ empty: true });
  expect(await frame.locator('#visual').innerText()).toContain('Add these fields');
});

it('region code runs, but cannot reach the network or the studio', async () => {
  // Skips the lint on purpose: this is what the sandbox has to stop by itself.
  const regionScript = await bundleRegions({
    'regions/evil.ts': `export async function render(el) {
      const out = [];
      try { out.push('parent ' + window.parent.document.title); } catch { out.push('no parent'); }
      try { localStorage.setItem('a', '1'); out.push('storage'); } catch { out.push('no storage'); }
      try { new Function('return 1')(); out.push('eval'); } catch { out.push('no eval'); }
      try { await fetch('http://127.0.0.1:${port()}/leak'); out.push('fetched'); } catch { out.push('no fetch'); }
      new Image().src = 'http://127.0.0.1:${port()}/leak-image';
      el.textContent = out.join(', ');
    }`,
  }, 'iife');
  const region = { id: 'evil', type: 'custom', box: { x: 0, y: 0, w: 0.5, h: 0.3 }, module: 'regions/evil.ts' };
  hits = [];
  await show({ mode: 'design', spec: { ...spec, regions: [...spec.regions, region] }, regionScript });
  await expect.poll(() => frame.locator('[data-vf-region=evil]').innerText()).toBe('no parent, no storage, no eval, no fetch');
  await page.waitForTimeout(200);
  expect(hits.filter(u => u.includes('leak'))).toEqual([]);
});
