import { Ajv, type ErrorObject } from 'ajv';
import schema from '../layout-spec.v1.schema.json' with { type: 'json' };
import { isSettingRef, listOf, mostFields, sampleColumns, takesMany } from './helpers.ts';
import type { Channel, Issue, LayoutSpec, Region } from './types.ts';

const check = new Ajv({ allErrors: true, discriminator: true, strict: false }).compile(schema);

/** Gates 1 to 4 of the build: schema, bindings, layout, settings. Later gates only run on a schema-valid spec. */
export function validateSpec(value: unknown): Issue[] {
  if (!check(value)) return schemaIssues(check.errors ?? []);
  const spec = value as unknown as LayoutSpec;
  return [...bindings(spec), ...layout(spec), ...settings(spec)];
}

function schemaIssues(errors: ErrorObject[]): Issue[] {
  const seen = new Set<string>();
  const issues: Issue[] = [];
  for (const e of errors) {
    if (['oneOf', 'anyOf'].includes(e.keyword) && errors.length > 1) continue;
    const p = e.params as Record<string, unknown>;
    let message = e.message ?? 'is not valid';
    if (e.keyword === 'additionalProperties') message = `has an unknown property "${p.additionalProperty}"`;
    if (e.keyword === 'enum') message = `must be one of: ${(p.allowedValues as unknown[]).join(', ')}`;
    if (e.keyword === 'const') message = `must be ${JSON.stringify(p.allowedValue)}`;
    const path = e.instancePath || '/';
    if (seen.has(path + message)) continue;
    seen.add(path + message);
    issues.push({ gate: 'schema', path, message });
  }
  return issues.length ? issues : [{ gate: 'schema', path: '/', message: 'is not a valid layout spec' }];
}

const fieldTokens = (text: string) => [...text.matchAll(/\{\{field:([^}]*)\}\}/g)].map(m => m[1]!.trim());
const settingTokens = (text: string) => [...text.matchAll(/\{\{setting:([^}]*)\}\}/g)].map(m => m[1]!.trim());

/** Every field id a region reads, with the path it was found at. */
export function fieldUses(region: Region, path = ''): { field: string; path: string }[] {
  const uses: { field: string; path: string }[] = [];
  if (region.type === 'kpi') {
    uses.push({ field: region.value.field, path: `${path}/value` });
    for (const field of fieldTokens(region.label ?? '')) uses.push({ field, path: `${path}/label` });
  }
  if (region.type === 'text') for (const field of fieldTokens(region.text)) uses.push({ field, path: `${path}/text` });
  if (region.type === 'custom') for (const field of region.fields ?? []) uses.push({ field, path: `${path}/fields` });
  if (region.type === 'chart' && region.chart) {
    for (const [name, ch] of Object.entries(region.chart.encoding)) {
      for (const c of listOf(ch as Channel | Channel[])) uses.push({ field: c.field, path: `${path}/chart/encoding/${name}` });
    }
  }
  if (region.type === 'chart' && region.vegaLite) {
    const derived = new Set<string>();
    const found = new Set<string>();
    // A sum often keeps the name of the field it sums. That field is still read.
    const summed = new Set<string>();
    walk(region.vegaLite, (key, v) => {
      if (key === 'as') for (const a of listOf(v as string | string[])) derived.add(String(a));
      if (key === 'fold') { derived.add('key').add('value'); for (const f of listOf(v as string[])) found.add(String(f)); }
      if (key === 'field' && typeof v === 'string') found.add(v);
      if (['aggregate', 'joinaggregate', 'window'].includes(key) && Array.isArray(v)) for (const step of v as { field?: string }[]) if (step?.field) summed.add(step.field);
    });
    for (const field of found) if ((!derived.has(field) || summed.has(field)) && !field.startsWith('__')) uses.push({ field, path: `${path}/vegaLite` });
  }
  return uses;
}

function walk(value: unknown, visit: (key: string, value: unknown) => void): void {
  if (Array.isArray(value)) for (const v of value) walk(v, visit);
  else if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) { visit(k, v); walk(v, visit); }
  }
}

function duplicates(ids: string[]): string[] {
  return [...new Set(ids.filter((id, i) => ids.indexOf(id) !== i))];
}

function bindings(spec: LayoutSpec): Issue[] {
  const issues: Issue[] = [];
  const add = (path: string, message: string) => issues.push({ gate: 'bindings', path, message });
  const fields = new Map(spec.fields.map(f => [f.id, f]));
  for (const id of duplicates(spec.fields.map(f => f.id))) add('/fields', `field id "${id}" is used twice`);
  const categories = spec.fields.filter(f => f.kind === 'category').length;
  const measures = spec.fields.length - categories;
  if (categories < 1 || categories > 3) add('/fields', `needs one to three category fields, has ${categories}`);
  if (measures < 1 || measures > 8) add('/fields', `needs one to eight measures, has ${measures}`);
  spec.fields.forEach((f, i) => {
    const at = `/fields/${i}`;
    if (f.kind === 'measure' && f.type !== 'number') add(at, `measure "${f.id}" must have type number`);
    if (f.accepts === 'hierarchy' && f.kind !== 'category') add(at, `"${f.id}" is a measure, and only a category well can be a hierarchy`);
    const samples = f.sample ?? [];
    if (takesMany(f) && samples.length < 2) add(`${at}/sample`, `"${f.id}" takes several fields, so it needs at least two sample fields to show`);
    if (samples.length > mostFields(f)) add(`${at}/sample`, `"${f.id}" takes at most ${mostFields(f)} field${mostFields(f) === 1 ? '' : 's'}, and has ${samples.length} sample fields`);
    if (f.kind === 'measure' && samples.some(s => s.type && s.type !== 'number')) add(`${at}/sample`, `the sample fields of measure "${f.id}" must be numbers`);
    const clash = spec.fields.find(o => o !== f && takesMany(o) && f.id.startsWith(`${o.id}_`) && /^\d+$/.test(f.id.slice(o.id.length + 1)));
    if (clash) add(at, `field id "${f.id}" is taken by the fields in "${clash.id}". Use another id`);
  });
  if (spec.fields.filter(f => f.accepts === 'hierarchy').length > 1) add('/fields', 'only one well can be a hierarchy');
  if (spec.dataMapping === 'table' && spec.fields.some(f => f.accepts === 'hierarchy')) add('/dataMapping', 'a hierarchy well needs the categorical mapping. Leave dataMapping out');
  const names = sampleColumns(spec.fields).map(c => c.displayName.trim().toLowerCase());
  for (const name of duplicates(names)) add('/fields', `two sample fields are called "${name}". The test report needs a different name for each`);

  const used = new Set<string>();
  spec.regions.forEach((region, i) => {
    const path = `/regions/${i}`;
    for (const use of fieldUses(region, path)) {
      used.add(use.field);
      if (!fields.has(use.field)) add(use.path, `uses field "${use.field}", which is not declared (have: ${[...fields.keys()].join(', ')})`);
    }
    // A Vega-Lite spec can also read a field in an expression, such as "datum.actual - datum.plan".
    if (region.type === 'chart' && region.vegaLite) {
      const text = JSON.stringify(region.vegaLite);
      for (const id of fields.keys()) if (new RegExp(`datum(\\.${id}\\b|\\[(\\\\"|')${id}(\\\\"|')\\])`).test(text)) used.add(id);
    }
    if (region.type !== 'chart' || !region.chart) return;
    const { mark, encoding, interactions } = region.chart;
    if (mark === 'arc') {
      if (!encoding.size && !encoding.y) add(`${path}/chart/encoding`, 'an arc chart needs a size (or y) measure');
      if (!encoding.color) add(`${path}/chart/encoding`, 'an arc chart needs a color category');
    } else if (!encoding.x || !encoding.y) add(`${path}/chart/encoding`, `a ${mark} chart needs both x and y`);
    if (mark === 'lollipop' && encoding.x && encoding.y) {
      const measures = [encoding.x, encoding.y].filter(c => fields.get(c.field)?.kind === 'measure').length;
      if (measures !== 1) add(`${path}/chart/encoding`, 'a lollipop chart needs a category on one axis and a measure on the other');
    }
    const several = [encoding.x, encoding.y, encoding.size].filter(c => { const f = fields.get(c?.field ?? ''); return f?.kind === 'measure' && takesMany(f); });
    if (new Set(several.map(c => c!.field)).size > 1) add(`${path}/chart/encoding`, 'a chart can draw one well of several measures, as one series each. Give the other axis a well that takes one field');
    const brush = interactions?.brush;
    if (brush) {
      const at = `${path}/chart/interactions/brush`;
      const field = fields.get(encoding[brush.axis]?.field ?? '');
      if (mark === 'arc') add(at, 'an arc chart cannot be brushed');
      else if (brush.asFilter !== false && field && (field.kind !== 'category' || field.type === 'text')) {
        add(at, `a brush can only filter by a date or number category, and "${field.id}" is a ${field.type} ${field.kind}`);
      } else if (brush.asFilter !== false && field && takesMany(field)) {
        add(at, `a brush can only filter by a well that takes one field, and "${field.id}" takes several`);
      }
    }
  });
  for (const f of spec.fields) if (!f.optional && !used.has(f.id)) add('/fields', `field "${f.id}" is required but no region uses it`);
  return issues;
}

function layout(spec: LayoutSpec): Issue[] {
  const issues: Issue[] = [];
  const add = (path: string, message: string) => issues.push({ gate: 'layout', path, message });
  const eps = 1e-6;
  for (const id of duplicates(spec.regions.map(r => r.id))) add('/regions', `region id "${id}" is used twice`);
  spec.regions.forEach((r, i) => {
    const { x, y, w, h } = r.box;
    if (w <= 0 || h <= 0) add(`/regions/${i}/box`, `region "${r.id}" has zero size`);
    if (x < -eps || y < -eps || x + w > 1 + eps || y + h > 1 + eps) {
      add(`/regions/${i}/box`, `region "${r.id}" reaches outside the canvas (x+w and y+h must be at most 1)`);
    }
  });
  return issues;
}

function settings(spec: LayoutSpec): Issue[] {
  const issues: Issue[] = [];
  const add = (path: string, message: string) => issues.push({ gate: 'settings', path, message });
  const list = spec.settings ?? [];
  const all = new Map(list.map(s => [s.id, s]));
  const regionIds = new Set(spec.regions.map(r => r.id));
  for (const id of duplicates(list.map(s => s.id))) add('/settings', `setting id "${id}" is used twice`);
  list.forEach((s, i) => {
    for (const id of listOf(s.appliesTo)) if (!regionIds.has(id)) add(`/settings/${i}/appliesTo`, `names region "${id}", which does not exist`);
    if (s.type === 'choice' && !s.choices.some(c => c.value === s.default)) add(`/settings/${i}/default`, `"${s.default}" is not one of the choices`);
  });
  const refer = (id: string, path: string, types?: string[]) => {
    const s = all.get(id);
    if (!s) add(path, `refers to setting "${id}", which does not exist`);
    else if (types && !types.includes(s.type)) add(path, `needs a ${types.join(' or ')} setting, and "${id}" is a ${s.type}`);
  };
  spec.regions.forEach((r, i) => {
    const path = `/regions/${i}`;
    walk({ ...r, vegaLite: undefined, options: undefined }, (key, v) => {
      if (isSettingRef(v)) refer(v.setting, `${path}/${key}`, key === 'fontSize' ? ['fontSize', 'number'] : ['color']);
    });
    const text = r.type === 'text' ? r.text : r.type === 'kpi' ? r.label ?? '' : '';
    for (const id of settingTokens(text)) refer(id, `${path}/${r.type === 'kpi' ? 'label' : 'text'}`);
  });
  return issues;
}

export function formatIssues(issues: Issue[]): string {
  return issues.map(i => `[${i.gate}] ${i.path}: ${i.message}`).join('\n');
}
