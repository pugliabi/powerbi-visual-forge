/** The kernel: the only code that draws a layout spec. Runs in the preview and in the packaged visual. */
import { defaultSettings, takesMany, type Field, type LayoutSpec, type Region } from '@visual-forge/spec';
import { mountChart, type ChartView } from './chart-view.ts';
import type { BoundField, Env, KernelContext, KernelRow, RegionModules } from './context.ts';
import { drawError, drawKpi, drawLanding, drawShape, drawText, node } from './simple-regions.ts';
import { formatValue, isVisible, resolveColor } from './style.ts';

export * from './context.ts';
export { compileChart } from './chart.ts';
export { formatValue } from './style.ts';

interface State {
  charts: ChartView[];
  /** Picked data points by their category values, so they survive the host refiltering the rows. */
  picked: Set<string>;
  layout: string;
  draw: number;
  again: () => void;
  /**
   * True between pointer down and up. Power BI focuses a visual on pointer down and updates it at once.
   * Redrawing then would pull the chart out from under the click or the drag, so that update waits.
   */
  pressed: boolean;
  /** A custom region just dealt with this click, so the empty-space handler must leave it alone. */
  handled?: boolean;
  waiting?: () => void;
}
const states = new WeakMap<HTMLElement, State>();

/** Draws `spec` into `container`. Call it again with a new context to update. */
export function render(container: HTMLElement, spec: LayoutSpec, ctx: KernelContext, modules: RegionModules = {}): void {
  let state = states.get(container);
  if (!state) {
    state = { charts: [], picked: new Set(), layout: '', draw: 0, again: () => {}, pressed: false };
    states.set(container, state);
    wireContainer(container);
  }
  const s = state;
  if (s.pressed) { s.waiting = () => render(container, spec, ctx, modules); return; }
  // Keep up with ranges this visual sets itself, so a redraw of our own does not bring back an old brush.
  const ranges = { ...ctx.ranges };
  const live: KernelContext = {
    ...ctx,
    ranges,
    applyRangeFilter: (id, min, max) => { ranges[id] = [min, max]; ctx.applyRangeFilter(id, min, max); },
    clearFilter: id => { delete ranges[id]; ctx.clearFilter(id); },
  };
  current.set(container, live);
  const layout = JSON.stringify([spec.regions, spec.fields]);
  if (layout !== s.layout) { s.layout = layout; s.picked.clear(); }
  if (ctx.selected) s.picked = keysOf(ctx, ctx.selected);
  s.again = () => render(container, spec, { ...ctx, ranges, selected: undefined }, modules);
  clear(container, s);
  const draw = ++s.draw;

  const settings = { ...defaultSettings(spec), ...ctx.settings };
  const { rows, wells, fields } = byWell(spec, ctx);
  const env: Env = { spec, ctx: { ...live, rows, wells, settings }, fields, wells, picked: pickedRows(s, ctx) };
  const { width, height } = ctx.viewport;
  Object.assign(container.style, {
    position: 'relative', overflow: 'hidden', width: `${width}px`, height: `${height}px`, fontFamily: ctx.theme.font, color: ctx.theme.foreground,
  });
  delete container.dataset.vfState;

  const missing = spec.fields.some(f => !f.optional && !env.fields.has(f.id));
  if (!ctx.rows.length || missing) {
    drawLanding(container, env);
    ctx.signalRendered();
    return;
  }

  const pending: Promise<void>[] = [];
  for (const region of spec.regions) {
    if (!isVisible(region.id, env)) continue;
    const { x, y, w, h } = region.box;
    const el = node(container, 'div', {
      position: 'absolute', left: `${x * width}px`, top: `${y * height}px`, width: `${w * width}px`, height: `${h * height}px`,
      overflow: 'hidden', boxSizing: 'border-box', background: resolveColor(region.style?.background, env) ?? '',
      // Shapes are decoration. They must not swallow clicks meant for a chart behind them.
      pointerEvents: region.type === 'shape' ? 'none' : '',
    });
    el.dataset.vfRegion = region.id;
    if (region.type === 'chart') el.dataset.vfChart = '';
    const fail = (e: unknown) => { if (draw === s.draw) drawError(el, e, env); };
    try {
      const wait = drawRegion(el, region, env, modules, s, container);
      if (wait) pending.push(wait.catch(fail));
    } catch (e) { fail(e); }
  }
  void Promise.all(pending).then(() => { if (draw === s.draw) ctx.signalRendered(); });
}

function drawRegion(el: HTMLElement, region: Region, env: Env, modules: RegionModules, s: State, container: HTMLElement): Promise<void> | void {
  switch (region.type) {
    case 'text': return drawText(el, region, env);
    case 'kpi': return drawKpi(el, region, env);
    case 'shape': return drawShape(el, region, env);
    case 'chart': {
      const view = mountChart(el, region, env);
      s.charts.push(view);
      return view.ready;
    }
    case 'custom': {
      const module = modules[region.module];
      if (typeof module?.render !== 'function') throw new Error(`${region.module} was not found or has no render function.`);
      module.render(el, region, {
        ...env.ctx,
        selected: [...env.picked],
        select: (rows, multi) => { s.handled = true; pick(s, env.ctx, rows, multi); s.again(); },
        clearSelection: () => clearAll(container),
      });
    }
  }
}

/**
 * A well that takes several fields has one value per field in a row: "measures_1", "measures_2". A region that names the well
 * itself, as "measures", also gets one value: the levels of a category joined, or the first measure. A chart draws every measure.
 */
export function byWell(spec: LayoutSpec, ctx: Pick<KernelContext, 'rows' | 'fields'>): { rows: KernelRow[]; wells: Record<string, BoundField[]>; fields: Map<string, Field> } {
  const wells: Record<string, BoundField[]> = {};
  for (const f of ctx.fields) (wells[f.well ?? f.id] ??= []).push(f);
  const fields = new Map<string, Field>(ctx.fields.map(f => [f.id, f]));
  const several = spec.fields.filter(w => takesMany(w) && wells[w.id]?.length && !fields.has(w.id));
  if (!several.length) return { rows: ctx.rows, wells, fields };
  const name = new Map<string, BoundField[]>();
  for (const w of several) {
    const of = wells[w.id]!;
    if (w.kind === 'measure') { fields.set(w.id, { ...of[0]!, id: w.id, ...(of.length > 1 ? { displayName: w.displayName } : {}) }); continue; }
    // After a drill into one item, Power BI still sends the level above, the same in every row. It says nothing, so it is left out.
    const same = (f: BoundField) => new Set(ctx.rows.map(r => (r[f.id] instanceof Date ? +(r[f.id] as Date) : r[f.id]))).size < 2;
    const tell = of.filter((f, i) => i === of.length - 1 || !same(f));
    name.set(w.id, tell);
    fields.set(w.id, { ...tell[0]!, id: w.id, ...(tell.length > 1 ? { displayName: tell.map(f => f.displayName).join(' / '), type: 'text' as const } : {}) });
  }
  const rows = ctx.rows.map(row => {
    const out = { ...row };
    for (const w of several) {
      const tell = name.get(w.id);
      out[w.id] = !tell ? row[wells[w.id]![0]!.id]! : tell.length === 1 ? row[tell[0]!.id]! : tell.map(f => formatValue(row[f.id], f)).join(' / ');
    }
    return out;
  });
  return { rows, wells, fields };
}

function rowKey(ctx: KernelContext, row: KernelRow): string {
  return JSON.stringify(ctx.fields.filter(f => f.kind === 'category').map(f => row[f.id]));
}
const keysOf = (ctx: KernelContext, rows: number[]) => new Set(rows.flatMap(i => (ctx.rows[i] ? [rowKey(ctx, ctx.rows[i])] : [])));

function pickedRows(s: State, ctx: KernelContext): Set<number> {
  return s.picked.size ? new Set(ctx.rows.filter(r => s.picked.has(rowKey(ctx, r))).map(r => r.__row)) : new Set();
}

function mark(s: State, ctx: KernelContext, rows: number[], multi: boolean): void {
  const keys = keysOf(ctx, rows);
  if (!multi) { s.picked = keys; return; }
  const all = [...keys].every(k => s.picked.has(k));
  for (const k of keys) if (all) s.picked.delete(k); else s.picked.add(k);
}

function pick(s: State, ctx: KernelContext, rows: number[], multi: boolean): void {
  const keys = keysOf(ctx, rows);
  const again = !multi && s.picked.size === keys.size && [...keys].every(k => s.picked.has(k));
  if (again) { s.picked.clear(); ctx.clearSelection(); }
  else { mark(s, ctx, rows, multi); ctx.select(rows, multi); }
}

/** The latest context per container, for listeners that outlive one draw. */
const current = new WeakMap<HTMLElement, KernelContext>();

function wireContainer(container: HTMLElement): void {
  const s = states.get(container)!;
  container.addEventListener('pointerdown', e => { if (e.button === 0) s.pressed = true; }, true);
  const up = async (e: PointerEvent) => {
    if (!s.pressed) return;
    const released = await Promise.all(s.charts.map(c => c.release(e)));
    const clicked = released.find(r => r.click);
    const ctx = current.get(container)!;
    if (clicked?.rows) pick(s, ctx, clicked.rows, e.ctrlKey || e.metaKey);
    else if (clicked) clearAll(container);
    // A click event for custom regions may still be on its way to the current elements.
    setTimeout(() => {
      s.pressed = false;
      const next = s.waiting ?? (released.some(r => r.click) ? s.again : undefined);
      s.waiting = undefined;
      next?.();
    });
  };
  window.addEventListener('pointerup', e => void up(e));
  window.addEventListener('pointercancel', e => void up(e));
  // Charts handle their own clicks above. Anywhere else in the visual is empty space.
  container.addEventListener('click', e => {
    const handled = s.handled;
    s.handled = false;
    if (!handled && !(e.target as Element).closest?.('[data-vf-chart]')) clearAll(container);
  });
  container.addEventListener('contextmenu', e => {
    e.preventDefault();
    current.get(container)?.showContextMenu(null, e.clientX, e.clientY);
  });
}

/** A click on empty space undoes everything this visual does to the report. */
function clearAll(container: HTMLElement): void {
  const ctx = current.get(container);
  const s = states.get(container);
  if (!ctx || !s) return;
  const ids = Object.keys(ctx.ranges ?? {});
  for (const id of ids) ctx.clearFilter(id);
  if (s.picked.size) { s.picked.clear(); ctx.clearSelection(); } else if (!ids.length) return;
  s.again();
}

/** Forgets the highlighted marks without telling the host. For when the host itself cleared the selection. */
export function resetSelection(container: HTMLElement): void {
  const s = states.get(container);
  if (!s?.picked.size) return;
  s.picked.clear();
  s.again();
}

/** Stops every chart and empties the container. */
export function destroy(container: HTMLElement): void {
  const s = states.get(container);
  if (s) { s.draw++; clear(container, s); s.picked.clear(); s.layout = ''; }
}

function clear(container: HTMLElement, s: State): void {
  for (const c of s.charts.splice(0)) c.dispose();
  container.replaceChildren();
}
