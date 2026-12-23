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

describe('drill', () => {
  const tree = { Equipment: ['Bikes', 'Helmets'], Kit: ['Jerseys', 'Lights'] };
  const data = Object.entries(tree).flatMap(([c, ps]) => ps.flatMap((p, n) => ['North', 'South'].map(region => ({ category_1: c, category_2: p, region, value: (n + 1) * (c === 'Kit' ? 10 : 1) }))));
  const drill = () => new PretendReport(parseFields('Category:text:hierarchy,Region:text,Value:number'), data);
  const names = (r: PretendReport) => r.fields.map(f => `${f.id}=${f.displayName}`);

  it('starts at the top level, summed', () => {
    const r = drill();
    expect(names(r)).toEqual(['category_1=Product category', 'region=Region', 'value=Value']);
    expect(r.visualRows().map(x => [x.category_1, x.region, x.value])).toEqual([['Equipment', 'North', 3], ['Equipment', 'South', 3], ['Kit', 'North', 30], ['Kit', 'South', 30]]);
    expect([r.canDrillUp, r.canDrillDown]).toEqual([false, true]);
  });
  it('goes to the next level, expands, and comes back up', () => {
    const r = drill();
    r.nextLevel();
    expect(names(r)[0]).toBe('category_1=Product');
    expect(r.visualRows()).toHaveLength(8);
    expect(r.canDrillDown).toBe(false);
    r.drillUp();
    r.expand();
    expect(names(r).slice(0, 2)).toEqual(['category_1=Product category', 'category_2=Product']);
    expect(r.visualRows()[0]).toMatchObject({ category_1: 'Equipment', category_2: 'Bikes', value: 1 });
    r.drillUp();
    expect(r.visualRows()).toHaveLength(4);
    expect(r.canDrillUp).toBe(false);
  });
  it('drills into one item, and filters the companions to it', () => {
    const r = drill();
    r.visualRows();
    r.drillInto(2);
    expect(r.visualRows().map(x => x.category_1)).toEqual(['Jerseys', 'Jerseys', 'Lights', 'Lights']);
    expect(r.companionRows()).toHaveLength(4);
    expect(r.takeReset()).toBe(true);
    expect(r.takeReset()).toBe(false);
  });
  it('picks every row behind a summed one', () => {
    const r = drill();
    r.visualRows();
    r.selectInVisual([0], false);
    expect(r.companionRows().map(x => x.category_2)).toEqual(['Bikes', 'Helmets']);
  });
});
