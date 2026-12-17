/** Drag, resize, draw and nudge boxes. Shared by the sketch pad and the Refine canvas. */
import { clampBox, type Box, type SketchShape } from '@visual-forge/spec';
import { useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';

type Direction = NonNullable<SketchShape['direction']>;
export interface BoxItem { id: string; label: string; box: Box; content?: ReactNode }
interface Props {
  items: BoxItem[];
  selected?: string;
  onSelect(id: string | undefined): void;
  /** `done` is false while dragging and true when the change should be kept. */
  onChange(id: string, box: Box, done: boolean): void;
  onDelete(id: string): void;
  /** When set, dragging on the canvas draws a new box. */
  onDraw?(box: Box, direction: Direction): void;
  drawing?: boolean;
  /** Shows where every box is, not only the one under the pointer. */
  outlined?: boolean;
  label: string;
}

const HANDLES = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'] as const;
type Handle = (typeof HANDLES)[number];
interface Drag { id?: string; handle?: Handle; x: number; y: number; box: Box; moved: boolean; last?: Box }
interface Guides { x?: number; y?: number }

export function BoxLayer({ items, selected, onSelect, onChange, onDelete, onDraw, drawing, outlined, label }: Props) {
  const layer = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | undefined>(undefined);
  const [ghost, setGhost] = useState<Box>();
  const [guides, setGuides] = useState<Guides>({});

  const point = (e: PointerEvent) => {
    const r = layer.current!.getBoundingClientRect();
    return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height, px: 6 / r.width, py: 6 / r.height };
  };

  /** Pulls an edge onto a nearby edge of another box, or of the canvas. */
  const snap = (edges: number[], axis: 'x' | 'y', reach: number, self?: string) => {
    const size = axis === 'x' ? 'w' : 'h';
    const lines = [0, 0.5, 1, ...items.filter(i => i.id !== self).flatMap(i => [i.box[axis], i.box[axis] + i.box[size]])];
    let best: { shift: number; line: number } | undefined;
    for (const edge of edges) for (const line of lines) {
      const shift = line - edge;
      if (Math.abs(shift) <= reach && (!best || Math.abs(shift) < Math.abs(best.shift))) best = { shift, line };
    }
    return best;
  };

  const start = (e: PointerEvent, id?: string, handle?: Handle) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    const p = point(e);
    const item = items.find(i => i.id === id);
    const draws = drawing && onDraw;
    drag.current = { id: draws ? undefined : id, handle, x: p.x, y: p.y, box: item?.box ?? { x: p.x, y: p.y, w: 0, h: 0 }, moved: false };
    layer.current!.setPointerCapture(e.pointerId);
    if (!draws) onSelect(id);
  };

  const move = (e: PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const p = point(e);
    const dx = p.x - d.x, dy = p.y - d.y;
    if (!d.moved && Math.abs(dx) < p.px / 2 && Math.abs(dy) < p.py / 2) return;
    d.moved = true;
    if (!d.id) {
      if (drawing && onDraw) setGhost({ x: Math.min(d.x, p.x), y: Math.min(d.y, p.y), w: Math.abs(dx), h: Math.abs(dy) });
      return;
    }
    let { x, y, w, h } = d.box;
    const found: Guides = {};
    if (!d.handle) {
      x += dx; y += dy;
      const sx = snap([x, x + w / 2, x + w], 'x', p.px, d.id), sy = snap([y, y + h / 2, y + h], 'y', p.py, d.id);
      if (sx) { x += sx.shift; found.x = sx.line; }
      if (sy) { y += sy.shift; found.y = sy.line; }
    } else {
      let right = x + w, bottom = y + h;
      const pull = (v: number, axis: 'x' | 'y') => {
        const s = snap([v], axis, axis === 'x' ? p.px : p.py, d.id);
        if (s) found[axis] = s.line;
        return Math.min(1, Math.max(0, v + (s?.shift ?? 0)));
      };
      if (d.handle.includes('w')) x = Math.min(pull(x + dx, 'x'), right - 0.02);
      if (d.handle.includes('e')) right = Math.max(pull(right + dx, 'x'), x + 0.02);
      if (d.handle.includes('n')) y = Math.min(pull(y + dy, 'y'), bottom - 0.02);
      if (d.handle.includes('s')) bottom = Math.max(pull(bottom + dy, 'y'), y + 0.02);
      w = right - x; h = bottom - y;
    }
    setGuides(found);
    d.last = clampBox({ x, y, w, h });
    onChange(d.id, d.last, false);
  };

  const end = (e: PointerEvent) => {
    const d = drag.current;
    drag.current = undefined;
    setGuides({});
    setGhost(undefined);
    if (!d) return;
    if (d.id) { if (d.last) onChange(d.id, d.last, true); return; }
    if (!drawing || !onDraw) return;
    const p = point(e);
    const dx = p.x - d.x, dy = p.y - d.y;
    const r = layer.current!.getBoundingClientRect();
    // A click without a drag drops a box of a useful size.
    const box = d.moved ? { x: Math.min(d.x, p.x), y: Math.min(d.y, p.y), w: Math.abs(dx), h: Math.abs(dy) } : { x: d.x, y: d.y, w: 0.4, h: 0.3 };
    const wide = Math.abs(dx) * r.width, tall = Math.abs(dy) * r.height;
    const direction: Direction = !d.moved || wide > tall * 6 ? 'horizontal' : tall > wide * 6 ? 'vertical' : dx * dy > 0 ? 'down' : 'up';
    onDraw(clampBox(box), direction);
  };

  const keys = (e: KeyboardEvent, item: BoxItem) => {
    const step = e.ctrlKey || e.metaKey ? 0.05 : 0.01;
    const by = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
    if (by) {
      e.preventDefault();
      const b = item.box;
      onChange(item.id, clampBox(e.shiftKey ? { ...b, w: b.w + by[0]!, h: b.h + by[1]! } : { ...b, x: b.x + by[0]!, y: b.y + by[1]! }), true);
    }
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); onDelete(item.id); }
    if (e.key === 'Escape') onSelect(undefined);
  };

  const place = (b: Box) => ({ left: `${b.x * 100}%`, top: `${b.y * 100}%`, width: `${b.w * 100}%`, height: `${b.h * 100}%` });
  return (
    <div ref={layer} className={`boxes${drawing ? ' drawing' : ''}${outlined ? ' outlined' : ''}`} role="group" aria-label={label}
      onPointerDown={e => start(e)} onPointerMove={move} onPointerUp={end} onPointerCancel={() => { drag.current = undefined; setGhost(undefined); setGuides({}); }}>
      {items.map(item => (
        <div key={item.id} className={`box${item.id === selected ? ' selected' : ''}`} style={place(item.box)} tabIndex={0} role="button"
          aria-label={`${item.label}. Arrow keys move, Shift with arrow keys resizes, Delete removes.`} aria-pressed={item.id === selected}
          onPointerDown={e => start(e, item.id)} onFocus={e => { if (e.target.matches(':focus-visible')) onSelect(item.id); }} onKeyDown={e => keys(e, item)}>
          {item.content}
          <span className="box-label">{item.label}</span>
          {item.id === selected && !drawing && HANDLES.map(h => <i key={h} className={`handle ${h}`} onPointerDown={e => start(e, item.id, h)} />)}
        </div>
      ))}
      {ghost && <div className="box ghost" style={place(ghost)} />}
      {guides.x !== undefined && <div className="guide" style={{ left: `${guides.x * 100}%`, top: 0, bottom: 0, width: 1 }} />}
      {guides.y !== undefined && <div className="guide" style={{ top: `${guides.y * 100}%`, left: 0, right: 0, height: 1 }} />}
    </div>
  );
}
