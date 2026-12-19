import * as d3 from 'd3';
import type { RegionModule } from '@visual-forge/kernel';

/**
 * A network chart: every name is a dot, every row a link between two names.
 * `options.roles` says which field is which: { source, target, weight? }. Format pane: labels, direction, minLink, nodeSize, labelSize.
 */
export const render: RegionModule['render'] = (el, region, ctx) => {
  const roles = ((region.type === 'custom' && region.options?.roles) || {}) as { source?: string; target?: string; weight?: string };
  const bound = (id?: string): id is string => !!id && ctx.fields.some(f => f.id === id);
  const { clientWidth: width, clientHeight: height } = el;
  const t = ctx.theme;
  const size = Math.max(8, Number(ctx.settings.labelSize) || 11);
  const svg = d3.select(el).append('svg').attr('width', width).attr('height', height).style('font-family', t.font).style('font-size', `${size}px`);
  const say = (text: string) => svg.append('text').attr('x', width / 2).attr('y', height / 2).attr('text-anchor', 'middle').attr('fill', t.muted).text(text);
  if (!bound(roles.source) || !bound(roles.target)) { say('Add the two fields that a link runs between.'); return; }
  const sourceId = roles.source, targetId = roles.target, weightId = bound(roles.weight) ? roles.weight : undefined;

  // One link per pair of names. Rows that share a pair are added up, or counted when there is no measure.
  type Node = d3.SimulationNodeDatum & { id: string; total: number; starts: boolean; rows: number[] };
  type Link = { source: Node; target: Node; weight: number; rows: number[] };
  const nodes = new Map<string, Node>();
  const node = (id: string) => { let n = nodes.get(id); if (!n) nodes.set(id, n = { id, total: 0, starts: false, rows: [] }); return n; };
  const pairs = new Map<string, Link>();
  for (const row of ctx.rows) {
    if (row[sourceId] == null || row[targetId] == null) continue;
    const raw = weightId ? row[weightId] : 1;
    const weight = typeof raw === 'number' && Number.isFinite(raw) ? Math.abs(raw) : 0;
    if (!weight) continue;
    const from = String(row[sourceId]), to = String(row[targetId]);
    if (from === to) continue;
    const key = JSON.stringify([from, to]);
    const link = pairs.get(key) ?? { source: node(from), target: node(to), weight: 0, rows: [] };
    link.weight += weight;
    link.rows.push(row.__row);
    pairs.set(key, link);
  }
  const heaviest = d3.max(pairs.values(), l => l.weight) ?? 0;
  const least = (Math.min(100, Math.max(0, Number(ctx.settings.minLink) || 0)) / 100) * heaviest;
  const links = [...pairs.values()].filter(l => l.weight >= least);
  for (const l of links) {
    l.source.starts = true;
    for (const n of [l.source, l.target]) { n.total += l.weight; n.rows.push(...l.rows); }
  }
  const drawn = [...nodes.values()].filter(n => n.total > 0);
  if (!drawn.length) { say('No links to draw.'); return; }

  // The layout runs to its end before anything is drawn, so the picture is the same every time.
  const grow = Math.min(3, Math.max(0.3, (Number(ctx.settings.nodeSize) || 100) / 100));
  const least2 = Math.min(width, height);
  const radius = d3.scaleSqrt().domain([0, d3.max(drawn, n => n.total)!]).range([3 * grow, Math.max(5, least2 / 16) * grow]);
  const thickness = d3.scaleLinear().domain([0, heaviest]).range([0.8, Math.max(2, least2 / 60)]);
  d3.forceSimulation(drawn)
    .force('link', d3.forceLink(links).distance(l => 30 + radius(l.source.total) + radius(l.target.total)).strength(l => 0.15 + 0.6 * (l.weight / heaviest)))
    .force('charge', d3.forceManyBody().strength(-160))
    .force('collide', d3.forceCollide<Node>(n => radius(n.total) + 6))
    .force('x', d3.forceX(0).strength(0.04)).force('y', d3.forceY(0).strength(0.04 * (width / Math.max(1, height))))
    .stop().tick(300);

  const labels = ctx.settings.labels !== false && least2 > 120;
  const side = labels ? Math.min(d3.max(drawn, n => n.id.length) ?? 0, 16) * size * 0.56 + 8 : 0;
  const edge = (radius.range()[1] ?? 6) + 4;
  const x = d3.scaleLinear().domain(d3.extent(drawn, n => n.x!) as [number, number]).range([edge, Math.max(edge + 1, width - edge - side)]);
  const y = d3.scaleLinear().domain(d3.extent(drawn, n => n.y!) as [number, number]).range([edge, Math.max(edge + 1, height - edge)]);
  if (drawn.length === 1) { x.domain([-1, 1]); y.domain([-1, 1]); }
  const px = (n: Node) => x(n.x!), py = (n: Node) => y(n.y!);

  const picked = new Set(ctx.selected ?? []);
  const lit = (rows: number[]) => !picked.size || rows.some(r => picked.has(r));
  const number = d3.format(heaviest < 10 ? ',.2~f' : ',.0f');
  const short = (s: string) => (s.length > 16 ? `${s.slice(0, 15)}…` : s);
  const directed = ctx.settings.direction === true;
  const multi = (event: MouseEvent) => event.ctrlKey || event.metaKey;

  // A link with a direction is a wedge: wide where it starts, a point where it ends.
  const wedge = (l: Link) => {
    const x1 = px(l.source), y1 = py(l.source), x2 = px(l.target), y2 = py(l.target);
    const length = Math.hypot(x2 - x1, y2 - y1) || 1;
    const half = Math.max(1.5, thickness(l.weight));
    const nx = (-(y2 - y1) / length) * half, ny = ((x2 - x1) / length) * half;
    const stop = radius(l.target.total) / length;
    return `M${x1 + nx},${y1 + ny}L${x2 - (x2 - x1) * stop},${y2 - (y2 - y1) * stop}L${x1 - nx},${y1 - ny}Z`;
  };
  const lines = svg.append('g');
  const hover = (sel: d3.Selection<any, Link, any, unknown>) => sel.style('cursor', 'pointer')
    .attr('opacity', l => (lit(l.rows) ? 0.55 : 0.12))
    .on('click', (event: MouseEvent, l) => ctx.select(l.rows, multi(event)))
    .on('mousemove', (event: MouseEvent, l) => ctx.showTooltip(l.rows[0]!, event.clientX, event.clientY, [{ name: `${l.source.id} to ${l.target.id}`, value: number(l.weight) }]))
    .on('mouseleave', () => ctx.hideTooltip());
  if (directed) hover(lines.selectAll('path').data(links).join('path').attr('d', wedge).attr('fill', t.muted));
  else {
    hover(lines.selectAll('line').data(links).join('line').attr('x1', l => px(l.source)).attr('y1', l => py(l.source)).attr('x2', l => px(l.target)).attr('y2', l => py(l.target))
      .attr('stroke', t.muted).attr('stroke-width', l => thickness(l.weight)).attr('stroke-linecap', 'round'));
  }

  // Names that start a link get the first color, names that only receive one get the second.
  const fill = (n: Node) => (t.highContrast ? t.foreground : n.starts ? t.palette[0]! : t.palette[2 % t.palette.length]!);
  svg.append('g').selectAll('circle').data(drawn).join('circle')
    .attr('cx', px).attr('cy', py).attr('r', n => radius(n.total)).attr('fill', fill).attr('stroke', t.background).attr('stroke-width', 1.5)
    .attr('opacity', n => (lit(n.rows) ? 1 : 0.25)).style('cursor', 'pointer')
    .on('click', (event: MouseEvent, n) => ctx.select(n.rows, multi(event)))
    .on('mousemove', (event: MouseEvent, n) => ctx.showTooltip(n.rows[0]!, event.clientX, event.clientY, [{ name: n.id, value: number(n.total), color: fill(n) }]))
    .on('mouseleave', () => ctx.hideTooltip());

  if (labels) {
    // With many names, only the biggest are written out.
    const named = drawn.length > 40 ? [...drawn].sort((a, b) => b.total - a.total).slice(0, 25) : drawn;
    svg.append('g').attr('fill', t.foreground).style('pointer-events', 'none').selectAll('text').data(named).join('text')
      .attr('x', n => px(n) + radius(n.total) + 3).attr('y', py).attr('dy', '0.35em').attr('opacity', n => (lit(n.rows) ? 1 : 0.35))
      .attr('paint-order', 'stroke').attr('stroke', t.background).attr('stroke-width', 3).attr('stroke-linejoin', 'round').text(n => short(n.id));
  }
};
