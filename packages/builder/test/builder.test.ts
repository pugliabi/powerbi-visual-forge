import { describe, expect, it } from 'vitest';
import JSZip from 'jszip';
import type { LayoutSpec } from '@visual-forge/spec';
import { buildVisual, bundleRegions, capabilities, generateProject, lintRegion, slotPackage, SLOT_GUID, validateAll, verifyPackage, type ForgeFile, type Packager } from '../src/index.ts';
import { example, EXAMPLES } from '../../../tests/examples.ts';

const forge: ForgeFile = { formatVersion: 1, name: 'my-visual', displayName: 'My visual', guid: 'myVisual0123456789ABCDEF', version: '1.0.0.0', supportUrl: 'https://example.com', author: { name: 'A', email: 'a@example.com' } };

async function fakePackage(guid = forge.guid, name = 'myvisual'): Promise<Uint8Array> {
  const zip = new JSZip();
  zip.file('package.json', JSON.stringify({ visual: { guid, name }, resources: [{ resourceId: 'rId0', file: `resources/${guid}.pbiviz.json` }] }));
  zip.file(`resources/${guid}.pbiviz.json`, JSON.stringify({ visual: { guid, name }, content: { js: `var ${guid}=1` } }));
  return zip.generateAsync({ type: 'uint8array' });
}

describe('capabilities', () => {
  it('has one role per field, a table mapping and a property per setting', () => {
    const c = capabilities(example('range-slicer-line')) as any;
    expect(c.dataRoles.map((r: any) => [r.name, r.kind])).toEqual([['date', 'Grouping'], ['value', 'Measure'], ['series', 'Grouping']]);
    expect(c.dataViewMappings[0].table.rows.select).toEqual([{ for: { in: 'date' } }, { for: { in: 'value' } }, { for: { in: 'series' } }]);
    expect(c.objects.general.properties.filter).toEqual({ type: { filter: true } });
    expect(Object.keys(c.objects.settings.properties)).toEqual(['showTitle', 'accent', 'labelSize']);
    expect(c.privileges).toEqual([]);
    // Power BI ignores selections from a visual that declares a filter, so only a brushing visual does.
    expect((capabilities(example('bar-target')) as any).objects.general).toBeUndefined();
  });
  it('names a role after its well, and lets a well take several fields', () => {
    const c = capabilities(example('measures-lines')) as any;
    expect(c.dataRoles.map((r: any) => r.displayName)).toEqual(['Date', 'Measures']);
    expect(c.dataViewMappings[0].conditions).toEqual([{ date: { max: 1 }, measures: { max: 6 } }]);
    expect(c.dataViewMappings[0].table).toBeDefined();
    expect(c.drilldown).toBeUndefined();
  });
  it('gives a hierarchy the categorical mapping and the drill buttons', () => {
    const c = capabilities(example('drill-columns')) as any;
    expect(c.drilldown).toEqual({ roles: ['category'] });
    expect(c.dataViewMappings[0].table).toBeUndefined();
    expect(c.dataViewMappings[0].categorical.categories.for).toEqual({ in: 'category' });
    expect(c.dataViewMappings[0].categorical.values.select).toEqual([{ for: { in: 'values' } }]);
    expect(c.dataViewMappings[0].conditions).toEqual([{ values: { max: 1 } }]);
  });
});

describe('generateProject', () => {
  it.each(EXAMPLES)('embeds %s and the shared kernel', async name => {
    const files = await generateProject(example(name), forge, {});
    expect(String(files['src/generated.ts'])).toContain(JSON.stringify(example(name).name));
    expect(files['vendor/kernel.js']!.length).toBeGreaterThan(100_000);
    const meta = JSON.parse(String(files['pbiviz.json']));
    expect(meta.visual).toMatchObject({ guid: forge.guid, name: 'myvisual', displayName: 'My visual' });
  });
});

describe('verify gate', () => {
  it('accepts a match and rejects a wrong GUID, name or file', async () => {
    await verifyPackage(await fakePackage(), forge);
    await expect(verifyPackage(await fakePackage('other'), forge)).rejects.toThrow(/GUID/);
    await expect(verifyPackage(await fakePackage(forge.guid, 'x'), forge)).rejects.toThrow(/name/);
    await expect(verifyPackage(new Uint8Array([1, 2]), forge)).rejects.toThrow(/does not open/);
  });
  it('makes a slot build that differs only in its GUID', async () => {
    const slot = await slotPackage(await fakePackage(), forge, SLOT_GUID);
    await verifyPackage(slot, { ...forge, guid: SLOT_GUID });
    const js = JSON.parse(await (await JSZip.loadAsync(slot)).file(`resources/${SLOT_GUID}.pbiviz.json`)!.async('string')).content.js;
    expect(js).toBe(`var ${SLOT_GUID}=1`);
  });
});

describe('buildVisual', () => {
  it('stops at the first failed gate and never packages', async () => {
    let packaged = 0;
    const packager: Packager = { package: async () => { packaged++; return fakePackage(); } };
    const bad = structuredClone(example('kpi-sparkline')) as LayoutSpec;
    bad.regions[0]!.box.w = 2;
    await expect(buildVisual(bad, forge, {}, packager)).rejects.toMatchObject({ gate: 'layout' });
    expect(packaged).toBe(0);
    await buildVisual(example('kpi-sparkline'), forge, {}, packager);
    expect(packaged).toBe(1);
  });
  it('needs the module of a custom region', async () => {
    const spec = structuredClone(example('kpi-sparkline'));
    spec.regions.push({ id: 'c', type: 'custom', box: { x: 0, y: 0, w: 1, h: 1 }, module: 'regions/c.ts' });
    expect((await validateAll(spec, {})).map(i => i.message)).toEqual(['is named by a custom region but does not exist']);
  });
});

const good = `
import * as d3 from 'd3';
import { scaleLinear } from 'd3';
import type { KernelContext, RegionModule } from '@visual-forge/kernel';
export const render: RegionModule['render'] = (el, region, ctx: KernelContext) => {
  const x = scaleLinear().domain([0, d3.max(ctx.rows, r => r.value as number) ?? 1]).range([0, el.clientWidth]);
  const svg = d3.select(el).append('svg').attr('width', el.clientWidth);
  svg.selectAll('rect').data(ctx.rows).join('rect').attr('width', d => x(d.value as number)).on('click', (_e, d) => ctx.select([d.__row], false));
  const parent = svg.node(); void parent;
};`;

describe('lintRegion', () => {
  it('accepts a normal D3 module', async () => expect(await lintRegion('regions/a.ts', good)).toEqual([]));

  it.each([
    ['fetch', `fetch('/x')`, /"fetch"/],
    ['an aliased global', `const g = globalThis; g['fe' + 'tch']('/x')`, /"globalThis"/],
    ['eval', `eval('1')`, /"eval"/],
    ['the Function constructor', `(() => {}).constructor('return 1')()`, /constructor/],
    ['a computed constructor', `(() => {})['constructor']('return 1')()`, /constructor/],
    ['a property name built from strings', `const k = el.id; (() => {})[k + 'structor']('x')`, /from strings/],
    ['dynamic import', `import('https://x.test/a.js')`, /dynamic import/],
    ['d3 loaders', `d3.json('x')`, /d3\.json/],
    ['the page', `document.body.textContent = ''`, /"document"/],
    ['climbing out of the element', `el.parentNode.remove()`, /parentNode/],
    ['a whole-page select', `d3.select('body').remove()`, /whole page/],
    ['an image beacon', `d3.select(el).append('img').attr('src', 'x')`, /<img>[\s\S]*src/],
    ['raw HTML', `el.innerHTML = '<b>'`, /innerHTML/],
    ['timers with text', `setTimeout('alert(1)', 1)`, /setTimeout/],
  ])('rejects %s', async (_what, body, message) => {
    const issues = await lintRegion('regions/a.ts', `import * as d3 from 'd3';\nexport function render(el: HTMLElement) { ${body}; void d3; }`);
    expect(issues.map(i => i.message).join('\n')).toMatch(message);
  });

  it('rejects other imports and a missing render', async () => {
    const issues = (await lintRegion('regions/a.ts', `import x from 'lodash'; x();`)).map(i => i.message).join('\n');
    expect(issues).toMatch(/"lodash"/);
    expect(issues).toMatch(/render/);
    expect((await lintRegion('regions/a.ts', 'export function {'))[0]!.message).toMatch(/does not parse/);
  });

  it('bundles modules under their paths', async () => {
    expect(await bundleRegions({ 'regions/a.ts': good }, 'iife')).toContain('"regions/a.ts"');
    expect(await bundleRegions({}, 'esm')).toMatch(/export/);
  });
});
