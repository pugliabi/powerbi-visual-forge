import type { Field, Row, Value } from '@visual-forge/spec';

export interface DummyOptions {
  seed?: number;
  /** How many dates to make. Default 48, or 24 with three category fields. */
  periods?: number;
}

/** Small seeded generator (mulberry32). Same seed, same numbers. */
export function random(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const hash = (s: string) => [...s].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), 2166136261) >>> 0;
const round = (v: number, percent?: boolean) => (percent ? Math.round(v * 1000) / 1000 : Math.round(v));

const TEXT_LISTS: [RegExp, string[]][] = [
  [/region|territory|area/i, ['North', 'South', 'East', 'West']],
  [/country|market/i, ['Canada', 'France', 'Germany', 'Japan', 'United States']],
  [/product|category|item/i, ['Bikes', 'Helmets', 'Jerseys', 'Lights', 'Locks', 'Pumps']],
  [/customer|client|account/i, ['Adventure Works', 'Contoso', 'Fabrikam', 'Litware', 'Northwind']],
  [/status|stage/i, ['New', 'Active', 'On hold', 'Closed']],
  [/channel/i, ['Online', 'Partner', 'Store']],
  [/series|segment|group|type/i, ['Alpha', 'Beta', 'Gamma']],
];

function categoryValues(field: Field, periods: number): Value[] {
  if (field.type === 'date') {
    const monthly = /month|quarter|year|period/i.test(field.displayName);
    return Array.from({ length: monthly ? Math.min(periods, 24) : periods }, (_, i) =>
      monthly ? new Date(2025, i, 1) : new Date(2026, 0, 1 + i));
  }
  if (field.type === 'number') return Array.from({ length: 10 }, (_, i) => (i + 1) * 10);
  return TEXT_LISTS.find(([re]) => re.test(field.displayName))?.[1]
    ?? ['A', 'B', 'C', 'D', 'E'].map(s => `${field.displayName} ${s}`);
}

/** Seeded, deterministic sample rows: every combination of category values, each measure a random walk. */
export function generateRows(fields: Field[], options: DummyOptions = {}): Row[] {
  const seed = options.seed ?? 7;
  const categories = fields.filter(f => f.kind === 'category');
  const measures = fields.filter(f => f.kind === 'measure');
  // Dates come last so each random walk runs along time.
  const order = [...categories].sort((a, b) => Number(a.type === 'date') - Number(b.type === 'date'));
  const periods = options.periods ?? (categories.length > 2 ? 24 : 48);
  let combos: Row[] = [{}];
  let walkLength = 1;
  for (const field of order) {
    const values = categoryValues(field, periods);
    walkLength = values.length;
    combos = combos.flatMap(row => values.map(v => ({ ...row, [field.id]: v })));
  }

  const columns = new Map<string, number[]>();
  for (const m of measures) {
    const next = random(seed + hash(m.id));
    const percent = m.format?.includes('%') || /%|rate|percent|ratio|margin/i.test(m.displayName);
    const base = columns.get(measures[0]!.id);
    if (base && /target|budget|plan|goal|forecast|prior|previous/i.test(m.displayName)) {
      columns.set(m.id, base.map(v => round(v * (0.85 + next() * 0.3), percent)));
      continue;
    }
    // A change goes both ways, so charts of gains and losses have some of each.
    if (/change|variance|delta|difference|gain|net flow/i.test(m.displayName)) {
      columns.set(m.id, combos.map(() => round(percent ? (next() - 0.4) * 0.5 : (next() - 0.4) * 500, percent)));
      continue;
    }
    let level = 0;
    const overTime = order.at(-1)?.type !== 'text';
    columns.set(m.id, combos.map((_, i) => {
      if (i % walkLength === 0 || !overTime) level = percent ? 0.2 + next() * 0.5 : 200 + next() * 600;
      level += (next() - 0.48) * (percent ? 0.06 : 90);
      level = percent ? Math.min(0.98, Math.max(0.02, level)) : Math.max(20, level);
      return round(level, percent);
    }));
  }
  const rows = combos.map((c, i) => {
    const row: Row = {};
    for (const f of fields) row[f.id] = f.kind === 'category' ? c[f.id]! : columns.get(f.id)![i]!;
    return row;
  });
  const time = categories.find(f => f.type === 'date');
  return time ? rows.sort((a, b) => Number(a[time.id]) - Number(b[time.id])) : rows;
}

/** Reads a CSV into rows. Headers match a field's display name or id, ignoring case. */
export function rowsFromCsv(text: string, fields: Field[]): Row[] {
  const [header, ...lines] = parseCsv(text.replace(/^\uFEFF/, ''));
  if (!header) throw new Error('The CSV is empty.');
  const norm = (s: string) => s.trim().toLowerCase();
  const columns = fields.map(f => ({ f, at: header.findIndex(h => norm(h) === norm(f.displayName) || norm(h) === norm(f.id)) }));
  const missing = columns.filter(c => c.at < 0 && !c.f.optional).map(c => c.f.displayName);
  if (missing.length) throw new Error(`The CSV has no column for: ${missing.join(', ')}.`);
  return lines.filter(l => l.some(c => c.trim())).map((line, n) => {
    const row: Row = {};
    for (const { f, at } of columns) if (at >= 0) row[f.id] = convert(line[at] ?? '', f, n + 2);
    return row;
  });
}

function convert(raw: string, field: Field, line: number): Value {
  const text = raw.trim();
  if (!text) return null;
  if (field.type === 'text') return text;
  if (field.type === 'number') {
    const n = Number(text.replace(/[$€£,\s]/g, '').replace(/%$/, '')) / (text.endsWith('%') ? 100 : 1);
    if (Number.isNaN(n)) throw new Error(`Line ${line}: "${text}" is not a number (${field.displayName}).`);
    return n;
  }
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  const date = iso ? new Date(+iso[1]!, +iso[2]! - 1, +iso[3]!) : new Date(text);
  if (Number.isNaN(+date)) throw new Error(`Line ${line}: "${text}" is not a date (${field.displayName}).`);
  return date;
}

export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  const endCell = () => { row.push(cell.replace(/\r$/, '')); cell = ''; };
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') endCell();
    else if (c === '\n') { endCell(); rows.push(row); row = []; }
    else cell += c;
  }
  if (cell || row.length) { endCell(); rows.push(row); }
  return rows;
}
