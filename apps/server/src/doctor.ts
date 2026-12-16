import { exec } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { loadAgent, PRESETS } from '@visual-forge/agent-bridge';
import { forgeHome } from '@visual-forge/builder';
import { findDesktop } from '@visual-forge/test-publisher';

export interface Check { name: string; status: 'ok' | 'missing' | 'info'; detail: string }

const run = promisify(exec);
const works = async (command: string) => run(command, { windowsHide: true, timeout: 20_000 }).then(r => r.stdout.trim().split('\n')[0]!, () => undefined);

/** Looks at what each part of Visual Forge needs. Changes nothing. */
export async function doctor(readProject: (path: string) => Promise<string | undefined> = async () => undefined): Promise<Check[]> {
  const checks: Check[] = [];
  const add = (name: string, status: Check['status'], detail: string) => checks.push({ name, status, detail });

  const [major, minor] = process.versions.node.split('.').map(Number) as [number, number];
  const nodeOk = major > 22 || (major === 22 && minor >= 18);
  add('Node', nodeOk ? 'ok' : 'missing', nodeOk ? process.versions.node : `${process.versions.node} is too old. Install 22.18 or newer.`);

  const tools = existsSync(join(forgeHome(), 'build-workspace', 'node_modules', 'powerbi-visuals-tools'));
  add('pbiviz tools', tools ? 'ok' : 'info', tools ? 'installed' : 'The first build installs them.');

  try {
    const agent = await loadAgent(readProject);
    if (!agent) {
      const have: string[] = [];
      for (const [id, p] of Object.entries(PRESETS)) if (await works(`${p.program} --version`)) have.push(id);
      add('Agent', 'info', `None set up, so describe, upload and "ask for a change" are off. ${have.length ? `Found: ${have.join(', ')}. ` : ''}Add {"agent": {"preset": "${have[0] ?? 'claude-code'}"}} to forge.config.json in your home folder.`);
    } else {
      const program = /^"[^"]+"|^\S+/.exec(agent.command.trim())![0];
      const version = await works(`${program} --version`);
      add('Agent', version ? 'ok' : 'missing', version ? `${agent.name} (${version})` : `${agent.name} is set up, but ${program} does not run.`);
    }
  } catch (e) { add('Agent', 'missing', (e as Error).message); }

  const desktop = findDesktop();
  add('Power BI Desktop', desktop ? 'ok' : 'info', desktop ? (desktop === 'store' ? 'from the Microsoft Store' : desktop) : 'Not found. Only "test --desktop" needs it.');

  const principal = process.env.FABRIC_TENANT_ID && process.env.FABRIC_CLIENT_ID && process.env.FABRIC_CLIENT_SECRET;
  const signedIn = principal || (await works('az account show --query user.type --output tsv'));
  add('Fabric sign-in', signedIn ? 'ok' : 'info', principal ? 'service principal (publishing only)' : signedIn ? 'Azure CLI user' : 'Run "az login". Only "test --service" needs it.');

  add('Tenant setting', 'info', 'Cannot be read from here. If the service test shows a blank visual or an error, ask an admin to turn on "Allow visuals created using the Power BI SDK" under Tenant settings > Power BI visuals.');
  return checks;
}
