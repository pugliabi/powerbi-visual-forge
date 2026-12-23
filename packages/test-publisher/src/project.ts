/** Generates the test project: a small model with the sample rows, and a report with the visual, a core chart and a core slicer. */
import { sampleColumns, type Field, type LayoutSpec, type Row, type Value } from '@visual-forge/spec';
import JSZip from 'jszip';

export type FileMap = Record<string, string | Uint8Array>;
export const PROJECT = 'VisualForgeTest';
const TABLE = 'Data';
const SCHEMA = 'https://developer.microsoft.com/json-schemas/fabric';
const json = (v: unknown) => JSON.stringify(v, null, 2);

export interface TestProjectInput {
  spec: LayoutSpec;
  rows: Row[];
  /** The slot build: the visual under its fixed test GUID. */
  slotPackage: Uint8Array;
}

/** Every file of the project, with paths relative to its folder. */
export async function generateTestProject(input: TestProjectInput): Promise<FileMap> {
  return {
    [`${PROJECT}.pbip`]: json({
      $schema: `${SCHEMA}/pbip/pbipProperties/1.0.0/schema.json`, version: '1.0',
      artifacts: [{ report: { path: `${PROJECT}.Report` } }], settings: { enableAutoRecovery: true },
    }),
    ...prefix(`${PROJECT}.SemanticModel`, modelFiles(input.spec, input.rows)),
    ...prefix(`${PROJECT}.Report`, await reportFiles(input)),
  };
}

const prefix = (dir: string, files: FileMap): FileMap => Object.fromEntries(Object.entries(files).map(([p, c]) => [`${dir}/${p}`, c]));

// ---- Semantic model -----------------------------------------------------------------------------

export function modelFiles(spec: LayoutSpec, rows: Row[]): FileMap {
  return {
    'definition.pbism': json({ $schema: `${SCHEMA}/item/semanticModel/definitionProperties/1.0.0/schema.json`, version: '4.2', settings: {} }),
    'definition/database.tmdl': 'database\n\tcompatibilityLevel: 1567\n',
    // Auto date/time off: a date must arrive as a date, not as a hierarchy.
    'definition/model.tmdl': `model Model\n\tculture: en-US\n\tdefaultPowerBIDataSourceVersion: powerBI_V3\n\tsourceQueryCulture: en-US\n\nannotation __PBI_TimeIntelligenceEnabled = 0\n\nref table ${TABLE}\n`,
    // One column per sample field. The wells keep their own names in the visual.
    [`definition/tables/${TABLE}.tmdl`]: tableTmdl(sampleColumns(spec.fields), rows),
  };
}

const tmdlName = (n: string) => (/^[A-Za-z_]\w*$/.test(n) ? n : `'${n.replaceAll("'", "''")}'`);
const mText = (s: string) => `"${s.replaceAll('"', '""').replace(/\r?\n/g, '#(lf)')}"`;
const mName = (s: string) => `#${mText(s)}`;

function mValue(v: Value | undefined, f: Field): string {
  if (v == null) return 'null';
  if (v instanceof Date) return `#datetime(${v.getFullYear()}, ${v.getMonth() + 1}, ${v.getDate()}, ${v.getHours()}, ${v.getMinutes()}, ${v.getSeconds()})`;
  return f.type === 'number' ? String(Number(v)) : mText(String(v).replaceAll('#(', '#(#)('));
}

function tableTmdl(fields: Field[], rows: Row[]): string {
  const mType = { date: 'datetime', text: 'text', number: 'number' };
  const type = { date: 'dateTime', text: 'string', number: 'double' };
  const columns = fields.map(f => [
    `\tcolumn ${tmdlName(f.displayName)}`,
    `\t\tdataType: ${type[f.type]}`,
    ...(f.type === 'date' ? ['\t\tformatString: Short Date'] : f.format ? [`\t\tformatString: ${f.format}`] : []),
    `\t\tsummarizeBy: ${f.kind === 'measure' ? 'sum' : 'none'}`,
    `\t\tsourceColumn: ${f.displayName}`,
    '',
  ].join('\n'));
  const body = [
    'let',
    '    Source = #table(',
    `        type table [${fields.map(f => `${mName(f.displayName)} = nullable ${mType[f.type]}`).join(', ')}],`,
    '        {',
    rows.map(r => `            {${fields.map(f => mValue(r[f.id], f)).join(', ')}}`).join(',\n'),
    '        }',
    '    )',
    'in',
    '    Source',
  ].join('\n').split('\n').map(l => `\t\t\t\t${l}`).join('\n');
  return `table ${TABLE}\n\n${columns.join('\n')}\n\tpartition ${TABLE} = m\n\t\tmode: import\n\t\tsource =\n${body}\n`;
}

// ---- Report -------------------------------------------------------------------------------------

async function reportFiles({ spec, slotPackage }: TestProjectInput): Promise<FileMap> {
  const slot = await unpack(slotPackage);
  const columns = sampleColumns(spec.fields);
  const categories = columns.filter(f => f.kind === 'category');
  const measure = columns.find(f => f.kind === 'measure')!;
  // Each well gets its sample fields. A hierarchy starts at its top level, as it does when a user fills the well.
  const wells = Object.fromEntries(spec.fields.map(w => [w.id, columns.filter(c => c.well === w.id).map((c, at) => ({ ...c, inactive: w.accepts === 'hierarchy' && at > 0 }))]));
  const slicerField = categories.findLast(f => f.type === 'text') ?? categories[0]!;

  const room = { width: 800, height: 656 };
  const scale = Math.min(room.width / spec.canvas.width, room.height / spec.canvas.height);
  const size = { width: Math.round(spec.canvas.width * scale), height: Math.round(spec.canvas.height * scale) };
  const page = 'visualforgetest';
  const visuals = [
    visual('slot', { x: 32, y: 32, ...size }, slot.guid, wells),
    visual('companionchart', { x: 864, y: 32, width: 384, height: 320 }, 'columnChart', { Category: [categories[0]!], Y: [measure] }),
    visual('companionslicer', { x: 864, y: 368, width: 384, height: 320 }, 'slicer', { Values: [slicerField] }),
  ];
  return {
    'definition.pbir': json({ $schema: `${SCHEMA}/item/report/definitionProperties/2.0.0/schema.json`, version: '4.0', datasetReference: { byPath: { path: `../${PROJECT}.SemanticModel` } } }),
    'definition/version.json': json({ $schema: `${SCHEMA}/item/report/definition/versionMetadata/1.0.0/schema.json`, version: '2.0.0' }),
    'definition/report.json': json({
      $schema: `${SCHEMA}/item/report/definition/report/3.0.0/schema.json`,
      themeCollection: {},
      resourcePackages: [{ name: slot.guid, type: 'CustomVisual', items: [{ name: slot.resource, path: slot.resource, type: 'CustomVisualMetadata' }] }],
      settings: { useStylableVisualContainerHeader: true, defaultDrillFilterOtherVisuals: true, useEnhancedTooltips: true },
    }),
    'definition/pages/pages.json': json({ $schema: `${SCHEMA}/item/report/definition/pagesMetadata/1.0.0/schema.json`, pageOrder: [page], activePageName: page }),
    [`definition/pages/${page}/page.json`]: json({
      $schema: `${SCHEMA}/item/report/definition/page/2.0.0/schema.json`, name: page, displayName: `Test: ${spec.name}`.slice(0, 80), displayOption: 'FitToPage', height: 720, width: 1280,
      // Core charts highlight by default. The visual takes filters, so ask for filters both ways.
      visualInteractions: [{ source: 'slot', target: 'companionchart', type: 'DataFilter' }, { source: 'companionchart', target: 'slot', type: 'DataFilter' }],
    }),
    ...Object.fromEntries(visuals.map(v => [`definition/pages/${page}/visuals/${v.name}/visual.json`, json(v)])),
    ...prefix(`CustomVisuals/${slot.guid}`, slot.files),
  };
}

function visual(name: string, position: { x: number; y: number; width: number; height: number }, visualType: string, roles: Record<string, (Field & { inactive?: boolean })[]>) {
  return {
    $schema: `${SCHEMA}/item/report/definition/visualContainer/2.4.0/schema.json`,
    name,
    position: { ...position, z: 0, tabOrder: 0 },
    visual: {
      visualType,
      query: { queryState: Object.fromEntries(Object.entries(roles).map(([role, fields]) => [role, { projections: fields.map(projection) }])) },
      drillFilterOtherVisuals: true,
    },
  };
}

function projection(f: Field & { inactive?: boolean }) {
  const column = { Column: { Expression: { SourceRef: { Entity: TABLE } }, Property: f.displayName } };
  return f.kind === 'category'
    ? { field: column, queryRef: `${TABLE}.${f.displayName}`, nativeQueryRef: f.displayName, ...(f.inactive ? {} : { active: true }) }
    : { field: { Aggregation: { Expression: column, Function: 0 } }, queryRef: `Sum(${TABLE}.${f.displayName})`, nativeQueryRef: `Sum of ${f.displayName}` };
}

async function unpack(bytes: Uint8Array): Promise<{ guid: string; resource: string; files: FileMap }> {
  const zip = await JSZip.loadAsync(bytes);
  const files: FileMap = {};
  for (const entry of Object.values(zip.files)) if (!entry.dir) files[entry.name] = await entry.async('uint8array');
  const meta = JSON.parse(await zip.file('package.json')!.async('string')) as { visual: { guid: string } };
  return { guid: meta.visual.guid, resource: `${meta.visual.guid}.pbiviz.json`, files };
}
