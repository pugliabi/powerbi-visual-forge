import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { Forge } from '@visual-forge/server';
import { verifyPackage } from '@visual-forge/builder';
import { example, EXAMPLES } from '../examples.ts';

let dir: string;
beforeAll(async () => { dir = await mkdtemp(join(tmpdir(), 'vf-build-')); });
afterAll(() => rm(dir, { recursive: true, force: true }));

it.each(EXAMPLES)('builds %s to a .pbiviz that passes the verify gate', async name => {
  const spec = example(name);
  const forge = await Forge.create(join(dir, name), { name: spec.name, fields: spec.fields });
  expect(await forge.save(spec)).toEqual([]);
  const lines: string[] = [];
  const built = await forge.build(l => lines.push(l));
  console.log(name, built, lines.filter(l => /error|warn/i.test(l)));
  await verifyPackage((await forge.store.readBytes(built.path))!, await forge.info());
});
