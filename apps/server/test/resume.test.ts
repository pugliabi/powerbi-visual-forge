import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { listProjects, Recents } from '@visual-forge/store';
import { Forge } from '../src/forge.ts';
import { browse, toFolder } from '../src/places.ts';
import { example } from '../../../tests/examples.ts';

let dir: string;
beforeEach(async () => { dir = await mkdtemp(join(tmpdir(), 'vf-resume-')); });
afterEach(() => rm(dir, { recursive: true, force: true, maxRetries: 5 }));
const spec = example('bar-target');

describe('Forge.resume', () => {
  it('opens a healthy project without touching it', async () => {
    const made = await Forge.create(dir, { name: 'Fine' });
    const before = await readFile(join(dir, 'spec.json'), 'utf8');
    const { forge, note } = await Forge.resume(dir);
    expect(note).toBeUndefined();
    expect(await readFile(join(dir, 'spec.json'), 'utf8')).toBe(before);
    expect((await forge.info()).guid).toBe((await made.info()).guid);
  });
  it('turns a layout on its own into a project, once', async () => {
    await writeFile(join(dir, 'spec.json'), JSON.stringify(spec));
    const { forge, note } = await Forge.resume(dir);
    expect(note).toMatch(/made into a project/);
    expect(await forge.info()).toMatchObject({ displayName: spec.name, version: '1.0.0.0' });
    expect(await forge.spec()).toEqual(spec);
    expect((await forge.store.history()).versions).toBe(1);
    const again = await Forge.resume(dir);
    expect(again.note).toBeUndefined();
    expect((await again.forge.info()).guid).toBe((await forge.info()).guid);
  });
  it.each([['broken', '{ "specVersion": 1, '], ['not a layout', '{ "specVersion": 1 }'], ['missing', undefined]])('brings back the last good layout when it is %s', async (_what, text) => {
    const made = await Forge.create(dir, { name: 'Hurt' });
    await made.save({ ...(await made.spec()), name: 'Latest' });
    if (text === undefined) await rm(join(dir, 'spec.json')); else await writeFile(join(dir, 'spec.json'), text);
    const { forge, note } = await Forge.resume(dir);
    expect(note).toMatch(/last good version is back/);
    expect((await forge.spec()).name).toBe('Latest');
    expect(await forge.store.readText('spec.broken.json')).toBe(text);
  });
  it('starts over when there is nothing to bring back, and refuses other folders', async () => {
    await Forge.create(dir, { name: 'Empty' });
    for (const p of ['spec.json', 'history', '.forge']) await rm(join(dir, p), { recursive: true });
    expect((await Forge.resume(dir)).note).toMatch(/new start/);
    await mkdir(join(dir, 'other'));
    await writeFile(join(dir, 'other', 'spec.json'), '{"openapi":"3.0"}');
    await expect(Forge.resume(join(dir, 'other'))).rejects.toThrow(/no visual in/);
  });
});

describe('moves', () => {
  const shift = async (forge: Forge, id: string, x: number) => {
    const spec = await forge.spec();
    await forge.save({ ...spec, regions: spec.regions.map(r => (r.id === id ? { ...r, box: { x, y: 0.3, w: 0.5, h: 0.5 } } : r)) });
  };
  const ids = async (forge: Forge) => { const m = await forge.moves(); return [m.moved.map(x => x.id), m.added]; };

  it('count from the proposal that was accepted, and follow undo', async () => {
    const forge = await Forge.create(dir, { name: 'M', fields: spec.fields });
    await forge.store.write('candidates/1.spec.json', JSON.stringify(spec));
    await forge.accept('candidates/1.spec.json');
    expect(await ids(forge)).toEqual([[], []]);
    await shift(forge, 'bars', 0.2);
    await shift(forge, 'bars', 0.4);
    expect((await forge.moves()).moved).toMatchObject([{ id: 'bars', what: 'the chart', from: spec.regions[1]!.box, to: { x: 0.4 } }]);
    for (let i = 0; i < 2; i++) await forge.store.undo();
    expect(await ids(forge)).toEqual([[], []]);
  });
  it('work for a visual from before they were tracked', async () => {
    const forge = await Forge.create(dir, { name: 'Old', fields: spec.fields });
    await forge.save(spec); // the old app did not note that this came from a proposal
    expect(await ids(forge)).toEqual([[], []]);
    await shift(forge, 'bars', 0.2);
    expect(await ids(forge)).toEqual([['bars'], []]);
  });
});

describe('finding visuals', () => {
  it('lists recent ones wherever they are, and skips what is gone', async () => {
    const library = join(dir, 'library');
    await Forge.create(join(library, 'inside'), { name: 'Inside' });
    for (const name of ['One', 'Two', 'Gone']) await Forge.create(join(dir, name), { name });
    const recents = new Recents(join(dir, 'home', 'recent.json'));
    expect(await recents.list(library)).toMatchObject([{ displayName: 'Inside', inLibrary: true }]);
    for (const name of ['One', 'Gone', 'Two', 'One']) { await recents.add(join(dir, name)); await new Promise(r => setTimeout(r, 5)); }
    await rm(join(dir, 'Gone'), { recursive: true });
    const names = async () => (await recents.list(library)).map(v => v.displayName);
    expect(await names()).toEqual(['One', 'Two', 'Inside']);
    await recents.add(join(library, 'inside'));
    expect(await names()).toEqual(['Inside', 'One', 'Two']);
    if (process.platform === 'win32') await recents.add(join(dir, 'ONE'));
    expect((await names()).length).toBe(3);
    await recents.remove(join(dir, 'Two'));
    expect(await names()).not.toContain('Two');
    await writeFile(recents.file, 'nonsense');
    expect(await names()).toEqual(['Inside']);
  });
  it('browses folders and puts visuals first', async () => {
    await mkdir(join(dir, 'a-folder'));
    await mkdir(join(dir, '.hidden'));
    await Forge.create(join(dir, 'z-visual'), { name: 'My visual' });
    const here = await browse(dir);
    expect(here.folders.map(f => [f.name, f.visual])).toEqual([['z-visual', 'My visual'], ['a-folder', undefined]]);
    expect(here.places.map(p => p.name)).toContain('Home');
    expect((await browse(join(dir, 'z-visual', 'forge.json'))).visual).toBe('My visual');
    expect(toFolder(`"${join(dir, 'z-visual', 'spec.json')}"`)).toBe(join(dir, 'z-visual'));
    await expect(browse(join(dir, 'nope'))).rejects.toThrow(/no folder/);
    await expect(browse('relative')).rejects.toThrow(/whole path/);
    expect((await listProjects(dir)).map(p => p.displayName)).toEqual(['My visual']);
  });
});
