import { readFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';

export interface AgentConfig {
  agent?: {
    preset?: string;
    /** A full command line. {prompt} is replaced with a one-line, quoted prompt. */
    command?: string;
    timeoutMinutes?: number;
    /** Environment variables the agent must not see, such as an API key that would override its own sign-in. */
    unsetEnv?: string[];
  };
}
export interface Agent { name: string; command: string; timeoutMs: number; unsetEnv: string[] }

/**
 * The agents may read and write files in the project and nothing more, where their command line lets us say so.
 * The prompt never holds text a user or an image supplied. That stays in the task folder.
 */
export const PRESETS: Record<string, { label: string; command: string; program: string }> = {
  'claude-code': { label: 'Claude Code', program: 'claude', command: 'claude -p {prompt} --permission-mode acceptEdits --allowedTools Read,Write,Edit,Glob,Grep' },
  codex: { label: 'Codex', program: 'codex', command: 'codex exec --sandbox workspace-write --skip-git-repo-check {prompt}' },
};

/** `forge.config.json` in the project wins over the one in the home folder. Undefined when no agent is set up. */
export async function loadAgent(readProject: (path: string) => Promise<string | undefined>, home = homedir()): Promise<Agent | undefined> {
  const texts = [await readProject('forge.config.json'), await readFile(join(home, 'forge.config.json'), 'utf8').catch(() => undefined)];
  for (const text of texts) {
    if (!text) continue;
    let config: AgentConfig;
    try { config = JSON.parse(text) as AgentConfig; } catch (e) { throw new Error(`forge.config.json is not valid JSON: ${(e as Error).message}`); }
    if (config.agent) return toAgent(config.agent);
  }
  return undefined;
}

export function toAgent(agent: NonNullable<AgentConfig['agent']>): Agent {
  const timeoutMs = (agent.timeoutMinutes ?? 10) * 60_000;
  const unsetEnv = agent.unsetEnv ?? [];
  if (agent.command) {
    if (!agent.command.includes('{prompt}')) throw new Error('The agent command in forge.config.json must contain {prompt}.');
    return { name: 'Your agent', command: agent.command, timeoutMs, unsetEnv };
  }
  const preset = PRESETS[agent.preset ?? ''];
  if (!preset) throw new Error(`Unknown agent preset "${agent.preset}". Use ${Object.keys(PRESETS).join(' or ')}, or set "command".`);
  return { name: preset.label, command: preset.command, timeoutMs, unsetEnv };
}
