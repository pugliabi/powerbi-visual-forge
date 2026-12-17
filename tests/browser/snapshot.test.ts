import { afterAll, expect, it } from 'vitest';
import { bundleRegions } from '@visual-forge/builder';
import { generateRows } from '@visual-forge/dummy-data';
import { snapshot } from '@visual-forge/fake-host/snapshot';
import { example } from '../examples.ts';
import { closeBrowser, openPage } from './harness.ts';

afterAll(closeBrowser);

/** The colours in each of the four views, as 0xAABBGGRR. A view that is missing has one. */
async function colours(png: Uint8Array, { width: w, height: h }: { width: number; height: number }): Promise<number[][]> {
  const page = await openPage();
  return page.evaluate(async ({ data, w, h }) => {
    const img = new Image();
    img.src = `data:image/png;base64,${data}`;
    await img.decode();
    const canvas = new OffscreenCanvas(img.width, img.height);
    const g = canvas.getContext('2d')!;
    g.drawImage(img, 0, 0);
    const at = [[24, 38, w, h], [48 + w, 38, w / 2, h / 2], [24, 88 + h, w, h], [48 + w, 88 + h, w, h]] as const;
    return at.map(([x, y, vw, vh]) => [...new Set(new Uint32Array(g.getImageData(x + 3, y + 3, vw - 6, vh - 6).data.buffer))]);
  }, { data: Buffer.from(png).toString('base64'), w, h });
}

it('draws all four views, every time, also side by side', async () => {
  const spec = example('range-slicer-line');
  const pictures = await Promise.all([1, 2].map(() => snapshot({ spec, rows: generateRows(spec.fields) })));
  for (const p of pictures) for (const n of await colours(p, spec.canvas)) expect(n.length).toBeGreaterThan(5);
});

it('draws custom regions too', async () => {
  const base = example('range-slicer-line');
  const spec = { ...base, regions: [...base.regions.slice(0, 2), { id: 'main', type: 'custom' as const, box: { x: 0, y: 0.3, w: 1, h: 0.7 }, module: 'regions/a.ts', fields: ['date', 'value', 'series'] }] };
  const regionScript = await bundleRegions({ 'regions/a.ts': "export function render(el) { for (const c of ['red', 'lime', 'blue']) { const d = document.createElement('div'); d.style.cssText = 'height:20px;background:' + c; el.append(d); } }" }, 'iife');
  for (const view of await colours(await snapshot({ spec, rows: generateRows(spec.fields), regionScript }), spec.canvas)) expect(view).toContain(0xff0000ff);
});
