import { expect, it } from 'vitest';
import { tidy } from '../src/edit.ts';
import { applyTemplate, brushAxis, fieldsUsed, fit, rebind, templateFrom, type ChartTemplate } from '../src/template.ts';
import type { ChartRegion, Field, LayoutSpec } from '../src/types.ts';
import { validateSpec } from '../src/validate.ts';
import { example, EXAMPLES, recipe, RECIPES } from '../../../tests/examples.ts';

const MINE: Field[] = [
  { id: 'orderDate', displayName: 'Order date', kind: 'category', type: 'date' },
  { id: 'store', displayName: 'Store', kind: 'category', type: 'text' },
  { id: 'revenue', displayName: 'Revenue', kind: 'measure', type: 'number' },
  { id: 'budget', displayName: 'Budget', kind: 'measure', type: 'number' },
];
const templates = RECIPES.map(n => templateFrom(n, 'about', recipe(n))).filter((t): t is ChartTemplate => !!t);
const named = (name: string) => templates.find(t => t.name === name)!;
const chartOf = (spec: LayoutSpec) => spec.regions.find((r): r is ChartRegion => r.type === 'chart')!;

it('swaps names in fields, lists and expressions, and two fields can change places', () => {
  const chart = { encoding: { x: { field: 'a' }, y: { field: 'b' } }, transform: [{ calculate: "datum.a - datum['b'] + datum.ab", as: 'gap' }, { groupby: ['a', 'ab'] }] };
  expect(rebind(chart, new Map([['a', 'b'], ['b', 'a']]))).toEqual(
    { encoding: { x: { field: 'b' }, y: { field: 'a' } }, transform: [{ calculate: "datum.b - datum['a'] + datum.ab", as: 'gap' }, { groupby: ['b', 'ab'] }] });
});

it('every guide with one chart is a template, and the one with several is not', () => {
  expect(templates.map(t => t.name)).toEqual(RECIPES.filter(n => n !== 'variance'));
});

it.each(templates.map(t => [t.name, t] as const))('the %s guide makes a valid layout on other fields, or says what is missing', (_name, template) => {
  const fitted = fit(template, MINE);
  const region = applyTemplate(template, MINE, { id: 'main', box: { x: 0, y: 0, w: 1, h: 1 } });
  if ('missing' in fitted) { expect(region).toBeUndefined(); expect(fitted.missing).toMatch(/^another (text field|measure|date)/); return; }
  expect(region!.id).toBe('main');
  for (const f of template.fields) if (!MINE.some(m => m.id === f.id)) expect(JSON.stringify(region!.vegaLite ?? region!.chart)).not.toContain(`"${f.id}"`);
  expect(fieldsUsed(region!, MINE).map(f => f.id).sort()).toEqual([...fitted.swaps.values()].sort());
  expect(validateSpec(tidy({ specVersion: 1, name: 'x', canvas: { width: 600, height: 360 }, fields: MINE, regions: [region!] }))).toEqual([]);
});

it('says what a chart needs in words', () => {
  expect(fit(named('heatmap'), MINE)).toEqual({ missing: 'another text field' });
  expect(fit(named('dumbbell'), MINE.slice(0, 3))).toEqual({ missing: 'another measure' });
  expect(fit(named('line'), MINE.slice(1))).toEqual({ missing: 'a date' });
});

it('hands out the first fitting fields, so what a chart shows now can be kept', () => {
  const kept = applyTemplate(named('waterfall'), [MINE[3]!, ...MINE], { id: 'c', box: { x: 0, y: 0, w: 1, h: 1 } })!;
  expect(fieldsUsed(kept, MINE).map(f => f.id).sort()).toEqual(['budget', 'store']);
});

it('offers a range to drag only along a date or a number to group by', () => {
  expect(brushAxis(chartOf(recipe('line')), recipe('line').fields)).toBe('x');
  expect(brushAxis(chartOf(recipe('bump')), recipe('bump').fields)).toBe('x');
  for (const name of ['waterfall', 'bullet', 'heatmap', 'small-multiples', 'part-to-whole']) expect(brushAxis(chartOf(recipe(name)), recipe(name).fields), name).toBeUndefined();
  for (const name of EXAMPLES) if (chartOf(example(name)).chart?.interactions?.brush) expect(brushAxis(chartOf(example(name)), example(name).fields)).toBe('x');
});

it('a layout with a range on a Vega-Lite chart is valid, and loses the range when the axis stops being a date', () => {
  const spec = recipe('line');
  const withBrush: LayoutSpec = { ...spec, regions: spec.regions.map(r => (r.type === 'chart' ? { ...r, interactions: { select: 'point', brush: { axis: 'x', asFilter: true } } } : r)) };
  expect(validateSpec(withBrush)).toEqual([]);
  expect(chartOf(tidy(withBrush)).interactions?.brush).toEqual({ axis: 'x', asFilter: true });
  const asText: LayoutSpec = { ...withBrush, fields: withBrush.fields.map(f => (f.id === 'date' ? { ...f, type: 'text' } : f)) };
  expect(chartOf(tidy(asText)).interactions).toEqual({ select: 'point' });
});

it('refuses a filtering range on a Vega-Lite chart with no date or number along it', () => {
  const spec = recipe('waterfall');
  const bad: LayoutSpec = { ...spec, regions: spec.regions.map(r => (r.type === 'chart' ? { ...r, interactions: { brush: { axis: 'x' } } } : r)) };
  expect(validateSpec(bad).map(i => i.message).join()).toMatch(/can only filter by a date or number category/);
});
