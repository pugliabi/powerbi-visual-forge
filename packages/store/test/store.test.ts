import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { starterSpec, parseFields } from '@visual-forge/spec';
import { LocalFolderStore, toJson } from '../src/index.ts';

let dir: string;
let store: LocalFolderStore;
const spec = (name: string) => starterSpec(name, parseFields('Date:date,Value:number'));
beforeEach(async () => { dir = await mkdtemp(join(tmpdir(), 'vf-store-')); store = new LocalFolderStore(dir); });
afterEach(() => rm(dir, { recursive: true, force: true }));

it('keeps every version and walks undo and redo', async () => {
  for (const n of ['a', 'b', 'b', 'c']) await store.saveSpec(spec(n));
  expect(await store.history()).toEqual({ versions: 3, canUndo: true, canRedo: false });
  expect((await store.undo())!.name).toBe('b');
  expect((await store.undo())!.name).toBe('a');
  expect(await store.undo()).toBeUndefined();
  expect((await store.redo())!.name).toBe('b');
  await store.saveSpec(spec('d'));
  expect(await store.history()).toEqual({ versions: 4, canUndo: true, canRedo: false });
  expect((await store.undo())!.name).toBe('b');
  expect((await store.readSpec())!.name).toBe('b');
});

it('refuses paths outside the project', async () => {
  await expect(store.write('../x.txt', 'x')).rejects.toThrow(/outside/);
  await expect(store.readText('C:/Windows/win.ini')).rejects.toThrow(/outside/);
  await expect(store.remove('.')).rejects.toThrow(/whole project/);
});

it('reports edits by others, not its own', async () => {
  await store.saveSpec(spec('a'));
  const seen: string[] = [];
  const stop = store.watchSpec(t => seen.push(JSON.parse(t).name));
  await new Promise(r => setTimeout(r, 300));
  await store.saveSpec(spec('b'));
  await new Promise(r => setTimeout(r, 500));
  expect(seen).toEqual([]);
  await writeFile(join(dir, 'spec.json'), toJson(spec('hand')));
  await expect.poll(() => seen, { timeout: 3000 }).toEqual(['hand']);
  stop();
});
