/**
 * Chart templates. A chart from a guide is written for its own fields. To use it on other fields, copy it and swap the
 * names: no placeholders and no second format. The same swap gives every chart its field controls, however it is drawn.
 */
import type { Box, ChartRegion, Field, LayoutSpec } from './types.ts';

export interface ChartTemplate {
  /** The guide's file name, such as "waterfall". */
  name: string;
  title: string;
  about: string;
  /** The fields the chart was written for. Only the ones it reads. */
  fields: Field[];
  region: ChartRegion;
}

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const body = (region: ChartRegion) => JSON.stringify(region.chart ?? region.vegaLite ?? {});
const reads = (text: string, id: string) => new RegExp(`"${esc(id)}"|datum\\.${esc(id)}\\b|datum\\[(\\\\"|')${esc(id)}(\\\\"|')\\]`).test(text);

/** The visual's fields that a chart reads, in the order they first appear in it. */
export function fieldsUsed(region: ChartRegion, fields: Field[]): Field[] {
  const text = body(region);
  const at = (f: Field) => { const i = text.indexOf(`"${f.id}"`); return i < 0 ? text.length : i; };
  return fields.filter(f => reads(text, f.id)).sort((a, b) => at(a) - at(b));
}

/** Points a chart at other fields: every place that names a key of `swaps` names its value instead. */
export function rebind<T>(value: T, swaps: ReadonlyMap<string, string>): T {
  if (![...swaps].some(([from, to]) => from !== to)) return value;
  // One pass over each text, so swapping a for b and b for a cannot run into each other.
  const names = [...swaps.keys()].sort((a, b) => b.length - a.length).map(esc).join('|');
  const inExpression = new RegExp(`datum\\.(${names})\\b|datum\\[(['"])(${names})\\2\\]`, 'g');
  const walk = (v: unknown): unknown => {
    if (typeof v === 'string') {
      return swaps.get(v) ?? v.replace(inExpression, (_all, dotted: string | undefined, quote: string | undefined, indexed: string | undefined) =>
        (dotted ? `datum.${swaps.get(dotted)}` : `datum[${quote}${swaps.get(indexed!)}${quote}]`));
    }
    if (Array.isArray(v)) return v.map(walk);
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)]));
    return v;
  };
  return walk(value) as T;
}

const sameSort = (a: Field, b: Field) => a.kind === b.kind && a.type === b.type;
const SORTS = { 'category/date': 'a date', 'category/text': 'a text field', 'category/number': 'a number to group by', 'measure/number': 'a measure' } as Record<string, string>;

/**
 * Pairs each field a template reads with one of yours of the same sort, taking yours in the order given.
 * When they do not fit, says what is missing in words, such as "another measure".
 */
export function fit(template: ChartTemplate, fields: Field[]): { swaps: Map<string, string> } | { missing: string } {
  const left = [...fields];
  const swaps = new Map<string, string>();
  const missing: string[] = [];
  for (const need of template.fields) {
    const i = left.findIndex(f => sameSort(f, need));
    if (i >= 0) swaps.set(need.id, left.splice(i, 1)[0]!.id);
    else if (!need.optional) missing.push(`${fields.some(f => sameSort(f, need)) ? 'another' : 'a'} ${(SORTS[`${need.kind}/${need.type}`] ?? 'field').replace(/^an? /, '')}`.replace(/^a ([aeiou])/, 'an $1'));
  }
  return missing.length ? { missing: [...new Set(missing)].join(' and ') } : { swaps };
}

/** A template's chart on your fields, in the place of a region. Undefined when the fields do not fit. */
export function applyTemplate(template: ChartTemplate, fields: Field[], at: { id: string; box: Box }): ChartRegion | undefined {
  const fitted = fit(template, fields);
  if ('missing' in fitted) return undefined;
  // A field the template names that is also a name the chart makes up for itself would be swapped too. Guides avoid that.
  return { ...rebind(template.region, fitted.swaps), id: at.id, box: at.box };
}

/** Makes a template from a guide's layout: its one chart, and the fields that chart reads. Undefined when it has several charts. */
export function templateFrom(name: string, about: string, spec: LayoutSpec): ChartTemplate | undefined {
  const charts = spec.regions.filter((r): r is ChartRegion => r.type === 'chart');
  if (charts.length !== 1) return undefined;
  return { name, title: spec.name, about, fields: fieldsUsed(charts[0]!, spec.fields), region: charts[0]! };
}

/**
 * The axis a range can be dragged along to filter the report: one that shows a date or a number to group by.
 * Power BI filters by a column, so an axis that shows a measure or names does not count.
 */
export function brushAxis(region: ChartRegion, fields: Field[]): 'x' | 'y' | undefined {
  const ok = (id: unknown) => fields.some(f => f.id === id && f.kind === 'category' && f.type !== 'text');
  if (region.chart) {
    if (region.chart.mark === 'arc') return undefined;
    return (['x', 'y'] as const).find(a => ok(region.chart!.encoding[a]?.field));
  }
  type Json = Record<string, unknown>;
  const composed = (o: Json) => ['facet', 'repeat', 'concat', 'hconcat', 'vconcat'].some(k => k in o) || ['row', 'column', 'facet'].some(k => k in ((o.encoding ?? {}) as Json));
  const find = (o: Json, axis: 'x' | 'y'): boolean =>
    ok(((o.encoding as Json | undefined)?.[axis] as Json | undefined)?.field) || (Array.isArray(o.layer) && (o.layer as Json[]).some(l => find(l, axis)));
  const own = (region.vegaLite ?? {}) as Json;
  return composed(own) ? undefined : (['x', 'y'] as const).find(a => find(own, a));
}
