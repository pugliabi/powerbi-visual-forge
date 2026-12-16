/** The filtering rules of the pretend report. No DOM. */
import type { Field, Row, Value } from '@visual-forge/spec';

const same = (a: Value | undefined, b: Value | undefined) => (a instanceof Date || b instanceof Date ? Number(a) === Number(b) : a === b);
export type Range = [Date | number, Date | number];

export class PretendReport {
  readonly rows: Row[];
  readonly fields: Field[];
  /** The bar companion groups by the first category. */
  readonly barField: Field;
  /** The slicer lists the last text category, or the first category when there is no text. */
  readonly slicerField: Field;
  readonly measure: Field;

  /** Rows picked in the visual, as positions in `rows`. */
  picked = new Set<number>();
  ranges: Record<string, Range> = {};
  bar: Value | undefined;
  slicer: Value[] = [];
  /** Positions in `rows` of the rows the visual last received. */
  private delivered: number[] = [];

  constructor(fields: Field[], rows: Row[]) {
    this.fields = fields;
    this.rows = rows;
    const categories = fields.filter(f => f.kind === 'category');
    this.barField = categories[0]!;
    this.slicerField = categories.findLast(f => f.type === 'text') ?? categories[0]!;
    this.measure = fields.find(f => f.kind === 'measure')!;
  }

  private inBar = (r: Row) => this.bar === undefined || same(r[this.barField.id], this.bar);
  private inSlicer = (r: Row) => !this.slicer.length || this.slicer.some(v => same(v, r[this.slicerField.id]));
  private inRanges = (r: Row) => Object.entries(this.ranges).every(([id, [min, max]]) => Number(r[id]) >= Number(min) && Number(r[id]) <= Number(max));

  /** Selections elsewhere arrive as fewer rows, the way a table-mapped visual sees them in Power BI. */
  visualRows(): (Row & { __row: number })[] {
    this.delivered = this.rows.flatMap((r, i) => (this.inBar(r) && this.inSlicer(r) ? [i] : []));
    return this.delivered.map((i, n) => ({ ...this.rows[i]!, __row: n }));
  }

  /** The visual's own selection and brush filter the companions. */
  companionRows(): Row[] {
    return this.rows.filter((r, i) => (!this.picked.size || this.picked.has(i)) && this.inRanges(r) && this.inSlicer(r));
  }

  selectInVisual(rowIndexes: number[], multi: boolean): void {
    const rows = rowIndexes.map(n => this.delivered[n]!).filter(i => i !== undefined);
    if (multi) {
      const all = rows.every(i => this.picked.has(i));
      for (const i of rows) if (all) this.picked.delete(i); else this.picked.add(i);
    } else this.picked = new Set(rows);
    this.bar = undefined; // one visual holds the selection at a time
  }

  clearVisual(): void { this.picked.clear(); }

  selectBar(value: Value): void {
    this.bar = this.bar !== undefined && same(this.bar, value) ? undefined : value;
    this.picked.clear();
  }

  toggleSlicer(value: Value): void {
    this.slicer = this.slicer.some(v => same(v, value)) ? this.slicer.filter(v => !same(v, value)) : [...this.slicer, value];
  }

  setRange(fieldId: string, range?: Range): void {
    if (range) this.ranges[fieldId] = range; else delete this.ranges[fieldId];
  }

  bars(): { value: Value; total: number; on: boolean }[] {
    const shown = this.companionRows();
    return distinct(this.rows, this.barField.id).map(value => ({
      value, on: this.bar === undefined || same(this.bar, value),
      total: shown.filter(r => same(r[this.barField.id], value)).reduce((t, r) => t + (Number(r[this.measure.id]) || 0), 0),
    }));
  }

  slicerValues(): { value: Value; on: boolean }[] {
    return distinct(this.rows, this.slicerField.id).map(value => ({ value, on: this.slicer.some(v => same(v, value)) }));
  }
}

function distinct(rows: Row[], id: string): Value[] {
  const seen = new Map<string | number, Value>();
  for (const r of rows) {
    const v = r[id] ?? null;
    const k = v instanceof Date ? +v : String(v);
    if (!seen.has(k)) seen.set(k, v);
  }
  return [...seen.values()];
}
