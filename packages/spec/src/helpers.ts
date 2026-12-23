import type { Column, Field, FieldType, LayoutSpec, Setting, SettingRef } from './types.ts';

export function listOf<T>(value: T | T[] | undefined | null): T[] {
  return value == null ? [] : Array.isArray(value) ? value : [value];
}

export function isSettingRef(value: unknown): value is SettingRef {
  return !!value && typeof value === 'object' && typeof (value as SettingRef).setting === 'string';
}

export function settingApplies(setting: Setting, regionId: string): boolean {
  return listOf(setting.appliesTo).includes(regionId);
}

export function defaultSettings(spec: LayoutSpec): Record<string, unknown> {
  return Object.fromEntries((spec.settings ?? []).map(s => [s.id, s.default]));
}

/** True for a well that takes several fields, side by side or as levels. */
export const takesMany = (well: Field): boolean => well.accepts === 'many' || well.accepts === 'hierarchy';

/** Most fields a well takes. */
export const mostFields = (well: Field): number => (takesMany(well) ? well.max ?? (well.kind === 'measure' ? 8 : 5) : 1);

/** The key of a field's values in a row: the well's id, or "measures_1", "measures_2" in a well that takes several. */
export const columnId = (well: Field, position: number): string => (takesMany(well) ? `${well.id}_${position + 1}` : well.id);

/** The field at `position` in a well, named and formatted like the real or sample field dropped there. */
export function columnOf(well: Field, position: number, real: { displayName: string; type?: FieldType; format?: string }): Column {
  const { sample: _sample, accepts: _accepts, max: _max, ...rest } = well;
  return { ...rest, id: columnId(well, position), well: well.id, displayName: real.displayName, type: real.type ?? well.type, ...(real.format ?? well.format ? { format: real.format ?? well.format } : {}) };
}

/** The sample fields of every well, as the preview and the test report see them. */
export function sampleColumns(wells: Field[]): Column[] {
  return wells.flatMap(well => (well.sample?.length ? well.sample : [{ displayName: well.displayName }]).slice(0, mostFields(well)).map((s, i) => columnOf(well, i, s)));
}

/** How Power BI hands over the data. A hierarchy needs the categorical mapping, so a click can drill into one item. */
export const mappingOf = (spec: Pick<LayoutSpec, 'fields' | 'dataMapping'>): 'table' | 'categorical' =>
  spec.dataMapping ?? (spec.fields.some(f => f.accepts === 'hierarchy') ? 'categorical' : 'table');

/** "Net Sales" becomes "netSales". Unique within `taken`. */
export function toId(name: string, taken: Iterable<string> = []): string {
  const words = name.normalize('NFKD').replace(/[^A-Za-z0-9]+/g, ' ').trim().split(' ').filter(Boolean);
  let id = words.map((w, i) => (i ? w[0]!.toUpperCase() : w[0]!.toLowerCase()) + w.slice(1)).join('').slice(0, 34);
  if (!/^[A-Za-z]/.test(id)) id = `f${id}`;
  const used = new Set(taken);
  let unique = id;
  for (let n = 2; used.has(unique); n++) unique = `${id}${n}`;
  return unique;
}

/**
 * Parses "Date:date,Series:text?,Value:number". A trailing "?" marks the well optional. Numbers are measures.
 * "Measures:number:many" takes several fields, and "Category:text:hierarchy" takes levels to drill through.
 */
export function parseFields(text: string): Field[] {
  const fields: Field[] = [];
  for (const part of text.split(',').map(p => p.trim()).filter(Boolean)) {
    const accepts = /:(many|hierarchy)\??$/i.exec(part)?.[1]?.toLowerCase() as 'many' | 'hierarchy' | undefined;
    const optional = part.endsWith('?');
    const rest = part.replace(/\?$/, '').replace(/:(many|hierarchy)$/i, '');
    const at = rest.lastIndexOf(':');
    const displayName = (at < 0 ? rest : rest.slice(0, at)).trim();
    const type = (at < 0 ? 'text' : rest.slice(at + 1)).trim().toLowerCase();
    if (!displayName || !['date', 'text', 'number'].includes(type) || (accepts === 'hierarchy' && type === 'number')) {
      throw new Error(`Cannot read field "${part}". Use Name:type, where type is date, text or number. Add :many for several fields, or :hierarchy for levels to drill.`);
    }
    fields.push({
      id: toId(displayName, fields.map(f => f.id)),
      displayName,
      kind: type === 'number' ? 'measure' : 'category',
      type: type as FieldType,
      ...(optional ? { optional } : {}),
      ...(accepts ? { accepts, sample: sampleNames(displayName, type as FieldType, accepts) } : {}),
    });
  }
  return fields;
}

/** Sample fields for a well that takes several, so a new visual has something to show. */
export function sampleNames(well: string, type: FieldType, accepts: 'many' | 'hierarchy'): { displayName: string; type?: FieldType }[] {
  const names = accepts === 'hierarchy'
    ? (type === 'date' || /date|time|year|month|period/i.test(well) ? ['Year', 'Quarter', 'Month'] : ['Product category', 'Product'])
    : type === 'number' ? ['Sales', 'Units', 'Returns'] : ['Region', 'Channel'];
  // A level called Year holds "2025", not a date.
  return names.map(displayName => ({ displayName, ...(accepts === 'hierarchy' && type === 'date' ? { type: 'text' as const } : {}) }));
}
