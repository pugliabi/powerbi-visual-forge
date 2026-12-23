import { expect, it } from 'vitest';
import JSZip from 'jszip';
import { generateRows } from '@visual-forge/dummy-data';
import { generateTestProject, modelFiles, publishTest } from '../src/index.ts';
import { example } from '../../../tests/examples.ts';

const SLOT = 'slotGuid';
async function slot() {
  const zip = new JSZip();
  zip.file('package.json', JSON.stringify({ visual: { guid: SLOT } }));
  zip.file(`resources/${SLOT}.pbiviz.json`, '{}');
  return zip.generateAsync({ type: 'uint8array' });
}
const spec = example('range-slicer-line');
const project = async () => generateTestProject({ spec, rows: generateRows(spec.fields), slotPackage: await slot() });

it('registers the visual and binds it to the model', async () => {
  const files = await project();
  const report = JSON.parse(String(files['VisualForgeTest.Report/definition/report.json']));
  expect(report.resourcePackages[0]).toMatchObject({ name: SLOT, type: 'CustomVisual' });
  expect(files[`VisualForgeTest.Report/CustomVisuals/${SLOT}/resources/${SLOT}.pbiviz.json`]).toBeDefined();
  const visual = JSON.parse(String(files['VisualForgeTest.Report/definition/pages/visualforgetest/visuals/slot/visual.json'])).visual;
  expect(visual.visualType).toBe(SLOT);
  expect(Object.keys(visual.query.queryState)).toEqual(['date', 'value', 'series']);
  // The model holds the sample fields. The wells keep their own names in the visual.
  expect(visual.query.queryState.value.projections[0].queryRef).toBe('Sum(Data.Sales)');
});

it('fills a well with all its sample fields, and starts a hierarchy at its top level', async () => {
  const drill = example('drill-columns');
  const files = await generateTestProject({ spec: drill, rows: generateRows(drill.fields), slotPackage: await slot() });
  const levels = JSON.parse(String(files['VisualForgeTest.Report/definition/pages/visualforgetest/visuals/slot/visual.json'])).visual.query.queryState.category.projections;
  expect(levels.map((p: any) => [p.nativeQueryRef, p.active ?? false])).toEqual([['Product category', true], ['Product', false]]);
  const many = example('measures-lines');
  const tmdl = String(modelFiles(many, generateRows(many.fields))['definition/tables/Data.tmdl']);
  for (const name of ['Month', 'Sales', "'Sales target'", 'Returns']) expect(tmdl).toContain(`column ${name}`);
  expect(tmdl).not.toContain('column Measures');
});

it('escapes names and values in the model', () => {
  const s = structuredClone(spec);
  s.fields[2]!.sample = [{ displayName: `Bob's "Group"` }];
  const tmdl = String(modelFiles(s, [{ date: new Date(2026, 1, 3), value: 1.5, series: 'a "b"\n#(c)' }, { date: null, value: null, series: null }])['definition/tables/Data.tmdl']);
  expect(tmdl).toContain(`column 'Bob''s "Group"'`);
  expect(tmdl).toContain(`#"Bob's ""Group""" = nullable text`);
  expect(tmdl).toContain('{#datetime(2026, 2, 3, 0, 0, 0), 1.5, "a ""b""#(lf)#(#)(c)"}');
  expect(tmdl).toContain('{null, null, null}');
});

const WS = '11111111-2222-3333-4444-555555555555';
function fakeFabric(options: { existing?: boolean; fail?: boolean } = {}) {
  const calls: { method: string; url: string; body?: any }[] = [];
  const http = (async (url: string, init: RequestInit) => {
    const body = init.body ? JSON.parse(String(init.body)) : undefined;
    calls.push({ method: init.method!, url, body });
    const json = (v: unknown, status = 200, headers = {}) => new Response(JSON.stringify(v), { status, headers });
    if (url.includes('/items?type=')) return json({ value: options.existing ? [{ id: `old${url.split('=')[1]}`, displayName: 'T' }] : [] });
    if (url.endsWith('/items')) return options.fail ? json({ errorCode: 'X', message: 'SDK visuals are disabled' }, 403) : json({}, 202, { 'x-ms-operation-id': body.type });
    if (url.endsWith('/updateDefinition')) return json({});
    if (url.includes('/operations/')) return json(url.endsWith('/result') ? { id: `new${url.split('/').at(-2)}` } : { status: 'Succeeded' });
    if (url.includes('/refreshes?')) return json({ value: [{ status: 'Completed' }] });
    if (url.endsWith('/refreshes')) return new Response(null, { status: 202 });
    return json({ webUrl: 'https://web', embedUrl: 'https://embed' });
  }) as unknown as typeof fetch;
  return { calls, http };
}
const publish = async (f: ReturnType<typeof fakeFabric>, user = true) =>
  publishTest(await project(), { workspaceId: WS, name: 'T', fetch: f.http, token: async () => ({ value: 'tok', user }), pollMs: 1 });

it('creates the model, refreshes it, then creates a report that points at it', async () => {
  const f = fakeFabric();
  expect(await publish(f)).toMatchObject({ modelId: 'newSemanticModel', reportId: 'newReport', embedToken: 'tok' });
  const posts = f.calls.filter(c => c.method === 'POST').map(c => c.url.split('/').at(-1));
  expect(posts).toEqual(['items', 'refreshes', 'items']);
  const pbir = f.calls.findLast(c => c.url.endsWith('/items'))!.body.definition.parts.find((p: any) => p.path === 'definition.pbir');
  expect(Buffer.from(pbir.payload, 'base64').toString()).toContain('semanticmodelid=newSemanticModel');
});
it('updates items it made before, and gives no embed token to a service principal', async () => {
  const f = fakeFabric({ existing: true });
  const out = await publish(f, false);
  expect(out.reportId).toBe('oldReport');
  expect(out.embedToken).toBeUndefined();
  expect(f.calls.some(c => c.method === 'POST' && c.url.endsWith('/items'))).toBe(false);
});
it('passes on why the service said no', async () => {
  await expect(publish(fakeFabric({ fail: true }))).rejects.toThrow(/403.*SDK visuals are disabled/);
  await expect(publishTest({}, { workspaceId: '../x', name: 'T' })).rejects.toThrow(/workspace id/);
});
