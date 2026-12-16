import { readFileSync } from 'node:fs';
import type { LayoutSpec } from '@visual-forge/spec';

export const EXAMPLES = ['range-slicer-line', 'kpi-sparkline', 'bar-target'] as const;
export const example = (name: (typeof EXAMPLES)[number]): LayoutSpec =>
  JSON.parse(readFileSync(new URL(`../examples/${name}.spec.json`, import.meta.url), 'utf8'));
