import { readFile, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';

/** `subscription` uses the account the agent is signed in to. `api-key` lets a key or token in the environment take over. */
export type SignIn = 'subscription' | 'api-key';

export interface AgentSettings {
  /** An id from PRESETS, or `none` to turn the AI steps off. Wins over `command`. */
  preset?: string;
  signIn?: SignIn;
  /** Passed to the preset's agent. Without it the agent uses its own default. */
  model?: string;
  /** A full command line. {prompt} is replaced with a one-line, quoted prompt. */
  command?: string;
  timeoutMinutes?: number;
  /** More environment variables the agent must not see. */
  unsetEnv?: string[];
}
export interface AgentConfig {
  agent?: AgentSettings;
  /** Shows what is being tried out. It changes the screens only, never what a layout may hold, so a visual made with it on works with it off. */
  beta?: boolean;
}
export interface Agent { name: string; command: string; timeoutMs: number; unsetEnv: string[] }

export interface Preset {
  label: string;
  program: string;
  command: string;
  /** What signing in to it gives you. */
  account: string;
  /** Opens the agent's own sign-in page. */
  login: string;
  /** Environment variables the agent prefers over its own sign-in, the usual one first. */
  keys: string[];
}

/**
 * The agents may read and write files in the project and nothing more, where their command line lets us say so.
 * The prompt never holds text a user or an image supplied. That stays in the task folder.
 */
export const PRESETS: Record<string, Preset> = {
  'claude-code': {
    label: 'Claude Code', program: 'claude', account: 'Claude subscription', login: 'claude auth login', keys: ['ANTHROPIC_API_KEY', 'ANTHROPIC_AUTH_TOKEN'],
    command: 'claude -p {prompt} --permission-mode acceptEdits --allowedTools Read,Write,Edit,Glob,Grep',
  },
  codex: {
    label: 'Codex', program: 'codex', account: 'ChatGPT account', login: 'codex login', keys: ['CODEX_API_KEY'],
    // Without the temp folders: the project is all it needs, and on Windows a project inside one of them breaks Codex's sandbox.
    command: 'codex exec --sandbox workspace-write -c sandbox_workspace_write.exclude_tmpdir_env_var=true -c sandbox_workspace_write.exclude_slash_tmp=true --skip-git-repo-check {prompt}',
  },
  copilot: {
    label: 'GitHub Copilot', program: 'copilot', account: 'GitHub account', login: 'copilot login', keys: ['COPILOT_GITHUB_TOKEN', 'GH_TOKEN', 'GITHUB_TOKEN'],
    command: 'copilot -p {prompt} --allow-tool=write --deny-tool=shell --deny-tool=url --disable-builtin-mcps --no-ask-user --no-color',
  },
};

const FILE = 'forge.config.json';

function parse(text: string | undefined): AgentConfig {
  if (!text) return {};
  try { return JSON.parse(text) as AgentConfig; } catch (e) { throw new Error(`${FILE} is not valid JSON: ${(e as Error).message}`); }
}
const readHome = async (home: string) => parse(await readFile(join(home, FILE), 'utf8').catch(() => undefined));

/** The settings in the home folder, which the Settings screen edits. */
export const homeSettings = async (home = homedir()): Promise<AgentSettings> => (await readHome(home)).agent ?? {};

/** Whether the beta features are on. Read from the home folder only, since a project can come from someone else. */
export const homeBeta = async (home = homedir()): Promise<boolean> => (await readHome(home)).beta === true;
export async function saveBeta(on: boolean, home = homedir()): Promise<void> {
  const { beta: _old, ...config } = await readHome(home);
  await writeFile(join(home, FILE), JSON.stringify(on ? { ...config, beta: true } : config, null, 2) + '\n');
}

/** Changes the settings in the home folder and leaves everything else in the file alone. `preset: undefined` goes back to `command`. */
export async function saveSettings(change: Pick<AgentSettings, 'preset' | 'signIn' | 'model'>, home = homedir()): Promise<void> {
  const config = await readHome(home);
  const agent = { ...config.agent, ...change };
  if (agent.preset !== 'none') toAgent(agent); // refuses what would not run
  await writeFile(join(home, FILE), JSON.stringify({ ...config, agent }, null, 2) + '\n');
}

/**
 * `forge.config.json` in the project wins over the one in the home folder. Undefined when no agent is set up.
 * A project can come from someone else, so it may pick a preset but not bring a command or lift what hides your keys.
 */
export async function loadAgent(readProject: (path: string) => Promise<string | undefined>, home = homedir()): Promise<Agent | undefined> {
  const own = parse(await readProject(FILE)).agent;
  const trusted = process.env.VISUAL_FORGE_TRUST_PROJECTS === '1';
  if (own && !trusted && (own.command || own.signIn === 'api-key')) {
    throw new Error(`This visual's own ${FILE} asks to ${own.command ? 'run a command' : 'use your API key'}. Visual Forge only takes that from the ${FILE} in your home folder.`);
  }
  const agent = own ?? (await homeSettings(home));
  return (agent.preset ?? agent.command) && agent.preset !== 'none' ? toAgent(agent) : undefined;
}

export function toAgent(agent: AgentSettings): Agent {
  const timeoutMs = (agent.timeoutMinutes ?? 10) * 60_000;
  const unsetEnv = agent.unsetEnv ?? [];
  if (!agent.preset && agent.command) {
    if (!agent.command.includes('{prompt}')) throw new Error(`The agent command in ${FILE} must contain {prompt}.`);
    return { name: 'Your agent', command: agent.command, timeoutMs, unsetEnv };
  }
  const preset = Object.hasOwn(PRESETS, agent.preset ?? '') ? PRESETS[agent.preset!] : undefined;
  if (!preset) throw new Error(`Unknown agent preset "${agent.preset}". Use ${Object.keys(PRESETS).join(', ')} or none, or set "command".`);
  const signIn = agent.signIn ?? 'subscription';
  if (signIn !== 'subscription' && signIn !== 'api-key') throw new Error(`Unknown sign-in "${signIn}". Use subscription or api-key.`);
  // This ends up in a shell command line.
  if (agent.model && !/^[\w.:/-]+$/.test(agent.model)) throw new Error('A model name may only hold letters, digits and . : / - _');
  return {
    name: preset.label, timeoutMs,
    command: preset.command + (agent.model ? ` --model ${agent.model}` : ''),
    unsetEnv: signIn === 'subscription' ? [...unsetEnv, ...preset.keys] : unsetEnv,
  };
}
