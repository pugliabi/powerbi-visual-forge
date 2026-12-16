/** Text, KPI and shape regions, plus the landing state and region errors. */
import type { Aggregate, KpiRegion, ShapeRegion, Size, Style, TextRegion } from '@visual-forge/spec';
import { aggregate } from './chart.ts';
import type { Env } from './context.ts';
import { accentFor, fillTokens, formatValue, labelSizeFor, ownSetting, resolveColor, resolveSize } from './style.ts';

const ROLE_SIZE = { title: 16, subtitle: 13, body: 11, caption: 9 };
const FLEX = { left: 'flex-start', center: 'center', right: 'flex-end' };

export function node(parent: HTMLElement, tag: string, css: Partial<CSSStyleDeclaration>, text?: string): HTMLElement {
  const el = document.createElement(tag);
  Object.assign(el.style, css);
  if (text != null) el.textContent = text;
  parent.appendChild(el);
  return el;
}

const sizeOf = (id: string, style: Style | undefined, env: Env) =>
  resolveSize(style?.fontSize, env) ?? resolveSize(ownSetting('fontSize', id, env) as Size | undefined, env);

export function drawText(el: HTMLElement, region: TextRegion, env: Env): void {
  const { style } = region;
  const role = style?.role ?? 'body';
  const align = style?.align ?? 'left';
  const size = sizeOf(region.id, style, env) ?? Math.max(8, Math.min(ROLE_SIZE[role], el.clientHeight * 0.7));
  const own = ownSetting('color', region.id, env) as Style['color'];
  const text = fillTokens(region.text, env);
  Object.assign(el.style, { display: 'flex', alignItems: 'center', justifyContent: FLEX[align] });
  const span = node(el, 'div', {
    fontSize: `${size}px`, lineHeight: '1.25', textAlign: align, maxWidth: '100%', maxHeight: '100%', overflow: 'hidden', textOverflow: 'ellipsis',
    fontWeight: (style?.bold ?? role === 'title') ? '600' : '400', whiteSpace: role === 'title' || role === 'subtitle' ? 'nowrap' : 'pre-wrap',
    color: resolveColor(style?.color, env) ?? resolveColor(own, env) ?? (role === 'caption' ? env.ctx.theme.muted : env.ctx.theme.foreground),
  }, text);
  span.title = text;
}

export function drawKpi(el: HTMLElement, region: KpiRegion, env: Env): void {
  const { style } = region;
  const field = env.fields.get(region.value.field);
  if (!field) throw new Error(`Add ${env.spec.fields.find(f => f.id === region.value.field)?.displayName ?? region.value.field}.`);
  const align = style?.align ?? 'center';
  const value = kpiValue(field.id, region.value.aggregate, env);
  const text = formatValue(value, field, { compact: true });
  const label = fillTokens(region.label ?? '', env);
  const labelSize = label ? Math.min(labelSizeFor(region.id, env), el.clientHeight * 0.3) : 0;
  const room = el.clientHeight - labelSize * 1.4;
  const size = resolveSize(style?.fontSize, env) ?? Math.max(9, Math.min(room * 0.75, (el.clientWidth / Math.max(3, text.length)) * 1.6, 44));
  Object.assign(el.style, { display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: FLEX[align] });
  node(el, 'div', {
    fontSize: `${size}px`, lineHeight: '1.15', fontWeight: style?.bold === false ? '400' : '600', whiteSpace: 'nowrap',
    color: resolveColor(style?.color, env) ?? resolveColor(ownSetting('color', region.id, env) as Style['color'], env) ?? env.ctx.theme.foreground,
  }, text);
  if (label) node(el, 'div', { fontSize: `${labelSize}px`, lineHeight: '1.3', color: env.ctx.theme.muted, whiteSpace: 'nowrap' }, label);
}

/** First and last mean the earliest and latest date, summed over its rows. With no date, the first and last row. */
export function kpiValue(fieldId: string, how: Aggregate, env: Env): number | null {
  const { rows, fields } = env.ctx;
  const values = (of: typeof rows) => of.map(r => r[fieldId]);
  const date = how === 'first' || how === 'last' ? fields.find(f => f.kind === 'category' && f.type === 'date') : undefined;
  if (!date) return aggregate(values(rows), how);
  const times = rows.filter(r => r[fieldId] != null && r[date.id] != null).map(r => Number(r[date.id]));
  if (!times.length) return null;
  const at = times.reduce((a, b) => (how === 'first' ? Math.min(a, b) : Math.max(a, b)));
  return aggregate(values(rows.filter(r => Number(r[date.id]) === at)), 'sum');
}

export function drawShape(el: HTMLElement, region: ShapeRegion, env: Env): void {
  const ns = 'http://www.w3.org/2000/svg';
  const w = el.clientWidth, h = el.clientHeight;
  const sw = region.strokeWidth ?? (region.stroke || region.shape === 'line' ? 1 : 0);
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('width', String(w));
  svg.setAttribute('height', String(h));
  svg.style.display = 'block';
  const make = (tag: string, attrs: Record<string, string | number>) => {
    const s = document.createElementNS(ns, tag);
    for (const [k, v] of Object.entries(attrs)) s.setAttribute(k, String(v));
    svg.appendChild(s);
  };
  const stroke = resolveColor(region.stroke, env) ?? (region.shape === 'line' ? env.ctx.theme.foreground : 'none');
  // High contrast keeps shapes as outlines so text on top stays readable.
  const fill = env.ctx.theme.highContrast ? 'none' : resolveColor(region.fill, env) ?? 'none';
  const paint = { stroke, 'stroke-width': sw, fill };
  const i = sw / 2;
  if (region.shape === 'rect') make('rect', { x: i, y: i, width: Math.max(0, w - sw), height: Math.max(0, h - sw), rx: 4, ...paint });
  else if (region.shape === 'ellipse') make('ellipse', { cx: w / 2, cy: h / 2, rx: Math.max(0, w / 2 - i), ry: Math.max(0, h / 2 - i), ...paint });
  else {
    const ends = { horizontal: [0, h / 2, w, h / 2], vertical: [w / 2, 0, w / 2, h], down: [0, 0, w, h], up: [0, h, w, 0] }[region.direction ?? (w >= h ? 'horizontal' : 'vertical')];
    make('line', { x1: ends[0]!, y1: ends[1]!, x2: ends[2]!, y2: ends[3]!, ...paint });
  }
  el.appendChild(svg);
}

/** Shown when there is no data: what the visual is and which fields to add. */
export function drawLanding(el: HTMLElement, env: Env): void {
  const { theme } = env.ctx;
  el.dataset.vfState = 'landing';
  const box = node(el, 'div', {
    position: 'absolute', inset: '0', display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center', gap: '6px',
    padding: '8px', boxSizing: 'border-box', overflow: 'hidden', textAlign: 'center', color: theme.foreground, fontSize: '12px',
  });
  node(box, 'div', { fontSize: '14px', fontWeight: '600' }, env.spec.name);
  const ready = env.spec.fields.every(f => f.optional || env.fields.has(f.id));
  node(box, 'div', { color: theme.muted }, ready ? 'No data to show. Refresh the data or change the filters.' : 'Add these fields to get started');
  const list = node(box, 'div', { display: 'flex', flexWrap: 'wrap', gap: '4px', justifyContent: 'center' });
  for (const f of env.spec.fields) {
    const done = env.fields.has(f.id);
    node(list, 'span', { border: `1px solid ${done ? theme.muted : accentFor('', env)}`, borderRadius: '10px', padding: '1px 8px', opacity: done ? '0.6' : '1' },
      `${done ? '\u2713 ' : ''}${f.displayName}${f.optional ? ' (optional)' : ''}`);
  }
}

/** One bad region never blanks the visual. */
export function drawError(el: HTMLElement, error: unknown, env: Env): void {
  el.replaceChildren();
  el.dataset.vfState = 'error';
  const message = error instanceof Error ? error.message : String(error);
  const box = node(el, 'div', {
    width: '100%', height: '100%', boxSizing: 'border-box', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '4px',
    border: `1px dashed ${env.ctx.theme.bad}`, color: env.ctx.theme.bad, fontSize: '11px', textAlign: 'center', overflow: 'hidden',
  }, message);
  box.title = message;
}
