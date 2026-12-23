import { mappingOf, mostFields, takesMany, type LayoutSpec, type Setting } from '@visual-forge/spec';

const MAX_ROWS = 30000;

/**
 * Whether the visual filters the report with the filter API, which a filtering brush needs.
 * Power BI ignores selections from a visual that declares a filter property, so it is declared only then,
 * and the adapter sends clicks through the filter API as well (spec section 16).
 */
export const filtersReport = (spec: LayoutSpec, regions: Record<string, string> = {}): boolean =>
  spec.regions.some(r => (r.type === 'custom' && !!regions[r.module]?.includes('applyRangeFilter')) || (r.type === 'chart' && !!r.chart?.interactions?.brush && r.chart.interactions.brush.asFilter !== false));

/** The wells as data roles, the data mapping, drill and format objects, all from the spec. */
export function capabilities(spec: LayoutSpec, regions: Record<string, string> = {}): Record<string, unknown> {
  const reduce = { dataReductionAlgorithm: { top: { count: MAX_ROWS } } };
  const into = (ids: string[]) => ids.map(id => ({ for: { in: id } }));
  const categories = spec.fields.filter(f => f.kind === 'category').map(f => f.id);
  const measures = spec.fields.filter(f => f.kind === 'measure').map(f => f.id);
  const hierarchies = spec.fields.filter(f => f.accepts === 'hierarchy').map(f => f.id);
  const data = mappingOf(spec) === 'categorical'
    ? { categorical: { categories: { ...(categories.length === 1 ? into(categories)[0] : { select: into(categories) }), ...reduce }, values: { select: into(measures) } } }
    : { table: { rows: { select: into(spec.fields.map(f => f.id)), ...reduce } } };
  return {
    dataRoles: spec.fields.map(f => ({
      name: f.id, displayName: f.displayName, kind: f.kind === 'category' ? 'Grouping' : 'Measure',
      ...(f.optional ? { description: 'Optional' } : {}),
    })),
    dataViewMappings: [{
      // A hierarchy well has no limit here: the check in spec section 16 ran without one.
      conditions: [Object.fromEntries(spec.fields.filter(f => f.accepts !== 'hierarchy').map(f => [f.id, { max: takesMany(f) ? mostFields(f) : 1 }]))],
      ...data,
    }],
    ...(hierarchies.length ? { drilldown: { roles: hierarchies } } : {}),
    objects: {
      ...(filtersReport(spec, regions) ? { general: { properties: { filter: { type: { filter: true } } } } } : {}),
      ...(spec.settings?.length
        ? { settings: { displayName: spec.name, properties: Object.fromEntries(spec.settings.map(s => [s.id, { displayName: s.label, type: propertyType(s) }])) } }
        : {}),
    },
    tooltips: { supportedTypes: { default: true, canvas: true }, roles: spec.fields.map(f => f.id) },
    supportsLandingPage: true,
    supportsEmptyDataView: true,
    supportsMultiVisualSelection: true,
    suppressDefaultTitle: true,
    privileges: [],
  };
}

function propertyType(s: Setting): Record<string, unknown> {
  switch (s.type) {
    case 'toggle': return { bool: true };
    case 'color': return { fill: { solid: { color: true } } };
    case 'fontSize': return { formatting: { fontSize: true } };
    case 'number': return { numeric: true };
    case 'choice': return { enumeration: s.choices.map(c => ({ value: c.value, displayName: c.label })) };
    case 'text': return { text: true };
  }
}
