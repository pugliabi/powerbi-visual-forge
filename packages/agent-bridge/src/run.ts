import { spawn, spawnSync } from 'node:child_process';
import type { Agent } from './config.ts';

export interface RunResult { code: number | null; output: string; timedOut: boolean }

/** Our environment minus some names. Windows does not mind their case. */
export function envWithout(names: string[]): NodeJS.ProcessEnv {
  const hidden = new Set(names.map(n => n.toUpperCase()));
  return Object.fromEntries(Object.entries(process.env).filter(([name]) => !hidden.has(name.toUpperCase())));
}

/** Runs the agent's command line in the project folder. `prompt` must be one line of plain words and paths. */
export function runAgent({ command, timeoutMs, unsetEnv }: Agent, prompt: string, cwd: string, log: (line: string) => void): Promise<RunResult> {
  if (!/^[\w ./:,-]+$/.test(prompt)) throw new Error('The agent prompt may only hold plain words and paths.');
  const env = envWithout(unsetEnv);
  return new Promise(resolve => {
    // Agent tools are .cmd files on Windows, so this goes through the shell. The command is the user's own setting.
    const child = spawn(command.replaceAll('{prompt}', `"${prompt}"`), { cwd, env, shell: true, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    let output = '';
    let timedOut = false;
    const take = (chunk: Buffer) => {
      const text = chunk.toString();
      output = (output + text).slice(-20_000);
      for (const line of text.split(/\r?\n/)) if (line.trim()) log(line.trimEnd());
    };
    child.stdout.on('data', take);
    child.stderr.on('data', take);
    const timer = setTimeout(() => {
      timedOut = true;
      if (process.platform === 'win32' && child.pid) spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], { windowsHide: true });
      else child.kill('SIGKILL');
    }, timeoutMs);
    const done = (code: number | null) => { clearTimeout(timer); resolve({ code, output, timedOut }); };
    child.on('error', e => { output += e.message; done(-1); });
    child.on('close', done);
  });
}
