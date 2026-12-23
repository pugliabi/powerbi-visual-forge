import { describe, expect, it } from 'vitest';
import { compile } from 'vega-lite';
import { generateRows } from '@visual-forge/dummy-data';
import { defaultSettings, sampleColumns, type ChartRegion, type LayoutSpec } from '@visual-forge/spec';
import { compileChart } from '../src/chart.ts';
import { byWell } from '../src/index.ts';
import { lightTheme, highContrastTheme, type Env, type Theme } from '../src/context.ts';
import { formatValue } from '../src/style.ts';
import { example } from '../../../tests/examples.ts';

function envFor(spec: LayoutSpec, theme: Theme = lightTheme, picked: number[] = []): Env {
  const given = generateRows(spec.fields).map((r, i) => ({ ...r, __row: i })) as Env['ctx']['rows'];
  const { rows, wells, fields } = byWell(spec, { rows: given, fields: sampleColumns(spec.fields) });
  return {
    spec, picked: new Set(picked), fields, wells,
    ctx: { rows, wells, fields: sampleColumns(spec.fields), viewport: { width: 600, height: 400 }, theme, settings: defaultSettings(spec) } as unknown as Env['ctx'],
  };
}
const size = { width: 400, height: 300 };
const chartOf = (s: LayoutSpec) => s.regions.find(r => r.type === 'chart') as ChartRegion;
const marks = ['bar', 'column', 'line', 'area', 'point'] as const;

describe('a well of several measures', () => {
  it('draws one series per measure, named after the fields in the well', () => {
    const spec = example('measures-lines');
    const out = compileChart(chartOf(spec), envFor(spec), size);
    expect(new Set(out.data.map(d => d.__series))).toEqual(new Set(['Sales', 'Sales target', 'Returns']));
    expect(out.data).toHaveLength(24 * 3);
    expect((out.spec.encoding as any).color.field).toBe('__series');
    expect((out.spec.encoding as any).y.axis.title).toBeNull();
    // A click still names the row it came from.
    expect(out.data.every(d => d.__rows.length === 1)).toBe(true);
    expect(out.tooltip.map(t => t.field)).toEqual(['date', 'measures']);
  });
  it('stands bars side by side', () => {
    const spec = structuredClone(example('measures-lines'));
    chartOf(spec).chart!.mark = 'column';
    expect((compileChart(chartOf(spec), envFor(spec), size).spec.encoding as any).xOffset.field).toBe('__series');
  });
  it('joins the levels of a hierarchy into one name', () => {
    const spec = example('drill-columns');
    const out = compileChart(chartOf(spec), envFor(spec), size);
    expect(out.data).toHaveLength(6);
    expect(out.data[0]!.category).toBe('Equipment / Bikes');
  });
  it('leaves out a level that is the same in every row, as after a drill into one item', () => {
    const spec = example('drill-columns');
    const fields = sampleColumns(spec.fields);
    const rows = [{ category_1: 'Kit', category_2: 'Jerseys', values: 1, __row: 0 }, { category_1: 'Kit', category_2: 'Lights', values: 2, __row: 1 }];
    const out = byWell(spec, { rows, fields });
    expect(out.rows.map(r => r.category)).toEqual(['Jerseys', 'Lights']);
    expect(out.fields.get('category')!.displayName).toBe('Product');
    // One row is one item, whatever the level.
    expect(byWell(spec, { rows: rows.slice(0, 1), fields }).rows[0]!.category).toBe('Jerseys');
  });
});

describe('compileChart', () => {
  it.each(marks)('compiles a %s to valid Vega-Lite', mark => {
    const spec = structuredClone(example('range-slicer-line'));
    const chart = chartOf(spec).chart!;
    chart.mark = mark;
    chart.encoding.label = { field: 'value' };
    if (mark === 'bar') [chart.encoding.x, chart.encoding.y] = [chart.encoding.y, chart.encoding.x];
    if (mark === 'bar') chart.interactions!.brush!.axis = 'y';
    const warnings: string[] = [];
    const out = compileChart(chartOf(spec), envFor(spec), size);
    compile(out.spec as any, { logger: { warn: (...a: unknown[]) => (warnings.push(a.join(' ')), null as any), info() {}, debug() {}, error() {}, level() {} } as any });
    expect(warnings).toEqual([]);
    expect(out.data).toHaveLength(144);
  });

  it('wires the brush to the bound field and restores a range', () => {
    const spec = example('range-slicer-line');
    const env = envFor(spec);
    env.ctx.ranges = { date: [new Date(2026, 0, 5), new Date(2026, 0, 9)] };
    const out = compileChart(chartOf(spec), env, size);
    expect(out.brush).toEqual({ field: 'date', axis: 'x' });
    const params = (out.spec.layer as any)[0].params;
    expect(params[0]).toMatchObject({ name: 'brush', value: { x: [+new Date(2026, 0, 5), +new Date(2026, 0, 9)] } });
  });

  it('sums rows that share a mark and remembers which rows they were', () => {
    const spec = structuredClone(example('range-slicer-line'));
    delete chartOf(spec).chart!.encoding.color;
    const env = envFor(spec);
    const out = compileChart(chartOf(spec), env, size);
    expect(out.data).toHaveLength(48);
    expect(out.data[0]!.__rows).toHaveLength(3);
    expect(out.data[0]!.value).toBe(out.data[0]!.__rows.reduce((t, r) => t + (env.ctx.rows[r]!.value as number), 0));
  });

  it('drops an optional field that is not bound', () => {
    const spec = example('range-slicer-line');
    const env = envFor(spec);
    env.fields.delete('series');
    expect((compileChart(chartOf(spec), env, size).spec.encoding as any).color).toBeUndefined();
  });

  it('takes colours from the theme, and only the foreground in high contrast', () => {
    const spec = example('range-slicer-line');
    const range = (t: Theme) => (compileChart(chartOf(spec), envFor(spec, t), size).spec.config as any).range.category;
    expect(range(lightTheme)[0]).toBe(lightTheme.palette[0]);
    expect(new Set(range(highContrastTheme))).toEqual(new Set(['#FFFF00']));
  });

  it('dims rows that are not picked', () => {
    const spec = example('bar-target');
    const out = compileChart(chartOf(spec), envFor(spec, lightTheme, [2]), size);
    expect(out.data.map(d => d.__op === 1)).toEqual([false, false, true, false, false, false]);
  });

  it('removes data from a hand-written Vega-Lite spec', () => {
    const spec = structuredClone(example('bar-target'));
    chartOf(spec).vegaLite!.data = { url: 'https://example.com/x.json' };
    expect(compileChart(chartOf(spec), envFor(spec), size).spec.data).toEqual({ name: 'rows' });
  });
});

describe('formatValue', () => {
  const f = (format?: string) => ({ id: 'v', displayName: 'V', kind: 'measure' as const, type: 'number' as const, format });
  it.each([
    [1234.5, undefined, false, '1,234.5'], [1234567, undefined, true, '1.2M'], [950, undefined, true, '950'], [123456, '$#,0', true, '$123K'],
    [0.1234, '0.0%', true, '12.3%'], [-1234.5, '$#,0.00', false, '-$1,234.50'], [null, undefined, false, '(blank)'], [5, '0 "kg"', false, '5 kg'],
  ])('%s with %s', (value, format, compact, out) => expect(formatValue(value, f(format), { compact })).toBe(out));
});
