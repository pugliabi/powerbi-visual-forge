import { expect, it } from 'vitest';
import { fieldListProblem, moveRegion, parseFields, removeRegion, updateRegion } from '../src/index.ts';
import { validateSpec } from '../src/validate.ts';
import { example } from '../../../tests/examples.ts';

it('removing a region drops its settings and frees its fields', () => {
  const s = removeRegion(removeRegion(example('range-slicer-line'), 'title'), 'main');
  expect(s.settings!.map(x => x.id)).toEqual(['accent', 'labelSize']);
  expect(s.fields.find(f => f.id === 'date')!.optional).toBe(true);
  expect(validateSpec(s)).toEqual([]);
  expect(removeRegion(s, 'total')).toBe(s);
});
it('moving a chart to a text axis drops its brush', () => {
  const s = updateRegion(example('range-slicer-line'), 'main', r => {
    if (r.type === 'chart') r.chart!.encoding.x = { field: 'series' };
    return r;
  });
  expect((s.regions[2] as any).chart.interactions).toEqual({ select: 'point' });
  expect(validateSpec(s)).toEqual([]);
});
it('reorders regions and stops at the ends', () => {
  const s = example('range-slicer-line');
  expect(moveRegion(s, 'title', 1).regions.map(r => r.id)).toEqual(['total', 'title', 'main']);
  expect(moveRegion(s, 'title', -1)).toBe(s);
});
it('explains a bad field list', () => {
  expect(fieldListProblem(parseFields('A:text,B:number'))).toBeUndefined();
  expect(fieldListProblem(parseFields('A:text'))).toMatch(/measures/);
  expect(fieldListProblem(parseFields('B:number'))).toMatch(/group by/);
  expect(fieldListProblem(parseFields('A:text,a:number'))).toMatch(/same name/);
});
