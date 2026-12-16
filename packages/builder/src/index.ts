/** Spec to .pbiviz, through the gates in spec section 10. */
import type { Issue, LayoutSpec } from '@visual-forge/spec';
import { formatIssues, validateSpec } from '@visual-forge/spec/validate';
import { generateProject } from './generate.ts';
import { lintRegion } from './lint.ts';
import { BuildError, type ForgeFile, type Log, type Packager } from './types.ts';
import { slotPackage, verifyPackage } from './verify.ts';

export * from './types.ts';
export { capabilities } from './capabilities.ts';
export { generateProject } from './generate.ts';
export { lintRegion } from './lint.ts';
export { bundleRegions } from './bundle.ts';
export { forgeHome, PbivizCliPackager } from './packager.ts';
export { slotPackage, verifyPackage } from './verify.ts';

/** The GUID of the test visual. It never changes, because the test report refers to it. */
export const SLOT_GUID = 'visualForgeSlot5F0E6C1B7A9D4E2C8B3A6D1F0E9C7B52';

/** Gates 1 to 5. Region sources are keyed by module path. */
export async function validateAll(spec: unknown, regions: Record<string, string>): Promise<Issue[]> {
  const issues = validateSpec(spec);
  if (issues.some(i => i.gate === 'schema')) return issues;
  for (const module of usedModules(spec as LayoutSpec)) {
    const source = regions[module];
    if (source === undefined) issues.push({ gate: 'lint', path: module, message: 'is named by a custom region but does not exist' });
    else issues.push(...await lintRegion(module, source));
  }
  return issues;
}

export const usedModules = (spec: LayoutSpec): string[] =>
  [...new Set(spec.regions.flatMap(r => (r.type === 'custom' ? [r.module] : [])))];

export interface BuildResult { pbiviz: Uint8Array; slot: Uint8Array; seconds: number }

/** Runs every gate in order and stops at the first failure. */
export async function buildVisual(spec: LayoutSpec, forge: ForgeFile, regions: Record<string, string>, packager: Packager, log: Log = () => {}): Promise<BuildResult> {
  const start = Date.now();
  log('Checking schema, bindings, layout, settings and custom code');
  const issues = await validateAll(spec, regions);
  if (issues.length) throw new BuildError(issues[0]!.gate, formatIssues(issues));
  log('Generating the visual project');
  const used = Object.fromEntries(usedModules(spec).map(m => [m, regions[m]!]));
  const files = await generateProject(spec, forge, used);
  const pbiviz = await packager.package(files, log);
  log('Verifying the package');
  await verifyPackage(pbiviz, forge);
  return { pbiviz, slot: await slotPackage(pbiviz, forge, SLOT_GUID), seconds: (Date.now() - start) / 1000 };
}
