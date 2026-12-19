import * as d3 from 'd3';
import type { RegionModule } from '@visual-forge/kernel';

/**
 * A radar (spider) chart: one spoke per name, one shape per series.
 * `options.roles` says which field is which: { axis, value, series? }. Format pane: fill, dots, rings, grid, labelSize.
 */
export const render: RegionModule['render'] = (el, region, ctx) => {
  const roles = ((region.type === 'custom' && region.options?.roles) || {}) as { axis?: string; value?: string; series?: string };
  const bound = (id?: string): id is string => !!id && ctx.fields.some(f => f.id === id);
  const { clientWidth: width, clientHeight: height } = el;
  const t = ctx.theme;
  const size = Math.max(8, Number(ctx.settings.labelSize) || 11);
  const svg = d3.select(el).append('svg').attr('width', width).attr('height', height).style('font-family', t.font).style('font-size', `${size}px`);
  const say = (text: string) => svg.append('text').attr('x', width / 2).attr('y', height / 2).attr('text-anchor', 'middle').attr('fill', t.muted).text(text);
  if (!bound(roles.axis) || !bound(roles.value)) { say('Add a category and a measure.'); return; }
  const axisId = roles.axis, valueId = roles.value, seriesId = bound(roles.series) ? roles.series : undefined;

  // One point per name and series. Rows that share both are added up.
  type Point = { axis: string; series: string; value: number; rows: number[] };
  const points = new Map<string, Point>();
  for (const row of ctx.rows) {
    const value = row[valueId];
    if (row[axisId] == null || typeof value !== 'number' || !Number.isFinite(value)) continue;
    const axis = String(row[axisId]), series = seriesId ? String(row[seriesId] ?? '') : '';
    const key = JSON.stringify([axis, series]);
    const p = points.get(key) ?? { axis, series, value: 0, rows: [] };
    p.value += value;
    p.rows.push(row.__row);
    points.set(key, p);
  }
  const all = [...points.values()];
  const axes = [...new Set(all.map(p => p.axis))];
  const seriesNames = [...new Set(all.map(p => p.series))];
  if (axes.length < 3) { say('A radar chart needs at least three names.'); return; }

  const on = (id: string, fallback: boolean) => (ctx.settings[id] === undefined ? fallback : ctx.settings[id] !== false);
  const rings = Math.min(8, Math.max(2, Math.round(Number(ctx.settings.rings) || 4)));
  const web = ctx.settings.grid !== 'circles';
  const legend = seriesNames.length > 1;
  const longest = d3.max(axes, a => a.length) ?? 0;
  const side = Math.min(longest, 14) * size * 0.56 + 10;
  const legendHeight = legend ? size * 1.9 : 0;
  // Room for a name above the first spoke and below the lowest one.
  let pad = size * 1.3 + 8;
  let radius = Math.min(width / 2 - side, (height - legendHeight - 2 * pad) / 2);
  const labels = radius >= 30;
  if (!labels) { pad = 4; radius = Math.min(width / 2, (height - legendHeight) / 2) - pad; }
  if (radius < 8) return;
  const cx = width / 2, cy = legendHeight + (height - legendHeight) / 2;

  const scale = d3.scaleLinear().domain([Math.min(0, d3.min(all, p => p.value) ?? 0), Math.max(d3.max(all, p => p.value) ?? 1, 1e-9)]).nice(rings).range([0, radius]);
  const angle = (i: number) => (2 * Math.PI * i) / axes.length;
  const at = (i: number, r: number): [number, number] => [cx + r * Math.sin(angle(i)), cy - r * Math.cos(angle(i))];
  const closed = d3.line().curve(d3.curveLinearClosed);
  const short = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
  const number = d3.format(Math.abs(scale.domain()[1]!) < 10 ? ',.2~f' : ',.0f');
  const colorOf = (name: string) => (t.highContrast ? t.foreground : t.palette[seriesNames.indexOf(name) % t.palette.length]!);
  const picked = new Set(ctx.selected ?? []);
  const lit = (rows: number[]) => !picked.size || rows.some(r => picked.has(r));

  // The web: rings, spokes and what each ring stands for.
  const grid = svg.append('g').attr('fill', 'none').attr('stroke', t.muted).attr('stroke-opacity', 0.35);
  const ticks = scale.ticks(rings).filter(v => scale(v) > 0.5);
  for (const v of ticks) {
    if (web) grid.append('path').attr('d', closed(axes.map((_a, i) => at(i, scale(v)))));
    else grid.append('circle').attr('cx', cx).attr('cy', cy).attr('r', scale(v));
  }
  axes.forEach((_a, i) => grid.append('line').attr('x1', cx).attr('y1', cy).attr('x2', at(i, radius)[0]).attr('y2', at(i, radius)[1]));
  if (labels && radius > 60) {
    svg.append('g').attr('fill', t.muted).style('font-size', `${Math.max(8, size - 2)}px`).selectAll('text').data(ticks).join('text')
      .attr('x', cx + 3).attr('y', v => cy - scale(v) - 2).text(v => d3.format('~s')(v));
  }
  if (labels) {
    svg.append('g').attr('fill', t.foreground).selectAll('text').data(axes).join('text')
      .attr('x', (_a, i) => at(i, radius + 8)[0]).attr('y', (_a, i) => at(i, radius + 8)[1])
      .attr('dy', (_a, i) => (Math.abs(Math.sin(angle(i))) < 0.2 ? (Math.cos(angle(i)) > 0 ? '-0.2em' : '0.9em') : '0.35em'))
      .attr('text-anchor', (_a, i) => (Math.abs(Math.sin(angle(i))) < 0.2 ? 'middle' : Math.sin(angle(i)) > 0 ? 'start' : 'end'))
      .text(a => short(a, 14));
  }

  // One shape per series. The dots go on top of every shape, so each one can be pointed at and clicked.
  const shapes = svg.append('g').style('pointer-events', 'none');
  const dots = svg.append('g');
  for (const name of seriesNames) {
    const own = all.filter(p => p.series === name);
    const rows = own.flatMap(p => p.rows);
    const byAxis = new Map(own.map(p => [p.axis, p]));
    const outline = axes.map((a, i) => at(i, scale(byAxis.get(a)?.value ?? scale.domain()[0]!)));
    const color = colorOf(name);
    shapes.append('path').attr('d', closed(outline)).attr('opacity', lit(rows) ? 1 : 0.25).attr('stroke', color).attr('stroke-width', 2).attr('stroke-linejoin', 'round')
      .attr('fill', on('fill', true) && !t.highContrast ? color : 'none').attr('fill-opacity', 0.14);
    dots.append('g').attr('opacity', lit(rows) ? 1 : 0.25).selectAll('circle').data(own).join('circle')
      .attr('cx', p => at(axes.indexOf(p.axis), scale(p.value))[0]).attr('cy', p => at(axes.indexOf(p.axis), scale(p.value))[1])
      .attr('r', on('dots', true) ? Math.max(2.5, Math.min(5, radius / 30)) : 7).attr('fill', color).attr('fill-opacity', on('dots', true) ? 1 : 0)
      .attr('stroke', t.background).attr('stroke-opacity', on('dots', true) ? 1 : 0).style('cursor', 'pointer')
      .on('click', (event: MouseEvent, p) => ctx.select(p.rows, event.ctrlKey || event.metaKey))
      .on('mousemove', (event: MouseEvent, p) => ctx.showTooltip(p.rows[0]!, event.clientX, event.clientY,
        [...(name ? [{ name: 'Series', value: name, color }] : []), { name: p.axis, value: number(p.value) }]))
      .on('mouseleave', () => ctx.hideTooltip());
  }

  // Names of the series along the upper edge. A click picks the whole shape.
  if (legend) {
    let x = 4;
    for (const name of seriesNames) {
      const text = short(name || '(blank)', 16);
      const w = 16 + text.length * size * 0.58 + 10;
      if (x + w > width) break;
      const rows = all.filter(p => p.series === name).flatMap(p => p.rows);
      const g = svg.append('g').attr('transform', `translate(${x},${size * 0.9})`).attr('opacity', lit(rows) ? 1 : 0.35).style('cursor', 'pointer')
        .on('click', (event: MouseEvent) => ctx.select(rows, event.ctrlKey || event.metaKey));
      g.append('circle').attr('r', 4.5).attr('cx', 5).attr('fill', colorOf(name));
      g.append('text').attr('x', 14).attr('dy', '0.35em').attr('fill', t.foreground).text(text);
      x += w;
    }
  }
};
