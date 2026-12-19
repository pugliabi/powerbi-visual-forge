/** Edits the studio makes by hand. Each returns a new spec that still passes the checks. */
import { listOf } from './helpers.ts';
import { relaxUnusedFields } from './sketch.ts';
import { brushAxis } from './template.ts';
import type { Field, LayoutSpec, Region, Setting } from './types.ts';

/** Repairs what an edit can break: settings for deleted regions, unused required fields, brushes on a text axis. */
export function tidy(spec: LayoutSpec): LayoutSpec {
  const ids = new Set(spec.regions.map(r => r.id));
  const fields = new Map(spec.fields.map(f => [f.id, f]));
  const regions = spec.regions.map((r): Region => {
    if (r.type === 'chart' && r.vegaLite && r.interactions?.brush) {
      const { brush, ...rest } = r.interactions;
      return brush.asFilter === false || brushAxis(r, spec.fields) === brush.axis ? r : { ...r, interactions: rest };
    }
    if (r.type !== 'chart' || !r.chart?.interactions?.brush) return r;
    const { brush, ...rest } = r.chart.interactions;
    const on = fields.get(r.chart.encoding[brush.axis]?.field ?? '');
    const usable = r.chart.mark !== 'arc' && on && (brush.asFilter === false || (on.kind === 'category' && on.type !== 'text'));
    return usable ? r : { ...r, chart: { ...r.chart, interactions: rest } };
  });
  const settings = (spec.settings ?? []).flatMap((s): Setting[] => {
    if (s.appliesTo == null) return [s];
    const left = listOf(s.appliesTo).filter(id => ids.has(id));
    return left.length ? [{ ...s, appliesTo: left.length === 1 ? left[0]! : left }] : [];
  });
  return relaxUnusedFields({ ...spec, regions, settings });
}

export const updateRegion = (spec: LayoutSpec, id: string, change: (r: Region) => Region): LayoutSpec =>
  tidy({ ...spec, regions: spec.regions.map(r => (r.id === id ? change(r) : r)) });

export const removeRegion = (spec: LayoutSpec, id: string): LayoutSpec =>
  spec.regions.length > 1 ? tidy({ ...spec, regions: spec.regions.filter(r => r.id !== id) }) : spec;

/** Moves a region towards the front (1) or the back (-1). */
export function moveRegion(spec: LayoutSpec, id: string, by: 1 | -1): LayoutSpec {
  const regions = [...spec.regions];
  const from = regions.findIndex(r => r.id === id);
  const to = from + by;
  if (from < 0 || to < 0 || to >= regions.length) return spec;
  [regions[from], regions[to]] = [regions[to]!, regions[from]!];
  return { ...spec, regions };
}

/** What is wrong with a field list, in words for the person typing it. */
export function fieldListProblem(fields: Field[]): string | undefined {
  const categories = fields.filter(f => f.kind === 'category').length;
  const measures = fields.length - categories;
  if (fields.some(f => !f.displayName.trim())) return 'Every field needs a name.';
  if (new Set(fields.map(f => f.displayName.trim().toLowerCase())).size !== fields.length) return 'Two fields have the same name.';
  if (categories < 1 || categories > 3) return 'Use one to three fields to group by.';
  if (measures < 1 || measures > 8) return 'Use one to eight measures.';
  return undefined;
}
