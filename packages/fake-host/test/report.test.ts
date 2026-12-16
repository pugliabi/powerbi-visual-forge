import { describe, expect, it } from 'vitest';
import { parseFields } from '@visual-forge/spec';
import { PretendReport } from '../src/report.ts';

const day = (n: number) => new Date(2026, 0, n);
const rows = [1, 2, 3].flatMap(d => ['A', 'B'].map(s => ({ date: day(d), series: s, value: d * (s === 'A' ? 1 : 10) })));
const make = () => new PretendReport(parseFields('Date:date,Series:text,Value:number'), rows);
const totals = (r: PretendReport) => r.bars().map(b => b.total);

describe('PretendReport', () => {
  it('filters the companions by what is picked in the visual', () => {
    const r = make();
    r.visualRows();
    r.selectInVisual([2], false);
    expect(totals(r)).toEqual([0, 2, 0]);
    r.selectInVisual([3], true);
    expect(totals(r)).toEqual([0, 22, 0]);
    r.clearVisual();
    expect(totals(r)).toEqual([11, 22, 33]);
  });
  it('filters the visual by the bar chart and the slicer', () => {
    const r = make();
    r.selectBar(day(2));
    expect(r.visualRows().map(x => [x.series, x.__row])).toEqual([['A', 0], ['B', 1]]);
    r.toggleSlicer('B');
    expect(r.visualRows().map(x => x.value)).toEqual([20]);
    r.selectBar(day(2));
    expect(r.visualRows()).toHaveLength(3);
  });
  it('maps rows back after filtering, and hands the selection over', () => {
    const r = make();
    r.toggleSlicer('B');
    r.selectBar(day(3));
    r.visualRows();
    r.selectInVisual([0], false);
    expect([...r.picked]).toEqual([5]);
    expect(r.bar).toBeUndefined();
  });
  it('filters the companions by a range', () => {
    const r = make();
    r.setRange('date', [day(2), day(3)]);
    expect(totals(r)).toEqual([0, 22, 33]);
    expect(r.visualRows()).toHaveLength(6);
    r.setRange('date');
    expect(totals(r)).toEqual([11, 22, 33]);
  });
});
