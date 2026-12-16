/** Opens the test project in Power BI Desktop. */
import { spawn, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

/** Path of Desktop, or 'store' when it came from the Microsoft Store, which can only be started through its file type. */
export function findDesktop(): string | undefined {
  if (process.env.PBI_DESKTOP) return existsSync(process.env.PBI_DESKTOP) ? process.env.PBI_DESKTOP : undefined;
  if (process.platform !== 'win32') return undefined;
  for (const root of [process.env.ProgramFiles, process.env['ProgramFiles(x86)']]) {
    const exe = root && join(root, 'Microsoft Power BI Desktop', 'bin', 'PBIDesktop.exe');
    if (exe && existsSync(exe)) return exe;
  }
  const store = spawnSync('powershell', ['-NoProfile', '-Command', '(Get-AppxPackage Microsoft.MicrosoftPowerBIDesktop).InstallLocation'], { encoding: 'utf8', windowsHide: true });
  return store.stdout?.trim() ? 'store' : undefined;
}

export function openInDesktop(pbip: string): void {
  const exe = findDesktop();
  if (!exe) throw new Error('Power BI Desktop was not found. It only runs on Windows. Install it, or set PBI_DESKTOP to the path of PBIDesktop.exe.');
  const child = exe === 'store'
    ? spawn('explorer.exe', [pbip], { detached: true, stdio: 'ignore' })
    : spawn(exe, [pbip], { detached: true, stdio: 'ignore' });
  child.unref();
}
