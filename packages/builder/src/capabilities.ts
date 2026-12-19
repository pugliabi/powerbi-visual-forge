import type { LayoutSpec, Setting } from '@visual-forge/spec';

const MAX_ROWS = 30000;

/**
 * Whether the visual filters the report with the filter API, which a filtering brush needs.
 * Power BI ignores selections from a visual that declares a filter property, so it is declared only then,
 * and the adapter sends clicks through the filter API as well (spec section 16).
 */
export const filtersReport = (spec: LayoutSpec, regions: Record<string, string> = {}): boolean =>
  spec.regions.some(r => (r.type === 'custom' && !!regions[r.module]?.includes('applyRangeFilter')) || (r.type === 'chart' && (b => !!b && b.asFilter !== false)((r.chart?.interactions ?? r.interactions)?.brush)));

/** Data roles, table mapping and format objects, all from the spec. */
export function capabilities(spec: LayoutSpec, regions: Record<string, string> = {}): Record<string, unknown> {
  return {
    dataRoles: spec.fields.map(f => ({
      name: f.id, displayName: f.displayName, kind: f.kind === 'category' ? 'Grouping' : 'Measure',
      ...(f.optional ? { description: 'Optional' } : {}),
    })),
    dataViewMappings: [{
      conditions: [Object.fromEntries(spec.fields.map(f => [f.id, { max: 1 }]))],
      table: {
        rows: {
          select: spec.fields.map(f => ({ for: { in: f.id } })),
          dataReductionAlgorithm: { top: { count: MAX_ROWS } },
        },
      },
    }],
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
