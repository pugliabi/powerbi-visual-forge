import type { Field, FieldType, LayoutSpec, Setting, SettingRef } from './types.ts';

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

/** Parses "Date:date,Series:text?,Value:number". A trailing "?" marks the field optional. Numbers are measures. */
export function parseFields(text: string): Field[] {
  const fields: Field[] = [];
  for (const part of text.split(',').map(p => p.trim()).filter(Boolean)) {
    const at = part.lastIndexOf(':');
    const displayName = (at < 0 ? part : part.slice(0, at)).trim();
    let type = (at < 0 ? 'text' : part.slice(at + 1)).trim().toLowerCase();
    const optional = type.endsWith('?');
    if (optional) type = type.slice(0, -1);
    if (!displayName || !['date', 'text', 'number'].includes(type)) {
      throw new Error(`Cannot read field "${part}". Use Name:type, where type is date, text or number.`);
    }
    fields.push({
      id: toId(displayName, fields.map(f => f.id)),
      displayName,
      kind: type === 'number' ? 'measure' : 'category',
      type: type as FieldType,
      ...(optional ? { optional } : {}),
    });
  }
  return fields;
}
