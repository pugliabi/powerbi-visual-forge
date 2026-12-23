import { readdirSync, readFileSync } from 'node:fs';
import type { LayoutSpec } from '@visual-forge/spec';

export const EXAMPLES = ['range-slicer-line', 'kpi-sparkline', 'bar-target', 'measures-lines', 'drill-columns'] as const;
export const example = (name: (typeof EXAMPLES)[number]): LayoutSpec =>
  JSON.parse(readFileSync(new URL(`../examples/${name}.spec.json`, import.meta.url), 'utf8'));

const charts = new URL('../skills/visual-forge/references/charts/', import.meta.url);
/** The chart guides. Each holds one complete spec, so what agents copy is what the tests draw. */
export const RECIPES = readdirSync(charts).filter(f => f.endsWith('.md')).map(f => f.slice(0, -3));
export const recipe = (name: string): LayoutSpec => JSON.parse(/```json\r?\n([\s\S]+?)```/.exec(readFileSync(new URL(`${name}.md`, charts), 'utf8'))![1]!);
