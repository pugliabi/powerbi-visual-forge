import { toId } from './helpers.ts';
import type { Box, Channel, Field, LayoutSpec, Mark, Region, Setting } from './types.ts';

/** A sketch is stored as shapes, never as a picture. Boxes are fractions of the canvas. */
export type SketchKind = Mark | 'title' | 'text' | 'kpi' | 'rect' | 'ellipse' | 'rule' | 'box';
export interface SketchShape {
  id: string;
  kind: SketchKind;
  box: Box;
  direction?: 'horizontal' | 'vertical' | 'down' | 'up';
  /** Words on or about the shape: the caption of a text, or a hint for the agent. */
  note?: string;
}
export interface Sketch { canvas: { width: number; height: number }; shapes: SketchShape[] }

export const isChartKind = (kind: SketchKind): kind is Mark => ['bar', 'column', 'lollipop', 'line', 'area', 'point', 'arc'].includes(kind);

/** Builds one region with sensible bindings. Shared by the sketch path and the "add region" menu. */
export function makeRegion(shape: Omit<SketchShape, 'id'>, fields: Field[], taken: string[]): Region {
  const { kind, box, note, direction } = shape;
  const categories = fields.filter(f => f.kind === 'category');
  const main = fields.find(f => f.kind === 'measure')!;
  const id = toId(kind === 'box' ? 'panel' : kind, taken);
  if (isChartKind(kind)) return makeChart(id, kind, box, fields);
  switch (kind) {
    case 'title': {
      const by = categories.find(f => f.type === 'date') ?? categories[0]!;
      return { id, type: 'text', box, text: note?.trim() || `{{field:${main.id}}} by {{field:${by.id}}}`, style: { role: 'title' } };
    }
    case 'text':
      return { id, type: 'text', box, text: note?.trim() || 'Text', style: { role: 'body' } };
    case 'kpi':
      return { id, type: 'kpi', box, value: { field: main.id, aggregate: 'sum' }, label: note?.trim() || `{{field:${main.id}}}` };
    case 'rule':
      return { id, type: 'shape', box, shape: 'line', stroke: { theme: 'muted' }, strokeWidth: 2, direction: direction ?? (box.w >= box.h ? 'horizontal' : 'vertical') };
    case 'ellipse':
      return { id, type: 'shape', box, shape: 'ellipse', stroke: { theme: 'muted' }, strokeWidth: 1 };
    default:
      return { id, type: 'shape', box, shape: 'rect', stroke: { theme: 'muted' }, strokeWidth: 1 };
  }
}

function makeChart(id: string, mark: Mark, box: Box, fields: Field[]): Region {
  const categories = fields.filter(f => f.kind === 'category');
  const [main, second] = fields.filter(f => f.kind === 'measure') as [Field, Field?];
  const date = categories.find(f => f.type === 'date');
  const text = categories.find(f => f.type === 'text');
  const axis = (mark === 'line' || mark === 'area' ? date ?? text : text ?? date) ?? categories[0]!;
  const split = categories.find(f => f !== axis && f.type === 'text');
  const color: { color?: Channel } = split ? { color: { field: split.id } } : {};
  const select = 'point' as const;
  const region = (encoding: object, interactions: object = { select }): Region =>
    ({ id, type: 'chart', box, chart: { mark, encoding, interactions } });

  if (mark === 'arc') return region({ size: { field: main.id }, color: { field: axis.id } });
  if (mark === 'point' && second) return region({ x: { field: main.id }, y: { field: second.id }, color: { field: axis.id } });
  if (mark === 'lollipop') { // one dot per name, longest first. Labels replace the axis.
    return region({ x: { field: main.id }, y: { field: axis.id, ...(axis.type === 'text' ? { sort: '-value' } : {}) }, label: { field: main.id } });
  }
  if (mark === 'bar') return region({ x: { field: main.id }, y: { field: axis.id, ...(axis.type === 'text' ? { sort: '-value' } : {}) }, ...color });
  const brushable = (mark === 'line' || mark === 'area') && axis.type === 'date';
  return region(
    { x: { field: axis.id }, y: { field: main.id }, ...color },
    { select, ...(brushable ? { brush: { axis: 'x', asFilter: true } } : {}) },
  );
}

/** Turns a sketch into a layout with no AI. Plain shapes go behind charts and text, biggest first. */
export function sketchToSpec(sketch: Sketch, fields: Field[], name: string): LayoutSpec {
  const isBack = (s: SketchShape) => ['rect', 'ellipse', 'box'].includes(s.kind);
  const area = (s: SketchShape) => s.box.w * s.box.h;
  const ordered = [
    ...sketch.shapes.filter(isBack).sort((a, b) => area(b) - area(a)),
    ...sketch.shapes.filter(s => !isBack(s)),
  ];
  const regions: Region[] = [];
  for (const s of ordered) regions.push(makeRegion({ ...s, box: clampBox(s.box) }, fields, regions.map(r => r.id)));
  return relaxUnusedFields({ specVersion: 1, name, canvas: sketch.canvas, fields, regions, settings: standardSettings(regions) });
}

/** Marks fields that nothing uses as optional, so a sketch that skips a field still builds. */
export function relaxUnusedFields(spec: LayoutSpec): LayoutSpec {
  const text = JSON.stringify(spec.regions);
  const used = (id: string) => text.includes(`"field":"${id}"`) || text.includes(`{{field:${id}}}`);
  return { ...spec, fields: spec.fields.map(f => (used(f.id) ? f : { ...f, optional: true })) };
}

export function standardSettings(regions: Region[]): Setting[] {
  const settings: Setting[] = [];
  const title = regions.find(r => r.type === 'text' && r.style?.role === 'title');
  if (title) settings.push({ id: 'showTitle', type: 'toggle', label: 'Title', default: true, appliesTo: title.id });
  settings.push({ id: 'accent', type: 'color', label: 'Accent', default: { theme: 'accent1' } });
  settings.push({ id: 'labelSize', type: 'fontSize', label: 'Label size', default: 11, min: 6, max: 40 });
  return settings;
}

/** The layout a new project starts with. */
export function starterSpec(name: string, fields: Field[]): LayoutSpec {
  const hasDate = fields.some(f => f.kind === 'category' && f.type === 'date');
  const shapes: SketchShape[] = [
    { id: 'a', kind: 'title', box: { x: 0, y: 0, w: 1, h: 0.14 } },
    { id: 'b', kind: hasDate ? 'line' : 'bar', box: { x: 0, y: 0.14, w: 1, h: 0.86 } },
  ];
  return sketchToSpec({ canvas: { width: 640, height: 360 }, shapes }, fields, name);
}

/** Keeps a box inside the canvas and at least 2% in each direction, rounded to a tenth of a percent. */
export function clampBox(box: Box): Box {
  const r = (n: number) => Math.round(n * 1000) / 1000;
  const w = Math.min(1, Math.max(0.02, box.w));
  const h = Math.min(1, Math.max(0.02, box.h));
  const x = r(Math.min(1 - w, Math.max(0, box.x)));
  const y = r(Math.min(1 - h, Math.max(0, box.y)));
  return { x, y, w: r(Math.min(w, 1 - x)), h: r(Math.min(h, 1 - y)) };
}
