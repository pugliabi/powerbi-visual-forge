/** Finding visuals on this computer: recent ones, and browsing folders. */
import { existsSync } from 'node:fs';
import { readdir, stat } from 'node:fs/promises';
import { homedir } from 'node:os';
import { basename, dirname, isAbsolute, join, resolve } from 'node:path';
import { forgeHome } from '@visual-forge/builder';
import { readProject, Recents } from '@visual-forge/store';

/** Where the app keeps new visuals unless told otherwise. */
export const defaultLibrary = () => join(homedir(), 'Visual Forge');
export const recents = () => new Recents(join(forgeHome(), 'recent.json'));

export interface Folder {
  path: string;
  parent?: string;
  /** The visual's name, when this folder is one. */
  visual?: string;
  folders: { name: string; path: string; visual?: string }[];
  places: { name: string; path: string }[];
}

/** Cleans up a typed or pasted path. A file inside a project means the project. */
export function toFolder(text: string): string {
  const path = text.trim().replace(/^"(.*)"$/, '$1');
  if (!isAbsolute(path)) throw new Error('Give the whole path, such as C:\\Work\\my-visual.');
  return ['forge.json', 'spec.json'].includes(basename(path).toLowerCase()) ? dirname(resolve(path)) : resolve(path);
}

export async function browse(path = homedir()): Promise<Folder> {
  const here = toFolder(path);
  if (!(await stat(here).then(s => s.isDirectory(), () => false))) throw new Error(`There is no folder ${here}.`);
  const entries = await readdir(here, { withFileTypes: true }).catch(() => { throw new Error(`${here} cannot be opened. You may not have access to it.`); });
  const folders = entries.filter(d => d.isDirectory() && !/^[.$]/.test(d.name) && d.name !== 'node_modules');
  const visual = async (p: string) => (await readProject(p))?.displayName;
  const up = dirname(here);
  const found = await Promise.all(folders.map(async d => ({ name: d.name, path: join(here, d.name), visual: await visual(join(here, d.name)) })));
  return {
    path: here,
    parent: up === here ? undefined : up,
    visual: await visual(here),
    folders: found.sort((a, b) => Number(!!b.visual) - Number(!!a.visual) || a.name.localeCompare(b.name, undefined, { numeric: true })),
    places: await places(),
  };
}

async function places(): Promise<Folder['places']> {
  const home = homedir();
  const named = ([['Visual Forge', defaultLibrary()], ['Home', home], ['Desktop', join(home, 'Desktop')], ['Documents', join(home, 'Documents')], ['OneDrive', process.env.OneDrive]] as const)
    .flatMap(([name, path]) => (path && existsSync(path) ? [{ name: name as string, path }] : []));
  if (process.platform !== 'win32') return [...named, { name: '/', path: '/' }];
  // A network drive that is gone can take long to say so.
  const there = (path: string) => Promise.race([stat(path).then(() => true, () => false), new Promise<boolean>(r => { setTimeout(r, 400, false); })]);
  const drives = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].map(l => `${l}:\\`);
  const found = await Promise.all(drives.map(there));
  return [...named, ...drives.filter((_, i) => found[i]).map(path => ({ name: path.slice(0, 2), path }))];
}
