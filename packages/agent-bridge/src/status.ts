import { exec, spawn } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { PRESETS, type Agent } from './config.ts';
import { envWithout, runAgent } from './run.ts';

export interface AgentStatus {
  id: string;
  label: string;
  /** Undefined when it is not installed. */
  version?: string;
  account: string;
  /** Whether it is signed in to that account. Undefined when the agent does not say. */
  signedIn?: boolean;
  /** The plan, when the agent says. */
  plan?: string;
  login: string;
  /** The key or token variable to use instead, and whether one is set on this computer. */
  key: string;
  keySet: boolean;
}

/** Runs a fixed command and returns all it printed, whatever its exit code. */
const ask = (command: string, unset: string[]) => new Promise<{ ok: boolean; text: string }>(resolve => {
  // exec's own timeout stops the shell and then still waits for what the shell started.
  const timer = setTimeout(() => resolve({ ok: false, text: '' }), 10_000);
  exec(command, { windowsHide: true, timeout: 10_000, env: envWithout(unset) }, (e, out, err) => { clearTimeout(timer); resolve({ ok: !e, text: `${out}${err}`.trim() }); })
    .stdin?.end();
});

/** Reads whether each agent is signed in to its own account. Never reads or returns a token or an email address. */
const account: Record<string, (unset: string[]) => Promise<{ signedIn?: boolean; plan?: string }>> = {
  async 'claude-code'(unset) {
    try {
      const s = JSON.parse((await ask('claude auth status --json', unset)).text) as { loggedIn?: boolean; subscriptionType?: string };
      return { signedIn: !!s.loggedIn, plan: s.subscriptionType };
    } catch { return {}; }
  },
  async codex(unset) {
    const { text } = await ask('codex login status', unset);
    return /logged in using chatgpt/i.test(text) ? { signedIn: true } : /not logged in|api key/i.test(text) ? { signedIn: false } : {};
  },
  async copilot() {
    // It has no status command. Its settings file lists who signed in, under a comment.
    const text = await readFile(join(process.env.COPILOT_HOME ?? join(homedir(), '.copilot'), 'config.json'), 'utf8').catch(() => undefined);
    try { return text ? { signedIn: !!(JSON.parse(text.replace(/^\s*\/\/.*$/gm, '')) as { loggedInUsers?: unknown[] }).loggedInUsers?.length } : {}; } catch { return {}; }
  },
};

export const agentStatus = (): Promise<AgentStatus[]> => Promise.all(Object.entries(PRESETS).map(async ([id, p]) => {
  const [version, signed] = await Promise.all([ask(`${p.program} --version`, []), account[id]!(p.keys)]);
  const key = p.keys.find(k => process.env[k]);
  return {
    id, label: p.label, account: p.account, login: p.login, key: key ?? p.keys[0]!, keySet: !!key,
    ...(version.ok ? { version: version.text.split('\n')[0]!.trim(), ...signed } : {}),
  };
}));

/** Has the agent write one small file, which needs a working sign-in, model and permissions. Returns what went wrong. */
export async function checkAgent(agent: Agent): Promise<string | undefined> {
  const dir = await mkdtemp(join(tmpdir(), 'visual-forge-check-'));
  try {
    const run = await runAgent({ ...agent, timeoutMs: 120_000 }, 'Write the word ready to the file ready.txt in the working directory.', dir, () => {});
    if (await readFile(join(dir, 'ready.txt'), 'utf8').then(t => /ready/i.test(t), () => false)) return undefined;
    return run.timedOut ? `${agent.name} did not answer within two minutes.` : `${agent.name} did not do a small test task.\n\n${run.output.trim().slice(-1500)}`;
  } finally { await rm(dir, { recursive: true, force: true, maxRetries: 5 }).catch(() => {}); }
}

/** Opens a terminal with the agent's own sign-in. The user finishes it there and in the browser. */
export function openSignIn(id: string): void {
  const preset = Object.hasOwn(PRESETS, id) ? PRESETS[id]! : undefined;
  if (!preset) throw new Error('That is not an agent.');
  if (process.platform !== 'win32') throw new Error(`Run this in a terminal: ${preset.login}`);
  spawn(`start "Sign in to ${preset.label}" cmd /k ${preset.login}`, { shell: true, windowsHide: true, stdio: 'ignore', cwd: homedir(), env: envWithout(preset.keys) }).unref();
}
