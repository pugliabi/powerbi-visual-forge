import { describe, expect, it } from 'vitest';
import { parseFields, sketchToSpec, starterSpec, type LayoutSpec, type SketchKind } from '../src/index.ts';
import { validateSpec } from '../src/validate.ts';
import { example, EXAMPLES } from '../../../tests/examples.ts';

const broken = (change: (s: any) => void) => {
  const s = structuredClone(example('range-slicer-line')) as LayoutSpec;
  change(s);
  return validateSpec(s);
};

describe('validateSpec', () => {
  it.each(EXAMPLES)('accepts the %s example', name => expect(validateSpec(example(name))).toEqual([]));

  it.each<[string, string, (s: any) => void, RegExp]>([
    ['schema', 'a missing field list', s => { delete s.fields; }, /fields/],
    ['schema', 'an unknown property', s => { s.regions[0].colour = 'red'; }, /unknown property "colour"/],
    ['schema', 'an unknown region type', s => { s.regions[0].type = 'gauge'; }, /./],
    ['schema', 'a colour name', s => { s.regions[0].style.color = 'red'; }, /./],
    ['schema', 'a setting with no default', s => { delete s.settings[0].default; }, /default/],
    ['schema', 'a chart region with chart and vegaLite', s => { s.regions[2].vegaLite = {}; }, /./],
    ['bindings', 'an undeclared field', s => { s.regions[1].value.field = 'nope'; }, /"nope"/],
    ['bindings', 'an undeclared field in text', s => { s.regions[0].text = '{{field:nope}}'; }, /"nope"/],
    ['bindings', 'an unused required field', s => { s.fields.push({ id: 'cost', displayName: 'Cost', kind: 'measure', type: 'number' }); }, /"cost" is required/],
    ['bindings', 'a brush that filters by text', s => { s.regions[2].chart.encoding.x.field = 'series'; s.fields[0].optional = true; }, /brush can only filter/],
    ['bindings', 'no measures', s => { s.fields = s.fields.filter((f: any) => f.kind === 'category'); }, /one to eight measures/],
    ['layout', 'a box outside the canvas', s => { s.regions[2].box.h = 0.9; }, /outside the canvas/],
    ['layout', 'a zero size region', s => { s.regions[0].box.w = 0; }, /zero size/],
    ['layout', 'a repeated region id', s => { s.regions[1].id = 'title'; }, /used twice/],
    ['settings', 'appliesTo naming no region', s => { s.settings[0].appliesTo = 'nope'; }, /does not exist/],
    ['settings', 'a reference to no setting', s => { s.regions[1].style = { color: { setting: 'nope' } }; }, /"nope"/],
    ['settings', 'a colour that points at a toggle', s => { s.regions[1].style = { color: { setting: 'showTitle' } }; }, /needs a color/],
  ])('%s gate rejects %s', (gate, _what, change, message) => {
    const issues = broken(change);
    expect(issues.length).toBeGreaterThan(0);
    expect(issues.some(i => i.gate === gate && message.test(`${i.path} ${i.message}`))).toBe(true);
  });

  it('reads fields used by a Vega-Lite region and skips derived ones', () => {
    const s = example('bar-target') as any;
    s.regions[1].vegaLite.transform = [{ calculate: 'datum.actual / datum.target', as: 'ratio' }];
    s.regions[1].vegaLite.layer[0].encoding.x.field = 'ratio';
    s.regions[1].vegaLite.layer[1].encoding.x.field = 'bogus';
    expect(validateSpec(s).map(i => i.message).join()).toMatch(/"bogus"/);
    expect(validateSpec(s).map(i => i.message).join()).not.toMatch(/"ratio", which/);
  });
});

describe('sketchToSpec', () => {
  const fieldSets = ['Date:date,Value:number', 'Region:text,Sales:number,Target:number', 'Date:date,Region:text,Product:text,Sales:number', 'Age:number,Count:number'];
  const kinds: SketchKind[] = ['title', 'text', 'kpi', 'rect', 'ellipse', 'rule', 'box', 'bar', 'column', 'line', 'area', 'point', 'arc'];

  it.each(fieldSets)('turns every shape into a valid layout with %s', text => {
    const fields = parseFields(text);
    if (text.startsWith('Age')) fields[0]!.kind = 'category';
    for (const kind of kinds) {
      const spec = sketchToSpec({ canvas: { width: 600, height: 400 }, shapes: [{ id: 'a', kind, box: { x: 0.5, y: 0.5, w: 0.9, h: 0.001 } }] }, fields, 'Test');
      expect(validateSpec(spec), kind).toEqual([]);
    }
    expect(validateSpec(starterSpec('Test', fields))).toEqual([]);
  });

  it('puts plain shapes behind charts', () => {
    const box = { x: 0, y: 0, w: 1, h: 1 };
    const spec = sketchToSpec({ canvas: { width: 600, height: 400 }, shapes: [{ id: 'a', kind: 'bar', box }, { id: 'b', kind: 'rect', box }] }, parseFields('A:text,B:number'), 'T');
    expect(spec.regions.map(r => r.type)).toEqual(['shape', 'chart']);
  });
});

describe('parseFields', () => {
  it('reads names, types and optional marks', () => {
    expect(parseFields('Order Date:date, Net Sales:number,Region:text?')).toEqual([
      { id: 'orderDate', displayName: 'Order Date', kind: 'category', type: 'date' },
      { id: 'netSales', displayName: 'Net Sales', kind: 'measure', type: 'number' },
      { id: 'region', displayName: 'Region', kind: 'category', type: 'text', optional: true },
    ]);
  });
  it('explains a bad type', () => expect(() => parseFields('A:money')).toThrow(/date, text or number/));
});
