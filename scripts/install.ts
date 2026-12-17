/**
 * Installs Visual Forge for the current Windows user: a copy of its own, the `visual-forge` command, and a Start menu app.
 * Run it again to update. `--remove` takes all three away and keeps your visuals.
 */
import { execFileSync, execSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { copyFile, cp, mkdir, open, rename, rm, writeFile } from 'node:fs/promises';
import { basename, join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const NAME = 'Visual Forge';
const repo = fileURLToPath(new URL('..', import.meta.url));
const { LOCALAPPDATA, APPDATA, SystemRoot } = process.env;
if (process.platform !== 'win32' || !LOCALAPPDATA || !APPDATA || !SystemRoot) {
  console.error('The installer is for Windows. Elsewhere, use: npm link --workspace apps/cli');
  process.exit(1);
}
const target = join(LOCALAPPDATA, 'Programs', NAME);
const old = `${target}.old`;
const shortcut = join(APPDATA, 'Microsoft', 'Windows', 'Start Menu', 'Programs', `${NAME}.lnk`);

// npm is a .cmd file, which needs a shell. The only variable part is a folder of ours, in quotes.
const npm = (args: string, cwd = repo) => execSync(`npm ${args} --no-audit --no-fund --loglevel=error`, { cwd, stdio: 'inherit' });

/** Moves the installed copy aside, unless the app is running. */
async function moveAside(): Promise<void> {
  if (!existsSync(target)) return;
  const inUse = () => { throw new Error(`${NAME} is in use. Close its window, wait ten seconds and try again.`); };
  // Windows lets you rename the folder of a running program, but not open the program itself for writing.
  const node = join(target, 'runtime', 'node.exe');
  if (existsSync(node)) await open(node, 'r+').then(f => f.close(), inUse);
  await rm(old, { recursive: true, force: true });
  await rename(target, old).catch(inUse);
}

async function install(): Promise<void> {
  console.log('Building the studio');
  if (!existsSync(join(repo, 'node_modules', 'vite'))) npm('ci');
  npm('run build:studio');

  console.log(`Installing to ${target}`);
  await moveAside();
  try {
    await copyApp();
    npm('ci --omit=dev --workspace=@visual-forge/cli', target);
    // Its own Node, so changing the Node version on this computer does not break the app.
    await mkdir(join(target, 'runtime'));
    await copyFile(process.execPath, join(target, 'runtime', 'node.exe'));
    await addCommand();
    addShortcut();
  } catch (e) {
    await rm(target, { recursive: true, force: true });
    if (existsSync(old)) await rename(old, target);
    throw e;
  }
  await rm(old, { recursive: true, force: true });
  console.log(`\nInstalled. Open "${NAME}" from the Start menu, or run: visual-forge --help`);
}

async function copyApp(): Promise<void> {
  const skip = new Set(['node_modules', 'test', 'dist']);
  for (const path of ['package.json', 'package-lock.json', 'apps/cli', 'apps/server', 'apps/studio/package.json', 'packages', 'skills', 'examples']) {
    // The server compares file times to decide whether the studio needs building, so keep them.
    await cp(join(repo, path), join(target, path), { recursive: true, preserveTimestamps: true, filter: from => !skip.has(basename(from)) });
  }
  await cp(join(repo, 'apps/studio/dist'), join(target, 'apps/studio/dist'), { recursive: true, preserveTimestamps: true });
}

/** A package with no dependencies that points at the installed copy, so npm never looks for our packages online. */
async function addCommand(): Promise<void> {
  const dir = join(target, 'command');
  await mkdir(dir);
  await writeFile(join(dir, 'package.json'), JSON.stringify({ name: 'visual-forge', version: '0.1.0', private: true, type: 'module', bin: 'visual-forge.js' }, null, 2));
  await writeFile(join(dir, 'visual-forge.js'), "#!/usr/bin/env node\nimport '../apps/cli/src/main.ts';\n");
  npm('uninstall --global @visual-forge/cli'); // what `npm link` may have left
  npm(`install --global "${dir}"`);
}

function addShortcut(): void {
  // conhost --headless runs a console program without showing a console.
  const script = `
    $s = (New-Object -ComObject WScript.Shell).CreateShortcut($env:VF_SHORTCUT)
    $s.TargetPath = "$env:SystemRoot\\System32\\conhost.exe"
    $s.Arguments = '--headless "' + $env:VF_TARGET + '\\runtime\\node.exe" "' + $env:VF_TARGET + '\\apps\\cli\\src\\main.ts" app'
    $s.WorkingDirectory = $env:USERPROFILE
    $s.IconLocation = $env:VF_TARGET + '\\apps\\studio\\dist\\icon.ico'
    $s.Description = 'Design and build Power BI custom visuals'
    $s.Save()`;
  execFileSync(join(SystemRoot!, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe'), ['-NoProfile', '-NonInteractive', '-Command', `$ErrorActionPreference = 'Stop'\n${script}`],
    { env: { ...process.env, VF_SHORTCUT: shortcut, VF_TARGET: target }, stdio: 'inherit' });
}

async function remove(): Promise<void> {
  await moveAside();
  npm('uninstall --global visual-forge');
  await rm(shortcut, { force: true });
  await rm(old, { recursive: true, force: true });
  console.log(`Removed. Your visuals are still in ${join(process.env.USERPROFILE ?? '', NAME)}${sep}`);
}

try { await (process.argv.includes('--remove') ? remove() : install()); } catch (e) {
  console.error(`\n${(e as Error).message}`);
  process.exitCode = 1;
}
