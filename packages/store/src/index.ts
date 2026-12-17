/** Project storage. Nothing else reads or writes a project folder. */
import { watch } from 'node:fs';
import { mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { dirname, join, relative, resolve, sep } from 'node:path';
import type { LayoutSpec } from '@visual-forge/spec';

export interface ProjectStore {
  readText(path: string): Promise<string | undefined>;
  readBytes(path: string): Promise<Uint8Array | undefined>;
  write(path: string, content: string | Uint8Array): Promise<void>;
  remove(path: string): Promise<void>;
  /** Files under a folder, as project paths, sorted. Empty when the folder does not exist. */
  list(dir: string): Promise<string[]>;

  readSpec(): Promise<LayoutSpec | undefined>;
  /** Writes spec.json and keeps a copy in history/. Does nothing when the spec is unchanged. */
  saveSpec(spec: LayoutSpec): Promise<void>;
  undo(): Promise<LayoutSpec | undefined>;
  redo(): Promise<LayoutSpec | undefined>;
  history(): Promise<{ versions: number; canUndo: boolean; canRedo: boolean }>;
  /** Calls back when someone else changes spec.json. Returns a stop function. */
  watchSpec(onChange: (text: string) => void): () => void;

  /** Where a local command can find the project. */
  localPath(path?: string): string;
}

interface Stacks { undo: number[]; redo: number[] }

const SPEC = 'spec.json';
const STATE = '.forge/state.json';
export const toJson = (value: unknown) => JSON.stringify(value, null, 2) + '\n';
const versionPath = (n: number) => `history/${String(n).padStart(4, '0')}.spec.json`;

export class LocalFolderStore implements ProjectStore {
  readonly root: string;
  private lastWritten = '';
  private queue: Promise<unknown> = Promise.resolve();

  constructor(root: string) { this.root = resolve(root); }

  localPath(path = '.'): string {
    const full = resolve(this.root, path);
    if (full !== this.root && !full.startsWith(this.root + sep)) throw new Error(`"${path}" is outside the project.`);
    return full;
  }

  async readBytes(path: string): Promise<Uint8Array | undefined> {
    try { return new Uint8Array(await readFile(this.localPath(path))); } catch (e) {
      if (['ENOENT', 'EISDIR', 'ENOTDIR'].includes((e as NodeJS.ErrnoException).code ?? '')) return undefined;
      throw e;
    }
  }

  async readText(path: string): Promise<string | undefined> {
    const bytes = await this.readBytes(path);
    return bytes && new TextDecoder().decode(bytes);
  }

  async write(path: string, content: string | Uint8Array): Promise<void> {
    const full = this.localPath(path);
    await mkdir(dirname(full), { recursive: true });
    await writeFile(full, content);
  }

  async remove(path: string): Promise<void> {
    const full = this.localPath(path);
    if (full === this.root) throw new Error('Refusing to delete the whole project.');
    await rm(full, { recursive: true, force: true, maxRetries: 3 });
  }

  async list(dir: string): Promise<string[]> {
    const entries = await readdir(this.localPath(dir), { recursive: true, withFileTypes: true }).catch(() => []);
    return entries.filter(e => e.isFile()).map(e => relative(this.root, join(e.parentPath, e.name)).split(sep).join('/')).sort();
  }

  async readSpec(): Promise<LayoutSpec | undefined> {
    const text = await this.readText(SPEC);
    return text === undefined ? undefined : (JSON.parse(text) as LayoutSpec);
  }

  saveSpec(spec: LayoutSpec): Promise<void> {
    return this.serial(async () => {
      const text = toJson(spec);
      const stacks = await this.stacks();
      const latest = stacks.undo.at(-1);
      if (latest === undefined || (await this.readText(versionPath(latest))) !== text) {
        const n = Math.max(0, ...(await this.numbers())) + 1;
        await this.write(versionPath(n), text);
        await this.write(STATE, toJson({ undo: [...stacks.undo, n], redo: [] }));
      }
      await this.writeSpec(text);
    });
  }

  undo(): Promise<LayoutSpec | undefined> {
    return this.step(s => (s.undo.length > 1 ? { undo: s.undo.slice(0, -1), redo: [...s.redo, s.undo.at(-1)!] } : undefined));
  }

  redo(): Promise<LayoutSpec | undefined> {
    return this.step(s => (s.redo.length ? { undo: [...s.undo, s.redo.at(-1)!], redo: s.redo.slice(0, -1) } : undefined));
  }

  async history() {
    const s = await this.stacks();
    return { versions: (await this.numbers()).length, canUndo: s.undo.length > 1, canRedo: s.redo.length > 0 };
  }

  watchSpec(onChange: (text: string) => void): () => void {
    let timer: NodeJS.Timeout | undefined;
    const watcher = watch(this.root, (_event, name) => {
      if (name && name !== SPEC) return;
      clearTimeout(timer);
      // Editors save in several steps. Wait for the last one.
      timer = setTimeout(() => void this.serial(async () => {
        const text = await this.readText(SPEC);
        if (text === undefined || text === this.lastWritten) return;
        this.lastWritten = text;
        onChange(text);
      }), 150);
    });
    void this.readText(SPEC).then(t => { this.lastWritten ||= t ?? ''; });
    return () => { clearTimeout(timer); watcher.close(); };
  }

  private async step(move: (s: Stacks) => Stacks | undefined): Promise<LayoutSpec | undefined> {
    return this.serial(async () => {
      const next = move(await this.stacks());
      const text = next && (await this.readText(versionPath(next.undo.at(-1)!)));
      if (!next || text === undefined) return undefined;
      await this.write(STATE, toJson(next));
      await this.writeSpec(text);
      return JSON.parse(text) as LayoutSpec;
    });
  }

  private async writeSpec(text: string): Promise<void> {
    this.lastWritten = text;
    await this.write(SPEC, text);
  }

  private async numbers(): Promise<number[]> {
    return (await this.list('history')).flatMap(p => { const m = /\/(\d+)\.spec\.json$/.exec(p); return m ? [+m[1]!] : []; });
  }

  /** `.forge` is git-ignored, so a fresh clone rebuilds its undo list from history/. */
  private async stacks(): Promise<Stacks> {
    const text = await this.readText(STATE);
    if (text) try { return JSON.parse(text) as Stacks; } catch { /* rebuilt below */ }
    return { undo: (await this.numbers()).sort((a, b) => a - b), redo: [] };
  }

  private serial<T>(work: () => Promise<T>): Promise<T> {
    const next = this.queue.then(work, work);
    this.queue = next.catch(() => {});
    return next;
  }
}

export interface ProjectEntry { folder: string; displayName: string; /** When the layout last changed, as an ISO date. */ changed: string }

/** The projects directly inside a folder, newest first. Folders that are not projects are left out. */
export async function listProjects(root: string): Promise<ProjectEntry[]> {
  const folders = (await readdir(root, { withFileTypes: true }).catch(() => [])).filter(d => d.isDirectory());
  const entries = await Promise.all(folders.map(async ({ name: folder }) => {
    try {
      const { displayName } = JSON.parse(await readFile(join(root, folder, 'forge.json'), 'utf8')) as { displayName?: string };
      return { folder, displayName: displayName || folder, changed: (await stat(join(root, folder, SPEC))).mtime.toISOString() };
    } catch { return undefined; }
  }));
  return entries.filter(e => e !== undefined).sort((a, b) => b.changed.localeCompare(a.changed));
}
