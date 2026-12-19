import * as d3 from 'd3';
import type { RegionModule } from '@visual-forge/kernel';

/**
 * A correlation plot: how strongly each pair of measures moves together across the rows, from -1 to +1.
 * It reads every measure in the region's `fields`. Format pane: numbers, half, shape, labelSize.
 */
export const render: RegionModule['render'] = (el, region, ctx) => {
  const wanted = (region.type === 'custom' && region.fields) || [];
  const measures = ctx.fields.filter(f => f.kind === 'measure' && wanted.includes(f.id));
  const { clientWidth: width, clientHeight: height } = el;
  const t = ctx.theme;
  const size = Math.max(8, Number(ctx.settings.labelSize) || 11);
  const svg = d3.select(el).append('svg').attr('width', width).attr('height', height).style('font-family', t.font).style('font-size', `${size}px`);
  const say = (text: string) => svg.append('text').attr('x', width / 2).attr('y', height / 2).attr('text-anchor', 'middle').attr('fill', t.muted).text(text);
  if (measures.length < 2) { say('Add at least two measures.'); return; }

  /** Pearson's r over the rows where both have a number. Undefined when one of them never changes. */
  const correlate = (a: string, b: string): { r?: number; n: number } => {
    const both = ctx.rows.map(row => [row[a], row[b]]).filter((p): p is [number, number] => p.every(v => typeof v === 'number' && Number.isFinite(v)));
    const n = both.length;
    if (n < 3) return { n };
    const ma = d3.mean(both, p => p[0])!, mb = d3.mean(both, p => p[1])!;
    let ab = 0, aa = 0, bb = 0;
    for (const [x, y] of both) { ab += (x - ma) * (y - mb); aa += (x - ma) ** 2; bb += (y - mb) ** 2; }
    return aa && bb ? { r: ab / Math.sqrt(aa * bb), n } : { n };
  };

  const half = ctx.settings.half !== false;
  const numbers = ctx.settings.numbers !== false;
  const square = ctx.settings.shape === 'square';
  // The lower half leaves out the first row and the last column, which would be empty.
  const down = half ? measures.slice(1) : measures;
  const across = half ? measures.slice(0, -1) : measures;
  type Cell = { row: number; column: number; a: string; b: string; r?: number; n: number };
  const cells: Cell[] = [];
  down.forEach((a, row) => across.forEach((b, column) => {
    if (half ? column > row : a === b) return;
    cells.push({ row, column, a: a.displayName, b: b.displayName, ...correlate(a.id, b.id) });
  }));

  // Names run down the left and under the columns.
  const short = (text: string, n: number) => (text.length > n ? `${text.slice(0, Math.max(1, n - 1))}…` : text);
  const wide = size * 0.56;
  const left = Math.min(d3.max(down, m => m.displayName.length) ?? 0, 16) * wide + 10;
  const below = size * 1.8;
  const cell = Math.max(4, Math.min((width - left - 4) / across.length, (height - below - 4) / down.length));
  const x0 = left + Math.max(0, (width - left - 4 - cell * across.length) / 2), y0 = Math.max(2, (height - below - cell * down.length) / 2);
  const center = (i: number) => (i + 0.5) * cell;
  const plot = svg.append('g').attr('transform', `translate(${x0},${y0})`);

  plot.append('g').attr('stroke', t.muted).attr('stroke-opacity', 0.25).attr('fill', 'none').selectAll('rect').data(cells).join('rect')
    .attr('x', c => c.column * cell).attr('y', c => c.row * cell).attr('width', cell).attr('height', cell);
  plot.append('g').attr('fill', t.foreground).attr('text-anchor', 'end').selectAll('text').data(down).join('text')
    .attr('x', -6).attr('y', (_m, i) => center(i)).attr('dy', '0.35em').text(m => short(m.displayName, 16));
  plot.append('g').attr('fill', t.foreground).attr('text-anchor', 'middle').selectAll('text').data(across).join('text')
    .attr('x', (_m, i) => center(i)).attr('y', down.length * cell + size * 1.3).text(m => short(m.displayName, Math.max(2, Math.floor(cell / wide))));

  // Bigger and stronger in color means a closer link. Below zero they move against each other.
  const color = (r: number) => (t.highContrast ? t.foreground : r < 0 ? t.bad : t.palette[0]!);
  const reach = (r: number) => Math.sqrt(Math.abs(r)) * cell * 0.44;
  // In high contrast there is one color, so a pair that moves apart is drawn hollow.
  const hollow = (r: number) => t.highContrast && r < 0;
  const showNumbers = numbers && cell >= size * 2.6;
  // In high contrast a small dot would sit right under its own number, in the same color. The number says it alone.
  const known = cells.filter((c): c is Cell & { r: number } => c.r !== undefined && !(t.highContrast && showNumbers && !hollow(c.r) && reach(c.r) <= size * 1.1));
  const marks = plot.append('g');
  const shapes = square
    ? marks.selectAll('rect').data(known).join('rect').attr('x', c => center(c.column) - reach(c.r)).attr('y', c => center(c.row) - reach(c.r)).attr('width', c => reach(c.r) * 2).attr('height', c => reach(c.r) * 2).attr('rx', 2)
    : marks.selectAll('circle').data(known).join('circle').attr('cx', c => center(c.column)).attr('cy', c => center(c.row)).attr('r', c => reach(c.r));
  shapes.attr('fill', c => (hollow(c.r) ? 'none' : color(c.r))).attr('fill-opacity', c => (t.highContrast ? 1 : 0.25 + 0.75 * Math.abs(c.r)))
    .attr('stroke', c => color(c.r)).attr('stroke-width', t.highContrast ? 2 : 0);

  const two = d3.format('.2f');
  if (showNumbers) {
    // On a big, strong shape the number is written in the background color. Anywhere else it would not show.
    const onShape = (c: Cell) => c.r !== undefined && !hollow(c.r) && reach(c.r) > size * 1.1 && (t.highContrast || Math.abs(c.r) > 0.45);
    plot.append('g').attr('text-anchor', 'middle').style('font-size', `${Math.max(8, Math.min(size, cell / 3.4))}px`).style('pointer-events', 'none')
      .selectAll('text').data(cells).join('text').attr('x', c => center(c.column)).attr('y', c => center(c.row)).attr('dy', '0.35em')
      .attr('fill', c => (onShape(c) ? t.background : t.foreground)).style('font-weight', c => (onShape(c) ? 600 : 400))
      .text(c => (c.r === undefined ? '–' : two(c.r).replace('-', '−')));
  }

  // A square stands for all the rows at once, so it tells and does not select.
  plot.append('g').attr('fill', 'transparent').selectAll('rect').data(cells).join('rect')
    .attr('x', c => c.column * cell).attr('y', c => c.row * cell).attr('width', cell).attr('height', cell)
    .on('mousemove', (event: MouseEvent, c) => ctx.showTooltip(ctx.rows[0]?.__row ?? 0, event.clientX, event.clientY, [
      { name: `${c.a} and ${c.b}`, value: c.r === undefined ? 'Not enough to tell' : two(c.r), ...(c.r === undefined ? {} : { color: color(c.r) }) },
      { name: 'Rows compared', value: String(c.n) },
    ]))
    .on('mouseleave', () => ctx.hideTooltip());
};
