import { describe, expect, it } from 'vitest';
import { generateRows, rowsFromCsv } from '../src/index.ts';
import { parseFields } from '@visual-forge/spec';

const fields = parseFields('Date:date,Series:text,Value:number,Target:number');

describe('generateRows', () => {
  it('gives the same rows for the same seed and others for another', () => {
    expect(generateRows(fields, { seed: 3 })).toEqual(generateRows(fields, { seed: 3 }));
    expect(generateRows(fields, { seed: 3 })).not.toEqual(generateRows(fields, { seed: 4 }));
  });
  it('covers every combination once, in date order', () => {
    const rows = generateRows(fields);
    expect(rows).toHaveLength(48 * 3);
    expect(new Set(rows.map(r => `${+(r.date as Date)}|${r.series}`)).size).toBe(rows.length);
    expect(rows.every((r, i) => !i || +(r.date as Date) >= +(rows[i - 1]!.date as Date))).toBe(true);
  });
  it('keeps a target near its measure and percents below one', () => {
    for (const r of generateRows(fields)) expect(Math.abs((r.target as number) / (r.value as number) - 1)).toBeLessThan(0.2);
    for (const r of generateRows(parseFields('Region:text,Margin %:number'))) expect(r.margin as number).toBeLessThan(1);
  });
});

describe('rowsFromCsv', () => {
  it('matches headers, quotes, currency and percent', () => {
    const rows = rowsFromCsv('\uFEFFseries,DATE,Value,Target\r\n"A, ""x""",2026-01-02,"$1,200",50%\r\n\r\n', fields);
    expect(rows).toEqual([{ date: new Date(2026, 0, 2), series: 'A, "x"', value: 1200, target: 0.5 }]);
  });
  it('names the missing column and the bad line', () => {
    expect(() => rowsFromCsv('Date,Value\n', fields)).toThrow(/Series, Target/);
    expect(() => rowsFromCsv('Date,Series,Value,Target\n2026-01-01,A,x,1', fields)).toThrow(/Line 2.*"x"/);
  });
});

describe('wells', () => {
  it('makes a column per sample field, and numbers for every measure', () => {
    const rows = generateRows(parseFields('Details:text?,Measures:number:many'));
    expect(Object.keys(rows[0]!)).toEqual(['details', 'measures_1', 'measures_2', 'measures_3']);
    for (const r of rows) for (const k of ['measures_1', 'measures_2', 'measures_3']) expect(typeof r[k]).toBe('number');
  });
  it('nests the levels of a hierarchy: a product sits in one category', () => {
    const rows = generateRows(parseFields('Category:text:hierarchy,Value:number'));
    const parents = new Map<unknown, Set<unknown>>();
    for (const r of rows) (parents.get(r.category_2) ?? parents.set(r.category_2, new Set()).get(r.category_2)!).add(r.category_1);
    expect(rows).toHaveLength(6);
    expect([...parents.values()].every(p => p.size === 1)).toBe(true);
    expect(new Set(rows.map(r => r.category_1)).size).toBe(3);
  });
  it('reads a CSV by sample field name', () => {
    const rows = rowsFromCsv('Sales,Units,Returns,Details\n1,2,3,a\n', parseFields('Details:text?,Measures:number:many'));
    expect(rows).toEqual([{ details: 'a', measures_1: 1, measures_2: 2, measures_3: 3 }]);
  });
});
