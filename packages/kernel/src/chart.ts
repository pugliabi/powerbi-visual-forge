/** Chart object to Vega-Lite. Pure: no DOM, so it is easy to test. */
import { listOf, type Channel, type Chart, type ChartRegion, type Field, type Value } from '@visual-forge/spec';
import type { Env, KernelRow } from './context.ts';
import { accentFor, axisLabelExpr, formatValue, labelSizeFor, resolveColor, vegaConfig } from './style.ts';

type Json = Record<string, unknown>;

/** One mark's data. Field ids hold the values, `__rows` the host rows behind it. */
export type ChartDatum = Record<string, unknown> & { __rows: number[]; __row: number };

export interface CompiledChart { spec: Json; data: ChartDatum[]; tooltip: Channel[]; brush?: { field: string; axis: 'x' | 'y' } }

export const DATA = 'rows';
const DIM = 0.3;

export function compileChart(region: ChartRegion, env: Env, size: { width: number; height: number }): CompiledChart {
  const accent = resolveColor(region.chart?.color, env) ?? accentFor(region.id, env);
  const base: Json = {
    $schema: 'https://vega.github.io/schema/vega-lite/v6.json',
    data: { name: DATA },
    config: vegaConfig(env.ctx.theme, accent, labelSizeFor(region.id, env)),
  };
  return region.vegaLite ? passthrough(region.vegaLite, base, accent, env, size, region.interactions?.brush) : fromChart(region.chart!, base, env, size);
}

/** The author's own Vega-Lite, with data, size, theme and a few theme parameters added. */
function passthrough(source: Json, base: Json, accent: string, env: Env, size: { width: number; height: number }, brushDef?: { axis: 'x' | 'y' }): CompiledChart {
  const { data: _data, datasets: _datasets, config, params, ...rest } = source;
  const isComposed = (o: Json) => ['facet', 'repeat', 'concat', 'hconcat', 'vconcat'].some(k => k in o) || ['row', 'column', 'facet'].some(k => k in ((o.encoding ?? {}) as Json));
  // Panels each keep their own range, so there is no single one to filter the report by.
  const brushed = brushDef && !isComposed(rest) ? addBrush(rest, brushDef.axis, env) : undefined;
  const own = brushed?.spec ?? rest;
  const theme = env.ctx.theme;
  const enc = (own.encoding ?? {}) as Json;
  const composed = ['facet', 'repeat', 'concat', 'hconcat', 'vconcat'].some(k => k in own) || ['row', 'column', 'facet'].some(k => k in enc);
  const themeParams = { vfForeground: theme.foreground, vfBackground: theme.background, vfMuted: theme.muted, vfAccent: accent, vfGood: theme.good, vfBad: theme.bad };
  const dim = env.picked.size > 0 && !composed && !('opacity' in enc) && !sumsInEncoding(own);
  const spec: Json = {
    ...base,
    ...(composed ? { autosize: { type: 'pad' } } : { ...size, autosize: { type: 'fit', contains: 'padding' } }),
    ...fitPanels(carryPicked(own) as Json, env, size),
    ...(dim ? { encoding: { ...enc, opacity: OPACITY } } : {}),
    params: [...Object.entries(themeParams).map(([name, value]) => ({ name, value })), ...((params as Json[]) ?? [])],
    config: mergeConfig(base.config as Json, (config as Json) ?? {}),
  };
  const data = env.ctx.rows.map(r => decorate({ ...r, __rows: [r.__row] }, env));
  return { spec, data, tooltip: env.ctx.fields.map(f => ({ field: f.id })), ...(brushed ? { brush: { field: brushed.field, axis: brushDef!.axis } } : {}) };
}

/** Puts a drag-a-range selection on the first view that draws marks, when that axis shows one of the visual's own fields. */
function addBrush(own: Json, axis: 'x' | 'y', env: Env): { spec: Json; field: string } | undefined {
  const fieldAt = (spec: Json) => ((spec.encoding as Json | undefined)?.[axis] as Json | undefined)?.field;
  const theme = env.ctx.theme;
  const place = (spec: Json, inherited: unknown): { spec: Json; field: string } | undefined => {
    const field = fieldAt(spec) ?? inherited;
    if (Array.isArray(spec.layer)) {
      const layers = spec.layer as Json[];
      for (let i = 0; i < layers.length; i++) {
        const done = place(layers[i]!, field);
        if (done) return { spec: { ...spec, layer: layers.map((l, j) => (j === i ? done.spec : l)) }, field: done.field };
      }
      return undefined;
    }
    if (!spec.mark || typeof field !== 'string' || !env.fields.has(field)) return undefined;
    const range = env.ctx.ranges?.[field];
    const param = {
      name: 'brush',
      select: { type: 'interval', encodings: [axis], zoom: false, mark: { fill: theme.foreground, fillOpacity: 0.12, stroke: theme.foreground, strokeOpacity: 0.5 } },
      ...(range ? { value: { [axis]: range.map(Number) } } : {}),
    };
    return { spec: { ...spec, params: [...((spec.params as Json[]) ?? []), param] }, field };
  };
  return place(own, undefined);
}

/** `"aggregate": "sum"` inside an encoding. A transform holds a list there, and keeps track of what is picked. */
const sumsInEncoding = (spec: Json) => /"aggregate":"/.test(JSON.stringify(spec));

/** Lets a summed row stay lit when any row in it is picked. */
function carryPicked(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(carryPicked);
  if (!value || typeof value !== 'object') return value;
  const out = Object.fromEntries(Object.entries(value).map(([k, v]) => [k, carryPicked(v)]));
  if (Array.isArray(out.aggregate)) out.aggregate = [...out.aggregate, { op: 'max', field: '__op', as: '__op' }];
  return out;
}

/** Small multiples need a size per panel. Without one in the spec, the panels share the region. */
function fitPanels(own: Json, env: Env, size: { width: number; height: number }): Json {
  const facet = own.facet as Json | undefined;
  const inner = own.spec as Json | undefined;
  if (typeof facet?.field !== 'string' || !inner || 'width' in inner || 'height' in inner) return own;
  const panels = Math.max(1, new Set(env.ctx.rows.map(r => String(r[facet.field as string]))).size);
  const columns = Math.min(panels, typeof own.columns === 'number' ? own.columns : Math.max(1, Math.round(Math.sqrt((panels * size.width) / (size.height * 1.6)))));
  const lines = Math.ceil(panels / columns);
  const GAP = 14, AXIS = 44, EDGE = 22, HEADER = 22, FOOT = 26;
  return {
    ...own, columns, spacing: own.spacing ?? GAP,
    spec: {
      ...inner,
      width: Math.max(20, Math.floor((size.width - AXIS - EDGE - GAP * (columns - 1)) / columns)),
      height: Math.max(20, Math.floor((size.height - FOOT - (HEADER + GAP) * lines) / lines)),
    },
  };
}

function mergeConfig(a: Json, b: Json): Json {
  const out = { ...a };
  for (const [k, v] of Object.entries(b)) {
    const old = out[k];
    out[k] = v && old && typeof v === 'object' && typeof old === 'object' && !Array.isArray(v) ? { ...old, ...v } : v;
  }
  return out;
}

const OPACITY = { field: '__op', type: 'quantitative', scale: { domain: [0, 1], range: [0, 1] }, legend: null };

const decorate = (d: ChartDatum, env: Env): ChartDatum => {
  const picked = d.__rows.some(r => env.picked.has(r));
  return { ...d, __picked: picked, __op: env.picked.size === 0 || picked ? 1 : DIM };
};

function fromChart(chart: Chart, base: Json, env: Env, size: { width: number; height: number }): CompiledChart {
  const bound = (c?: Channel) => (c && env.fields.has(c.field) ? c : undefined);
  const { mark } = chart;
  const enc = chart.encoding;
  const x = bound(enc.x), y = bound(enc.y), color = bound(enc.color), label = bound(enc.label);
  const amount = bound(enc.size) ?? (mark === 'arc' ? y : undefined);
  for (const [name, need] of mark === 'arc' ? [['size', amount] as const] : [['x', x] as const, ['y', y] as const]) {
    if (!need) throw new Error(`Add ${env.spec.fields.find(f => f.id === enc[name]?.field)?.displayName ?? `a field for ${name}`} to draw this chart.`);
  }
  const field = (c: Channel) => env.fields.get(c.field)!;
  const isMeasure = (c?: Channel) => !!c && field(c).kind === 'measure';
  const channels = [x, y, color, amount, label, ...listOf(enc.tooltip).map(bound)].filter((c): c is Channel => !!c);
  const data = groupRows(env.ctx.rows, channels, env).map(d => decorate(d, env));
  if (label) for (const d of data) d.__label = formatValue(d[label.field] as Value, field(label), { compact: true, format: label.format });

  const axes = chart.axes !== false;
  const theme = env.ctx.theme;
  const barLike = mark === 'bar' || mark === 'column' || mark === 'lollipop';
  // Horizontal when a bar chart has its category on y, or a column chart was drawn sideways.
  const horizontal = isMeasure(x) && !isMeasure(y);

  // A number on every bar says what the axis would say again.
  const labelled = barLike && !!label && [x, y].some(c => isMeasure(c) && c!.field === label.field);
  const position = (c: Channel, other: Channel, name: 'x' | 'y'): Json => {
    const f = field(c);
    const title = c.title ?? (f.kind === 'measure' ? f.displayName : null);
    if (f.kind === 'measure') {
      return {
        field: c.field, type: 'quantitative',
        axis: axes && !labelled ? { title, labelExpr: axisLabelExpr(f, c.format), tickCount: { expr: `${name === 'x' ? 'width / 80' : 'height / 45'}` } } : null,
        // A sparkline shows shape, so it does not waste room on a zero baseline.
        ...(mark === 'lollipop' ? { scale: { zero: true } } : axes ? {} : { scale: { zero: barLike } }),
        ...((chart.stack === false && color) || (!axes && mark === 'area' && !color) ? { stack: null } : {}),
      };
    }
    const time = f.type === 'date';
    const type = time ? 'temporal' : f.type === 'text' ? 'nominal' : barLike ? 'ordinal' : 'quantitative';
    const sort = c.sort === 'value' || c.sort === '-value'
      ? { sort: isMeasure(other) ? `${c.sort === '-value' ? '-' : ''}${name === 'x' ? 'y' : 'x'}` : 'ascending' }
      : c.sort ? { sort: c.sort } : {};
    const slanted = name === 'x' && type !== 'quantitative' && !time ? { labelAngle: 0, labelOverlap: true } : {};
    return {
      field: c.field, type, ...sort,
      ...(time && barLike ? { timeUnit: monthly(data, c.field) ? 'yearmonth' : 'yearmonthdate' } : {}),
      ...(time && !barLike || type === 'quantitative' ? { scale: { nice: false, ...(type === 'quantitative' ? { zero: false } : {}) } } : {}),
      axis: axes ? { title, grid: false, ...slanted, ...(time ? { format: monthly(data, c.field) ? '%b %Y' : '%b %-d', labelOverlap: true, ...(name === 'x' ? { tickCount: { expr: 'width / 80' } } : {}) } : {}) } : null,
    };
  };

  const colorDef = (): Json | undefined => {
    if (!color) return undefined;
    const f = field(color);
    const repeated = color.field === x?.field || color.field === y?.field;
    const show = chart.legend ?? (axes && !repeated);
    const right = mark === 'arc' && size.width > size.height * 1.3;
    const legend = show ? { title: color.title ?? null, orient: right ? 'right' : mark === 'arc' ? 'bottom' : 'top' } : null;
    return { field: color.field, type: f.kind === 'measure' ? 'quantitative' : 'nominal', legend };
  };

  const encoding: Json = {};
  if (mark !== 'arc') { encoding.x = position(x!, y!, 'x'); encoding.y = position(y!, x!, 'y'); }
  const c = colorDef();
  if (c) encoding.color = c;

  const layers: Json[] = [];
  const brushDef = chart.interactions?.brush;
  const brushChannel = brushDef && { x, y }[brushDef.axis];
  const params: Json[] = [];
  if (brushDef && brushChannel && mark !== 'arc') {
    const range = env.ctx.ranges?.[brushChannel.field];
    params.push({
      name: 'brush',
      select: { type: 'interval', encodings: [brushDef.axis], zoom: false, mark: { fill: theme.foreground, fillOpacity: 0.12, stroke: theme.foreground, strokeOpacity: 0.5 } },
      ...(range ? { value: { [brushDef.axis]: range.map(Number) } } : {}),
    });
  }

  if (mark === 'arc') {
    encoding.theta = { field: amount!.field, type: 'quantitative', stack: true };
    encoding.order = { field: amount!.field, type: 'quantitative', sort: 'descending' };
    layers.push({ mark: { type: 'arc', innerRadius: { expr: 'min(width, height) * 0.29' }, outerRadius: { expr: 'min(width, height) * 0.48' }, stroke: theme.background }, encoding: { opacity: OPACITY } });
    if (label) layers.push({ mark: { type: 'text', radius: { expr: 'min(width, height) * 0.385' }, color: theme.background }, encoding: { text: { field: '__label' }, color: { value: theme.background } } });
  } else if (mark === 'line' || mark === 'area') {
    const faded = env.picked.size ? 0.4 : 1;
    const stacked = mark === 'area' && color && chart.stack !== false;
    layers.push({
      mark: mark === 'line'
        ? { type: 'line', strokeWidth: 2, opacity: faded, strokeJoin: 'round' }
        : { type: 'area', line: { strokeWidth: 2 }, opacity: stacked ? 0.75 * faded : 0.3 * faded },
      params,
    });
    // Invisible points carry clicks and tooltips, and show up when picked.
    layers.push({
      mark: { type: 'point', filled: true, size: 110, cursor: 'pointer' },
      encoding: {
        opacity: { condition: { test: 'datum.__picked', value: 1 }, value: 0 },
        ...(stacked ? { [horizontal ? 'x' : 'y']: { ...(encoding[horizontal ? 'x' : 'y'] as Json), stack: 'zero' } } : {}),
      },
    });
  } else if (mark === 'lollipop') {
    const [value, base] = horizontal ? ['x', 'x2'] : ['y', 'y2'];
    layers.push({ mark: { type: 'rule', strokeWidth: 2, cursor: 'pointer' }, encoding: { [base]: { datum: 0 }, opacity: OPACITY }, params });
    layers.push({ mark: { type: 'point', filled: true, size: 130, cursor: 'pointer' }, encoding: { [value]: { ...(encoding[value] as Json) }, opacity: OPACITY } });
  } else {
    const sized = mark === 'point' && amount
      ? { size: { field: amount.field, type: 'quantitative', scale: { range: [30, 700] }, legend: chart.legend === false || !axes ? null : { title: field(amount).displayName, orient: 'top' } } }
      : {};
    layers.push({
      mark: mark === 'point'
        ? { type: 'point', filled: true, ...(amount ? {} : { size: 70 }), cursor: 'pointer' }
        : { type: 'bar', cursor: 'pointer', ...(color && color.field !== x!.field && color.field !== y!.field ? {} : { cornerRadiusEnd: 2 }) },
      encoding: { opacity: OPACITY, ...sized },
      params,
    });
  }
  if (label && mark !== 'arc') {
    const gap = mark === 'lollipop' ? 10 : 4;
    const text = (sign: 1 | -1): Json => ({
      mark: { type: 'text', ...(horizontal ? { align: sign > 0 ? 'left' : 'right', dx: sign * gap } : { align: 'center', dy: -sign * (gap + 4) }) },
      encoding: { text: { field: '__label' }, color: { value: theme.foreground } },
    });
    const value = [x, y].find(isMeasure)?.field;
    // The label of a negative bar goes on the other side, away from the bar.
    if (barLike && value && data.some(d => Number(d[value]) < 0)) {
      const of = `datum[${JSON.stringify(value)}]`;
      layers.push({ transform: [{ filter: `${of} >= 0` }], ...text(1) }, { transform: [{ filter: `${of} < 0` }], ...text(-1) });
    } else layers.push(text(1));
  }

  const tips = listOf(enc.tooltip).map(bound).filter((t): t is Channel => !!t);
  const unique = channels.filter((ch, i) => channels.findIndex(o => o.field === ch.field) === i);
  return {
    spec: { ...base, ...size, autosize: { type: 'fit', contains: 'padding' }, encoding, layer: layers },
    data,
    tooltip: tips.length ? tips : unique,
    ...(brushDef && brushChannel ? { brush: { field: brushChannel.field, axis: brushDef.axis } } : {}),
  };
}

/** Sums rows that share every category the chart shows, so a mark stands for one thing. */
export function groupRows(rows: KernelRow[], channels: Channel[], env: Env): ChartDatum[] {
  const kind = (c: Channel) => env.fields.get(c.field)!;
  const keys = [...new Set(channels.filter(c => kind(c).kind === 'category').map(c => c.field))];
  const measures = new Map<string, NonNullable<Channel['aggregate']>>();
  for (const c of channels) if (kind(c).kind === 'measure' && (c.aggregate || !measures.has(c.field))) measures.set(c.field, c.aggregate ?? 'sum');
  if ([...measures.values()].includes('none')) return rows.map(r => ({ ...r, __rows: [r.__row] }));

  const groups = new Map<string, KernelRow[]>();
  for (const row of rows) {
    const key = JSON.stringify(keys.map(k => (row[k] instanceof Date ? +(row[k] as Date) : row[k])));
    const g = groups.get(key);
    if (g) g.push(row); else groups.set(key, [row]);
  }
  return [...groups.values()].map(g => {
    const out: ChartDatum = { __rows: g.map(r => r.__row), __row: g[0]!.__row };
    for (const k of keys) out[k] = g[0]![k];
    for (const [m, how] of measures) out[m] = aggregate(g.map(r => r[m]), how as 'sum');
    return out;
  });
}

export function aggregate(values: unknown[], how: 'sum' | 'avg' | 'min' | 'max' | 'first' | 'last'): number | null {
  const n = values.filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
  if (!n.length) return null;
  switch (how) {
    case 'avg': return n.reduce((a, b) => a + b, 0) / n.length;
    case 'min': return n.reduce((a, b) => Math.min(a, b));
    case 'max': return n.reduce((a, b) => Math.max(a, b));
    case 'first': return n[0]!;
    case 'last': return n.at(-1)!;
    default: return n.reduce((a, b) => a + b, 0);
  }
}

function monthly(data: ChartDatum[], field: string): boolean {
  const days = data.map(d => d[field]).filter((d): d is Date => d instanceof Date);
  return days.length > 1 && days.every(d => d.getDate() === 1);
}

export function tooltipItems(datum: Record<string, unknown>, channels: Channel[], fields: Map<string, Field>) {
  return channels.filter(c => c.field in datum).map(c => {
    const f = fields.get(c.field)!;
    return { name: c.title ?? f.displayName, value: formatValue(datum[c.field] as Value, f, { format: c.format }) };
  });
}
