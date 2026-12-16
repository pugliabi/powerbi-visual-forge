import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { BuildError, type FileMap, type Log, type Packager } from './types.ts';

export const forgeHome = () => process.env.VISUAL_FORGE_HOME ?? join(homedir(), '.visual-forge');

/** Runs Microsoft's pbiviz tool in a workspace that keeps its dependencies between builds. */
export class PbivizCliPackager implements Packager {
  readonly dir: string;
  constructor(dir = join(forgeHome(), 'build-workspace')) { this.dir = dir; }

  async package(files: FileMap, log: Log): Promise<Uint8Array> {
    await mkdir(this.dir, { recursive: true });
    const unlock = await this.lock(log);
    try {
      await this.install(String(text(files['package.json'])), log);
      for (const name of await readdir(this.dir)) {
        if (!['node_modules', 'package.json', 'package-lock.json', '.lock', '.installed'].includes(name)) await rm(join(this.dir, name), { recursive: true, force: true });
      }
      for (const [path, content] of Object.entries(files)) {
        if (path === 'package.json') continue;
        await mkdir(dirname(join(this.dir, path)), { recursive: true });
        await writeFile(join(this.dir, path), content);
      }
      log('Packaging with pbiviz');
      const tool = join(this.dir, 'node_modules', 'powerbi-visuals-tools', 'bin', 'pbiviz.js');
      const { code, output } = await run(process.execPath, [tool, 'package', '--skip-api', '--no-stats'], this.dir, log);
      const built = await readdir(join(this.dir, 'dist')).catch(() => [] as string[]);
      const file = built.find(f => f.endsWith('.pbiviz'));
      if (code !== 0 || !file) {
        const at = /\b((?:src|vendor|style)[\\/][\w.-]+|capabilities\.json|pbiviz\.json)\b/.exec(output)?.[1];
        throw new BuildError('package', `pbiviz package failed${at ? `. It points at ${at}` : ''}.`, output);
      }
      return new Uint8Array(await readFile(join(this.dir, 'dist', file)));
    } finally { await unlock(); }
  }

  private async install(manifest: string, log: Log): Promise<void> {
    const want = createHash('sha256').update(manifest).digest('hex');
    const marker = join(this.dir, '.installed');
    if ((await readFile(marker, 'utf8').catch(() => '')) === want) return;
    log('First build: installing the Power BI visual tools (about a minute, once)');
    await writeFile(join(this.dir, 'package.json'), manifest);
    // npm is a .cmd file on Windows, which needs a shell. The command is fixed text.
    const { code, output } = await run('npm install --no-audit --no-fund --loglevel=error', [], this.dir, log, true);
    if (code !== 0) throw new BuildError('package', 'Could not install the Power BI visual tools.', output);
    await writeFile(marker, want);
  }

  /** One build at a time per workspace, across processes. */
  private async lock(log: Log): Promise<() => Promise<void>> {
    const path = join(this.dir, '.lock');
    for (let told = false; ; told = true) {
      try { await mkdir(path); return () => rm(path, { recursive: true, force: true }); } catch (e) {
        if ((e as NodeJS.ErrnoException).code !== 'EEXIST' && (e as NodeJS.ErrnoException).code !== 'EPERM') throw e;
      }
      const age = Date.now() - ((await stat(path).catch(() => undefined))?.mtimeMs ?? Date.now());
      if (age > 10 * 60_000) { await rm(path, { recursive: true, force: true }); continue; }
      if (!told) log('Waiting for another build to finish');
      await new Promise(r => setTimeout(r, 500));
    }
  }
}

const text = (v: string | Uint8Array | undefined) => (typeof v === 'string' ? v : new TextDecoder().decode(v));

function run(command: string, args: string[], cwd: string, log: Log, shell = false): Promise<{ code: number | null; output: string }> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd, shell, windowsHide: true, env: { ...process.env, NO_COLOR: '1', FORCE_COLOR: '0' } });
    let output = '';
    const take = (chunk: Buffer) => {
      const t = chunk.toString().replace(/\u001b\[[0-9;]*m/g, '');
      output += t;
      // The full output comes back with a failure. While it runs, only errors are worth reading.
      for (const line of t.split(/\r?\n/)) if (/\berror\b/i.test(line)) log(`  ${line.trim()}`);
    };
    child.stdout.on('data', take);
    child.stderr.on('data', take);
    child.on('error', reject);
    child.on('close', code => resolve({ code, output }));
  });
}
