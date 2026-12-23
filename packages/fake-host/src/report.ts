/** The filtering and drilling rules of the pretend report. No DOM. */
import { columnId, sampleColumns, type Column, type Field, type Row, type Value } from '@visual-forge/spec';

const same = (a: Value | undefined, b: Value | undefined) => (a instanceof Date || b instanceof Date ? Number(a) === Number(b) : a === b);
export type Range = [Date | number, Date | number];

/** Where the user is in the hierarchy: the levels on show, and the items they drilled into. */
interface Drill { shown: number[]; into: Record<number, Value> }

export class PretendReport {
  readonly rows: Row[];
  /** Every sample field, the way the model of a real report holds them. */
  readonly columns: Column[];
  /** The bar companion groups by the first category. */
  readonly barField: Field;
  /** The slicer lists the last text category, or the first category when there is no text. */
  readonly slicerField: Field;
  readonly measure: Field;
  /** The levels of the hierarchy well, top first. Empty when the visual has none. */
  readonly levels: Column[];

  /** Rows picked in the visual, as positions in `rows`. */
  picked = new Set<number>();
  ranges: Record<string, Range> = {};
  bar: Value | undefined;
  slicer: Value[] = [];
  /** On: a click on a data point drills into it, the way Power BI's drill mode does. */
  drillMode = false;
  private drill: Drill = { shown: [0], into: {} };
  private history: Drill[] = [];
  private reset = false;
  /** For each row the visual last received, the positions in `rows` it stands for. */
  private delivered: number[][] = [];

  /** `wells` are the spec's fields. `rows` hold one value per sample field. */
  constructor(wells: Field[], rows: Row[]) {
    this.columns = sampleColumns(wells);
    this.rows = rows;
    const categories = this.columns.filter(f => f.kind === 'category');
    this.barField = categories[0]!;
    this.slicerField = categories.findLast(f => f.type === 'text') ?? categories[0]!;
    this.measure = this.columns.find(f => f.kind === 'measure')!;
    const hierarchy = wells.find(w => w.accepts === 'hierarchy');
    this.levels = hierarchy ? this.columns.filter(c => c.well === hierarchy.id) : [];
  }

  /** The fields the visual has right now. A hierarchy well holds only the levels on show. */
  get fields(): Column[] {
    if (!this.levels.length) return this.columns;
    return this.columns.flatMap(c => {
      const level = this.levels.indexOf(c);
      const at = this.drill.shown.indexOf(level);
      return level < 0 ? [c] : at < 0 ? [] : [{ ...c, id: columnId({ ...c, id: c.well, accepts: 'hierarchy' }, at) }];
    });
  }

  private inBar = (r: Row) => this.bar === undefined || same(r[this.barField.id], this.bar);
  private inSlicer = (r: Row) => !this.slicer.length || this.slicer.some(v => same(v, r[this.slicerField.id]));
  private inRanges = (r: Row) => Object.entries(this.ranges).every(([id, [min, max]]) => Number(r[id]) >= Number(min) && Number(r[id]) <= Number(max));
  private inDrill = (r: Row) => Object.entries(this.drill.into).every(([level, value]) => same(r[this.levels[+level]!.id], value));

  /**
   * Selections elsewhere arrive as fewer rows, the way a visual sees them in Power BI.
   * With a hierarchy, the rows are summed to the levels on show.
   */
  visualRows(): (Row & { __row: number })[] {
    const kept = this.rows.flatMap((r, i) => (this.inBar(r) && this.inSlicer(r) && this.inDrill(r) ? [i] : []));
    if (!this.levels.length) {
      this.delivered = kept.map(i => [i]);
      return kept.map((i, n) => ({ ...this.rows[i]!, __row: n }));
    }
    const shown = this.drill.shown.map(n => this.levels[n]!);
    const others = this.columns.filter(c => c.kind === 'category' && !this.levels.includes(c));
    const groups = new Map<string, number[]>();
    for (const i of kept) {
      const key = JSON.stringify([...shown, ...others].map(c => { const v = this.rows[i]![c.id]; return v instanceof Date ? +v : v; }));
      const g = groups.get(key);
      if (g) g.push(i); else groups.set(key, [i]);
    }
    this.delivered = [...groups.values()];
    return this.delivered.map((g, n) => {
      const first = this.rows[g[0]!]!;
      const row: Row & { __row: number } = { __row: n };
      for (const c of others) row[c.id] = first[c.id]!;
      shown.forEach((c, at) => { row[columnId({ ...c, id: c.well, accepts: 'hierarchy' }, at)] = first[c.id]!; });
      for (const m of this.columns.filter(c => c.kind === 'measure')) {
        const values = g.map(i => this.rows[i]![m.id]).filter((v): v is number => typeof v === 'number');
        const sum = values.reduce((a, b) => a + b, 0);
        // A rate does not add up.
        row[m.id] = !values.length ? null : m.format?.includes('%') ? sum / values.length : sum;
      }
      return row;
    });
  }

  /** The visual's own selection and brush filter the companions. So does the item the user drilled into. */
  companionRows(): Row[] {
    return this.rows.filter((r, i) => (!this.picked.size || this.picked.has(i)) && this.inRanges(r) && this.inSlicer(r) && this.inDrill(r));
  }

  selectInVisual(rowIndexes: number[], multi: boolean): void {
    const rows = rowIndexes.flatMap(n => this.delivered[n] ?? []);
    if (multi) {
      const all = rows.every(i => this.picked.has(i));
      for (const i of rows) if (all) this.picked.delete(i); else this.picked.add(i);
    } else this.picked = new Set(rows);
    this.bar = undefined; // one visual holds the selection at a time
  }

  clearVisual(): void { this.picked.clear(); }

  // ---- Drill, as the buttons on a Power BI visual do it -------------------------------------------

  private get deepest(): number { return Math.max(...this.drill.shown); }
  get canDrillDown(): boolean { return this.levels.length > 1 && this.deepest < this.levels.length - 1; }
  get canDrillUp(): boolean { return this.history.length > 0; }
  /** The names of the levels on show, for the status line. */
  get level(): string { return this.drill.shown.map(n => this.levels[n]!.displayName).join(' and '); }

  private go(next: Drill): void {
    this.history.push(this.drill);
    this.drill = next;
    this.picked.clear();
    this.reset = true;
  }

  /** "Go to the next level": every item of the next level, without the level above. */
  nextLevel(): void { if (this.canDrillDown) this.go({ shown: [this.deepest + 1], into: this.drill.into }); }
  /** "Expand all down one level": the next level, beside the levels already on show. */
  expand(): void { if (this.canDrillDown) this.go({ shown: [...this.drill.shown, this.deepest + 1], into: this.drill.into }); }
  /** Drill mode: the next level of one item only. `rowIndex` is a row the visual received. */
  drillInto(rowIndex: number): void {
    const first = this.rows[this.delivered[rowIndex]?.[0] ?? -1];
    if (!first || !this.canDrillDown) return;
    const into = { ...this.drill.into };
    for (const n of this.drill.shown) into[n] = first[this.levels[n]!.id]!;
    this.go({ shown: [this.deepest + 1], into });
  }
  drillUp(): void {
    const back = this.history.pop();
    if (!back) return;
    this.drill = back;
    this.picked.clear();
    this.reset = true;
  }
  /** True once after a drill, when the rows changed and what was picked means nothing any more. */
  takeReset(): boolean { const was = this.reset; this.reset = false; return was; }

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
