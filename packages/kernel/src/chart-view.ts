/** Mounts a compiled chart with Vega and wires its events to the context. */
import type { ChartRegion } from '@visual-forge/spec';
import * as vega from 'vega';
import { expressionInterpreter } from 'vega-interpreter';
import { compile, type TopLevelSpec } from 'vega-lite';
import { compileChart, DATA, tooltipItems, type ChartDatum } from './chart.ts';
import type { Env } from './context.ts';

export interface ChartView {
  ready: Promise<void>;
  /** Called when the pointer comes up after going down on this chart. Returns what was clicked, if it was a click. */
  release(e: PointerEvent): Promise<{ click: boolean; rows?: number[] }>;
  dispose(): void;
}

// Charts may only use the rows they are given.
const closedLoader = {
  ...vega.loader(),
  load: () => Promise.reject(new Error('Loading external data is not allowed.')),
  sanitize: () => Promise.reject(new Error('Links are not allowed.')),
};

const logger = vega.logger(vega.Error);

export function mountChart(el: HTMLElement, region: ChartRegion, env: Env): ChartView {
  const size = { width: Math.max(1, Math.floor(el.clientWidth)), height: Math.max(1, Math.floor(el.clientHeight)) };
  const chart = compileChart(region, env, size);
  const { spec } = compile(chart.spec as unknown as TopLevelSpec, { logger });
  // Interpreter mode: expressions are walked as data, never turned into code.
  const runtime = vega.parse(spec, undefined, { ast: true } as object);
  const view = new vega.View(runtime, { renderer: 'svg', container: el, hover: false, loader: closedLoader as never, logger, expr: expressionInterpreter } as vega.ViewOptions);
  view.tooltip(() => {});
  view.data(DATA, chart.data);

  const { ctx } = env;
  const asDatum = (item: SceneItem | null | undefined): ChartDatum | undefined => {
    const d = item?.datum;
    return d && (Array.isArray(d.__rows) ? (d as ChartDatum) : matchRows(d, env));
  };
  const nearest = nearestPoint(el);
  /** A line or an area is one item holding its first row, so look for the closest point instead. */
  const datumOf = (item: unknown, e: MouseEvent): ChartDatum | undefined => {
    const it = item as SceneItem | null | undefined;
    const whole = !it?.datum || ['line', 'area', 'group', 'trail'].includes(it.mark?.marktype ?? '') || !asDatum(it);
    return asDatum(whole ? nearest(e) : it);
  };
  const canSelect = (region.chart?.interactions ?? region.interactions)?.select === 'point';
  let down: { x: number; y: number; datum?: ChartDatum } | undefined;
  let tip = false;

  view.addEventListener('pointerdown', (e, item) => {
    const p = e as unknown as PointerEvent;
    down = p.button === 0 ? { x: p.clientX, y: p.clientY, datum: datumOf(item, p) } : undefined;
  });
  view.addEventListener('pointermove', (e, item) => {
    const p = e as unknown as PointerEvent;
    const d = p.buttons ? undefined : datumOf(item, p);
    if (d) { tip = true; ctx.showTooltip(d.__row, p.clientX, p.clientY, tooltipItems(d, chart.tooltip, env.fields)); }
    else if (tip) { tip = false; ctx.hideTooltip(); }
  });
  view.addEventListener('pointerout', () => { if (tip) { tip = false; ctx.hideTooltip(); } });
  view.addEventListener('contextmenu', (e, item) => {
    const p = e as unknown as MouseEvent;
    const d = datumOf(item, p);
    if (!d) return;
    p.preventDefault();
    p.stopPropagation();
    ctx.showContextMenu(d.__row, p.clientX, p.clientY);
  });

  const commitBrush = chart.brush && wireBrush(view, region, env, chart.brush.field);
  let disposed = false;
  return {
    ready: view.runAsync().then(() => undefined, err => { if (!disposed) throw err; }),
    async release(e) {
      const from = down;
      down = undefined;
      if (!from) return { click: false };
      await commitBrush?.();
      const click = Math.hypot(e.clientX - from.x, e.clientY - from.y) <= 4;
      return { click, rows: click && canSelect ? from.datum?.__rows : undefined };
    },
    dispose() { disposed = true; if (tip) ctx.hideTooltip(); view.finalize(); },
  };
}

interface SceneItem { datum?: Record<string, unknown>; mark?: { marktype?: string } }

/** Finds the point mark closest to the pointer, within reach of a fingertip. */
function nearestPoint(el: HTMLElement): (e: MouseEvent) => SceneItem | undefined {
  const REACH = 16;
  return e => {
    let best: SceneItem | undefined;
    let distance = REACH;
    for (const path of el.querySelectorAll<SVGPathElement & { __data__?: SceneItem }>('.mark-symbol.role-mark path')) {
      const b = path.getBoundingClientRect();
      const d = Math.hypot(b.x + b.width / 2 - e.clientX, b.y + b.height / 2 - e.clientY);
      if (d < distance) { distance = d; best = path.__data__; }
    }
    return best;
  };
}

/** Returns a function that commits the brush. Called when the drag ends, so the report filters once per drag. */
function wireBrush(view: vega.View, region: ChartRegion, env: Env, field: string): () => Promise<void> {
  const asFilter = region.chart!.interactions!.brush!.asFilter !== false;
  let current = key(env.ctx.ranges?.[field]);
  return async () => {
    await view.runAsync();
    const extent = Object.values((view.signal('brush') ?? {}) as Record<string, unknown[]>)[0];
    const values = (extent ?? []).map(Number).filter(Number.isFinite);
    const range = values.length > 1 ? [Math.min(...values), Math.max(...values)] as [number, number] : undefined;
    if (!asFilter || key(range) === current) return;
    current = key(range);
    const isDate = env.fields.get(field)!.type === 'date';
    if (range) env.ctx.applyRangeFilter(field, isDate ? new Date(range[0]) : range[0], isDate ? new Date(range[1]) : range[1]);
    else env.ctx.clearFilter(field);
  };
}

const key = (range: [unknown, unknown] | undefined) => (range ? range.map(Number).join() : '');

/** Finds the rows behind a mark in a hand-written Vega-Lite spec, by `__row` or by its category values. */
function matchRows(d: Record<string, unknown>, env: Env): ChartDatum | undefined {
  if (typeof d.__row === 'number') return { ...d, __rows: [d.__row], __row: d.__row };
  const keys = env.ctx.fields.filter(f => f.kind === 'category' && f.id in d).map(f => f.id);
  if (!keys.length) return undefined;
  const same = (a: unknown, b: unknown) => (a instanceof Date || b instanceof Date ? Number(a) === Number(b) : a === b);
  const rows = env.ctx.rows.filter(r => keys.every(k => same(r[k], d[k]))).map(r => r.__row);
  return rows.length ? { ...d, __rows: rows, __row: rows[0]! } : undefined;
}
