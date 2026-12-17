import { isSettingRef, settingApplies, type Color, type Field, type Size, type Value } from '@visual-forge/spec';
import type { Env, Theme } from './context.ts';

export function resolveColor(color: Color | undefined, env: Env): string | undefined {
  if (color == null) return undefined;
  if (isSettingRef(color)) {
    const value = env.ctx.settings[color.setting] as Color | undefined;
    return isSettingRef(value) ? undefined : resolveColor(value, env);
  }
  const t = env.ctx.theme;
  if (typeof color === 'string') return t.highContrast ? t.foreground : color;
  const accent = /^accent(\d)$/.exec(color.theme);
  if (accent) return t.palette[(+accent[1]! - 1) % t.palette.length]!;
  return t[color.theme as 'foreground' | 'background' | 'muted' | 'good' | 'bad'];
}

export function resolveSize(size: Size | undefined, env: Env): number | undefined {
  if (typeof size === 'number' || size == null) return size;
  const value = Number(env.ctx.settings[size.setting]);
  return Number.isFinite(value) && value > 0 ? value : undefined;
}

/** A colour or font size setting that names the region wins over one for the whole visual. */
function settingFor(type: 'color' | 'fontSize', regionId: string, env: Env): unknown {
  const all = (env.spec.settings ?? []).filter(s => s.type === type);
  const own = all.find(s => settingApplies(s, regionId)) ?? all.find(s => s.appliesTo == null);
  return own && env.ctx.settings[own.id];
}
export const accentFor = (regionId: string, env: Env): string =>
  resolveColor(settingFor('color', regionId, env) as Color | undefined, env) ?? env.ctx.theme.palette[0]!;
export const labelSizeFor = (regionId: string, env: Env): number => {
  const n = Number(settingFor('fontSize', regionId, env));
  return Number.isFinite(n) && n > 0 ? n : 11;
};
export const ownSetting = (type: 'color' | 'fontSize', regionId: string, env: Env): unknown => {
  const s = (env.spec.settings ?? []).find(x => x.type === type && settingApplies(x, regionId));
  return s && env.ctx.settings[s.id];
};

/** Hidden when any toggle that names the region is off. */
export const isVisible = (regionId: string, env: Env): boolean =>
  !(env.spec.settings ?? []).some(s => s.type === 'toggle' && settingApplies(s, regionId) && env.ctx.settings[s.id] === false);

export function fillTokens(text: string, env: Env): string {
  return text
    .replace(/\{\{field:([^}]*)\}\}/g, (_, id: string) => env.fields.get(id.trim())?.displayName
      ?? env.spec.fields.find(f => f.id === id.trim())?.displayName ?? '')
    .replace(/\{\{setting:([^}]*)\}\}/g, (_, id: string) => String(env.ctx.settings[id.trim()] ?? ''));
}

/** The parts of a Power BI format string the kernel understands: prefix, separators, decimals, percent, suffix. */
export function parseFormat(format: string | undefined) {
  const main = (format ?? '').split(';')[0]!.replace(/\\(.)/g, '$1').replace(/"([^"]*)"/g, '$1');
  const m = /^([^#0]*)([#0,]*)(?:\.([#0]+))?(.*)$/.exec(main);
  if (!m || !/[#0]/.test(main)) return undefined;
  const percent = main.includes('%');
  return { prefix: m[1]!, grouped: m[2]!.includes(','), decimals: m[3]?.length ?? 0, percent, suffix: percent ? '%' : m[4]! };
}

const UNITS: [number, string][] = [[1e12, 'T'], [1e9, 'B'], [1e6, 'M'], [1e3, 'K']];

export function formatValue(value: Value | undefined, field?: Field, options: { compact?: boolean; format?: string } = {}): string {
  if (value == null) return '(blank)';
  if (value instanceof Date) return value.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
  if (typeof value !== 'number') return String(value);
  const f = parseFormat(options.format ?? field?.format);
  const fixed = (n: number, min: number, max: number) =>
    n.toLocaleString(undefined, { minimumFractionDigits: min, maximumFractionDigits: max, useGrouping: f ? f.grouped || !!options.compact : true });
  const sign = value < 0 ? '-' : '';
  const size = Math.abs(value);
  if (f?.percent) return `${sign}${f.prefix}${fixed(size * 100, f.decimals, f.decimals)}%`;
  const unit = options.compact ? UNITS.find(([n]) => size >= n && size >= 10000) : undefined;
  if (unit) return `${sign}${f?.prefix ?? ''}${fixed(size / unit[0], 0, size / unit[0] < 100 ? 1 : 0)}${unit[1]}`;
  return `${sign}${f?.prefix ?? ''}${f ? fixed(size, f.decimals, f.decimals) : fixed(size, 0, 2)}${f?.suffix ?? ''}`;
}

/** A Vega expression that labels a number axis the way the field is formatted. */
export function axisLabelExpr(field: Field | undefined, format?: string): string {
  const f = parseFormat(format ?? field?.format);
  if (f?.percent) return `format(datum.value, '.${f.decimals}~%')`;
  const prefix = JSON.stringify(f?.prefix ?? '');
  return `(datum.value < 0 ? '-' : '') + ${prefix} + (abs(datum.value) >= 10000 ? replace(replace(format(abs(datum.value), '.3~s'), 'G', 'B'), 'k', 'K') : format(abs(datum.value), ',.3~f'))`;
}

/** Vega and Vega-Lite config drawn from the report theme. */
export function vegaConfig(theme: Theme, accent: string, labelSize: number): Record<string, unknown> {
  const palette = [accent, ...theme.palette.slice(1)];
  const text = { labelColor: theme.foreground, titleColor: theme.foreground, labelFontSize: labelSize, titleFontSize: labelSize, titleFontWeight: 'normal' };
  return {
    background: 'transparent',
    font: theme.font,
    view: { stroke: null },
    mark: { color: accent },
    // Vega-Lite draws rules in black, and points see-through. Neither suits a dark report.
    rule: { color: accent },
    point: { opacity: 1 },
    axis: { ...text, gridColor: theme.muted, gridOpacity: theme.highContrast ? 0.5 : 0.25, domainColor: theme.muted, tickColor: theme.muted, labelLimit: 140 },
    legend: { ...text, symbolType: 'circle' },
    header: text,
    title: { color: theme.foreground, fontSize: labelSize + 3 },
    text: { color: theme.foreground, fontSize: labelSize },
    range: { category: palette, ordinal: palette, heatmap: [theme.background, accent], ramp: [theme.background, accent] },
  };
}
