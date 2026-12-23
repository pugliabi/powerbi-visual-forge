/** The page inside the sandboxed preview frame: the visual alone, or the pretend report around it. */
import { formatValue, render, resetSelection, type RegionModules } from '@visual-forge/kernel';
import { defaultSettings, type LayoutSpec, type Setting } from '@visual-forge/spec';
import type { FrameMessage, ShowMessage } from './messages.ts';
import { previewContext, themes } from './preview-adapter.ts';
import { PretendReport } from './report.ts';

type Attrs = Record<string, string | number | boolean | ((e: any) => void) | undefined>;
function h(tag: string, attrs: Attrs = {}, ...children: (Node | string)[]): HTMLElement {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (typeof v === 'function') el.addEventListener(k, v);
    else if (k === 'style') el.style.cssText = String(v);
    else if (v === true) el.setAttribute(k, '');
    else if (v !== false && v !== undefined) el.setAttribute(k, String(v));
  }
  el.append(...children);
  return el;
}

// The frame has an opaque origin, so it cannot name the studio's. The studio checks who sent each message.
const send = (m: FrameMessage) => window.parent.postMessage(m, '*');

const visual = h('div', { id: 'visual' });
const holder = h('div', { class: 'holder' }, visual);
const drill = h('div', { class: 'drill companion', role: 'toolbar', 'aria-label': 'Drill' });
const bars = h('div', { class: 'bars' });
const slicer = h('div', { class: 'slicer' });
const barTitle = h('h2');
const slicerTitle = h('h2');
const pane = h('div', { class: 'pane' });
const status = h('div', { class: 'status', role: 'status' });
const tip = h('div', { class: 'tip', hidden: true });
const menu = h('div', { class: 'menu', hidden: true });
document.body.append(
  h('main', {},
    h('section', { class: 'tile visual-tile', 'aria-label': 'Your visual' }, drill, holder),
    h('section', { class: 'tile companion bar-tile' }, barTitle, bars),
    h('section', { class: 'tile companion slicer-tile' }, slicerTitle, slicer),
    h('aside', { class: 'companion pane-tile' }, h('h2', {}, 'Format'), pane)),
  h('footer', { class: 'companion' }, status), tip, menu);

let shown: ShowMessage | undefined;
let report: PretendReport | undefined;
let settings: Record<string, unknown> = {};
let settingsOf = '';
let modules: RegionModules = {};
let loadedScript = '';

window.addEventListener('message', e => {
  if (e.source !== window.parent || (e.data as ShowMessage)?.type !== 'show') return;
  show(e.data as ShowMessage);
});
window.addEventListener('click', () => { menu.hidden = true; });

function show(message: ShowMessage): void {
  const old = shown;
  shown = message;
  const { spec, rows } = message;
  // Keep the report's selections while only the look changes.
  const sameData = old && JSON.stringify([old.spec.fields, old.rows]) === JSON.stringify([spec.fields, rows]);
  if (!report || !sameData) report = new PretendReport(spec.fields, rows);
  const key = JSON.stringify([spec.settings, message.theme]);
  if (key !== settingsOf) { settingsOf = key; settings = defaultSettings(spec); drawPane(spec); }
  if ((message.regionScript ?? '') !== loadedScript) loadRegions(message.regionScript ?? '');
  const theme = message.theme ?? 'light';
  const t = themes[theme];
  Object.assign(document.body.dataset, { mode: message.mode, theme });
  for (const [k, v] of Object.entries({ fg: t.foreground, bg: t.background, muted: t.muted, accent: t.palette[0]! })) document.body.style.setProperty(`--${k}`, v);
  drawAll();
}

function loadRegions(script: string): void {
  loadedScript = script;
  const w = window as unknown as { __vfRegions: RegionModules };
  w.__vfRegions = {};
  if (script) {
    const tag = document.createElement('script');
    tag.textContent = script;
    document.head.append(tag);
    tag.remove();
  }
  modules = w.__vfRegions;
}

function drawVisual(): void {
  if (!shown || !report) return;
  const viewport = { width: holder.clientWidth, height: holder.clientHeight };
  if (!viewport.width || !viewport.height) return;
  drawDrill();
  render(visual, shown.spec, previewContext({
    report, viewport, settings, theme: shown.theme ?? 'light', empty: !!shown.empty,
    changed(what, name, detail) {
      log(name, detail);
      if (what === 'all') drawAll(); else drawCompanions();
    },
    tooltip(at) {
      tip.hidden = !at?.items.length;
      if (!at) return;
      tip.replaceChildren(...at.items.map(i => h('div', {}, h('span', {}, i.name), h('b', {}, i.value))));
      tip.style.left = `${Math.max(4, Math.min(at.x + 12, innerWidth - tip.offsetWidth - 4))}px`;
      tip.style.top = `${Math.max(4, Math.min(at.y + 12, innerHeight - tip.offsetHeight - 4))}px`;
    },
    menu({ x, y, row }) {
      log('showContextMenu', row === null ? 'empty space' : `row ${row}`);
      menu.hidden = false;
      menu.replaceChildren(h('div', {}, 'Power BI opens its menu here'), h('small', {}, row === null ? 'No data point' : 'On a data point'));
      menu.style.left = `${x}px`;
      menu.style.top = `${y}px`;
    },
    rendered() {
      const failed = [...visual.querySelectorAll<HTMLElement>('[data-vf-state=error]')];
      send({ type: 'rendered', errors: failed.map(e => `${e.dataset.vfRegion}: ${e.textContent}`) });
    },
  }), modules);
}

function drawCompanions(): void {
  if (!shown || !report || shown.mode !== 'report') return;
  const r = report;
  const empty = !!shown.empty;
  barTitle.textContent = `${r.measure.displayName} by ${r.barField.displayName}`;
  const data = empty ? [] : r.bars();
  const max = Math.max(1, ...data.map(d => d.total));
  const every = Math.ceil(data.length / 6);
  bars.replaceChildren(...data.map((d, i) => h('button', {
    class: 'bar', title: `${formatValue(d.value, r.barField)}: ${formatValue(d.total, r.measure)}`,
    'data-total': d.total, 'aria-pressed': String(r.bar !== undefined && d.on), style: `opacity:${d.on ? 1 : 0.35}`,
    click: () => { r.selectBar(d.value); resetSelection(visual); log('bar chart', formatValue(d.value, r.barField)); drawAll(); },
  }, h('i', { style: `height:calc((100% - 16px) * ${Math.max(0, d.total) / max})` }), h('span', {}, i % every ? '' : shortLabel(d.value)))));

  slicerTitle.textContent = r.slicerField.displayName;
  slicer.replaceChildren(...(empty ? [] : r.slicerValues()).map(v => h('label', {},
    h('input', { type: 'checkbox', checked: v.on, change: () => { r.toggleSlicer(v.value); log('slicer', formatValue(v.value, r.slicerField)); drawAll(); } }),
    formatValue(v.value, r.slicerField))));
}

const shortLabel = (v: unknown) => (v instanceof Date ? v.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : String(v ?? '(blank)'));

/** The drill buttons Power BI puts on a visual with a hierarchy, with the same names. */
function drawDrill(): void {
  const r = report;
  drill.hidden = !r || r.levels.length < 2 || shown?.mode !== 'report' || !!shown?.empty;
  if (!r || drill.hidden) return;
  const button = (label: string, text: string, on: boolean, act: () => void, pressed?: boolean) => h('button', {
    type: 'button', 'aria-label': label, title: label, disabled: !on, ...(pressed === undefined ? {} : { 'aria-pressed': String(pressed) }),
    click: () => { act(); log(label, r.level); drawAll(); },
  }, text);
  drill.replaceChildren(
    button('Drill up', '\u2191', r.canDrillUp, () => r.drillUp()),
    button(r.drillMode ? 'Drill mode is on: click a data point to drill' : 'Click to turn on drill down', '\u2193', r.canDrillDown || r.drillMode, () => { r.drillMode = !r.drillMode; }, r.drillMode),
    button('Go to the next level in the hierarchy', '\u21ca', r.canDrillDown, () => r.nextLevel()),
    button('Expand all down one level in the hierarchy', '\u2ad8', r.canDrillDown, () => r.expand()),
    h('span', {}, r.level));
}

function drawAll(): void { drawDrill(); drawVisual(); drawCompanions(); }

function log(name: string, detail: string): void {
  status.textContent = detail ? `${name}: ${detail}` : name;
  send({ type: 'event', name, detail });
}

/** The mock format pane, generated from the spec's settings the way Power BI's is. */
function drawPane(spec: LayoutSpec): void {
  const set = (s: Setting, value: unknown) => { settings = { ...settings, [s.id]: value }; drawVisual(); };
  const themeHex = (v: unknown) => {
    if (typeof v === 'string') return v;
    const name = (v as { theme: string }).theme;
    const t = themes[shown?.theme ?? 'light'];
    const accent = /^accent(\d)$/.exec(name);
    return accent ? t.palette[+accent[1]! - 1]! : String(t[name as 'foreground']);
  };
  const input = (s: Setting): HTMLElement => {
    switch (s.type) {
      case 'toggle': return h('input', { type: 'checkbox', checked: s.default, change: e => set(s, e.target.checked) });
      case 'color': return h('input', { type: 'color', value: themeHex(s.default), input: e => set(s, e.target.value) });
      case 'choice': return h('select', { change: e => set(s, e.target.value) }, ...s.choices.map(c => h('option', { value: c.value, selected: c.value === s.default }, c.label)));
      case 'text': return h('input', { type: 'text', value: s.default, input: e => set(s, e.target.value) });
      default: return h('input', { type: 'number', value: s.default, min: s.min, max: s.max, input: e => { if (e.target.value !== '') set(s, Number(e.target.value)); } });
    }
  };
  const list = spec.settings ?? [];
  pane.replaceChildren(...(list.length ? list.map(s => h('label', {}, h('span', {}, s.label), input(s))) : [h('p', {}, 'This visual has no settings.')]));
}

new ResizeObserver(() => drawVisual()).observe(holder);
send({ type: 'ready' });
