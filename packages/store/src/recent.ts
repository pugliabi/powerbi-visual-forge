/** Which folders hold a visual, and which ones were worked on lately. */
import { mkdir, readdir, readFile, stat, writeFile } from 'node:fs/promises';
import { basename, dirname, join, resolve } from 'node:path';

export interface ProjectEntry { path: string; displayName: string; /** When the layout last changed, as an ISO date. */ changed: string }

const json = async (path: string) => JSON.parse(await readFile(path, 'utf8')) as Record<string, unknown>;

/**
 * The project in a folder, if there is one. A layout spec on its own counts, because an agent or a person may have written
 * only that. So does a project whose spec is missing or broken, because it can still be brought back.
 */
export async function readProject(path: string): Promise<ProjectEntry | undefined> {
  const named = (v: unknown) => (typeof v === 'string' && v.trim() ? v : basename(path));
  const when = async (file: string) => (await stat(join(path, file))).mtime.toISOString();
  try {
    const forge = await json(join(path, 'forge.json'));
    if (typeof forge.guid !== 'string') return undefined;
    return { path, displayName: named(forge.displayName), changed: await when('spec.json').catch(() => when('forge.json')) };
  } catch { /* no project file */ }
  try {
    const spec = await json(join(path, 'spec.json'));
    return spec.specVersion === 1 && Array.isArray(spec.regions) ? { path, displayName: named(spec.name), changed: await when('spec.json') } : undefined;
  } catch { return undefined; }
}

/** The projects directly inside a folder. */
export async function listProjects(root: string): Promise<ProjectEntry[]> {
  const folders = (await readdir(root, { withFileTypes: true }).catch(() => [])).filter(d => d.isDirectory());
  return (await Promise.all(folders.map(d => readProject(join(root, d.name))))).filter(e => e !== undefined);
}

const MAX = 50;
const samePath = (a: string, b: string) => (process.platform === 'win32' ? a.toLowerCase() === b.toLowerCase() : a === b);
interface Item { path: string; opened: string }

/** Projects worked on lately, wherever they are. One file, shared by the studio and the command line. */
export class Recents {
  readonly file: string;
  constructor(file: string) { this.file = file; }

  private async read(): Promise<Item[]> {
    try {
      const all = JSON.parse(await readFile(this.file, 'utf8')) as Item[];
      return Array.isArray(all) ? all.filter(r => typeof r?.path === 'string' && typeof r.opened === 'string') : [];
    } catch { return []; }
  }

  private async write(all: Item[]): Promise<void> {
    await mkdir(dirname(this.file), { recursive: true });
    await writeFile(this.file, JSON.stringify(all.slice(0, MAX), null, 2) + '\n');
  }

  async add(path: string): Promise<void> {
    const full = resolve(path);
    await this.write([{ path: full, opened: new Date().toISOString() }, ...(await this.read()).filter(r => !samePath(r.path, full))]);
  }

  async remove(path: string): Promise<void> { await this.write((await this.read()).filter(r => !samePath(r.path, resolve(path)))); }

  /** These and the projects in `library`, the last one touched first. Ones that were moved or deleted are left out. */
  async list(library: string): Promise<(ProjectEntry & { inLibrary: boolean })[]> {
    const [recent, inside] = [await this.read(), await listProjects(library)];
    const outside = await Promise.all(recent.filter(r => !inside.some(e => samePath(e.path, r.path))).map(r => readProject(r.path)));
    const touched = (e: ProjectEntry) => {
      const opened = recent.find(r => samePath(r.path, e.path))?.opened ?? '';
      return opened > e.changed ? opened : e.changed;
    };
    return [...inside.map(e => ({ ...e, inLibrary: true })), ...outside.filter(e => e !== undefined).map(e => ({ ...e, inLibrary: false }))]
      .sort((a, b) => touched(b).localeCompare(touched(a)));
  }
}
