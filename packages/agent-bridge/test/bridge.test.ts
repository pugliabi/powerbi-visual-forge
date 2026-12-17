import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { validateAll } from '@visual-forge/builder';
import { LocalFolderStore } from '@visual-forge/store';
import { checkAgent, homeSettings, loadAgent, runTask, saveSettings, toAgent, type Task } from '../src/index.ts';
import { example } from '../../../tests/examples.ts';

const agent = toAgent({ command: `"${process.execPath}" "${fileURLToPath(new URL('./fake-agent.mjs', import.meta.url))}" {prompt}` });
const spec = example('range-slicer-line');
const propose: Task = { kind: 'propose', fields: spec.fields, description: 'a line & "quotes" $(whoami)' };
let dir: string;
let store: LocalFolderStore;

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'vf-bridge-'));
  store = new LocalFolderStore(dir);
  await store.write('forge.json', '{"guid":"mine"}');
  await store.saveSpec(spec);
});
afterEach(async () => { delete process.env.FAKE_AGENT; await rm(dir, { recursive: true, force: true, maxRetries: 5 }); });

const run = (mode: string, task: Task, a = agent) => { process.env.FAKE_AGENT = mode; return runTask(store, a, task, { validate: validateAll }); };
const runs = async () => ((await store.readText('.forge/runs.log')) ?? '').trim().split('\n').length;

describe('runTask', () => {
  it('accepts valid proposals and keeps user text out of the command line', async () => {
    const r = await run('good', propose);
    expect(r).toMatchObject({ ok: true, attempts: 1, warnings: [] });
    expect(r.candidates.map(c => c.spec.name)).toEqual(['Range slicer line', 'Two']);
    expect(await store.readText('.forge/runs.log')).not.toContain('whoami');
    const task = (await store.list('.forge/tasks')).find(p => p.endsWith('description.txt'))!;
    expect(await store.readText(task)).toContain('$(whoami)');
  });
  it('retries exactly once with the errors, then succeeds', async () => {
    const r = await run('fix-on-retry', propose);
    expect(r).toMatchObject({ ok: true, attempts: 2 });
    expect(await runs()).toBe(2);
    expect(await store.readText((await store.list('.forge/tasks')).find(p => p.endsWith('errors.md'))!)).toContain('outside the canvas');
  });
  it('gives up after the second failure and shows the errors', async () => {
    const r = await run('always-bad', propose);
    expect(r.ok).toBe(false);
    expect(await runs()).toBe(2);
    expect(r.error).toContain('outside the canvas');
    expect(await store.list('candidates')).toEqual([]);
  });
  it('keeps the good proposal when another stays bad', async () => {
    const r = await run('one-bad', propose);
    expect(r.ok).toBe(true);
    expect(r.candidates).toHaveLength(1);
    expect(r.warnings[0]).toContain('dropped');
  });
  it('ignores stray files, lists them, and puts changed project files back', async () => {
    const r = await run('stray', propose);
    expect(r.ok).toBe(true);
    expect(r.warnings.join()).toMatch(/notes\.txt.*forge\.json/);
    expect(await store.readText('forge.json')).toBe('{"guid":"mine"}');
  });
  it('shows the command and its output when it fails to run', async () => {
    const r = await run('crash', propose);
    expect(r.error).toMatch(/exit code 3[\s\S]*not signed in/);
    expect(await runs()).toBe(1);
    const missing = await run('good', propose, toAgent({ command: 'no-such-agent-here {prompt}' }));
    expect(missing.ok).toBe(false);
    expect(missing.error).toContain('no-such-agent-here');
  });
  it('stops an agent that hangs', async () => {
    const r = await run('slow', propose, { ...agent, timeoutMs: 1500 });
    expect(r.error).toMatch(/did not finish/);
  });
  it('revises the spec, and restores it when the answer is bad', async () => {
    expect((await run('revise', { kind: 'revise', instruction: 'New name' })).spec!.name).toBe('New name');
    await store.saveSpec(spec);
    expect((await run('revise-bad', { kind: 'revise', instruction: 'x' })).ok).toBe(false);
    expect(await store.readSpec()).toEqual(spec);
  });
  it('lints a custom region and retries when it breaks the rules', async () => {
    const r = await run('region', { kind: 'custom-region', regionId: 'main', module: 'regions/main.ts', instruction: 'x' });
    expect(r).toMatchObject({ ok: true, attempts: 2 });
    expect(await store.readText((await store.list('.forge/tasks')).find(p => p.endsWith('errors.md'))!)).toContain('fetch');
  });
});

describe('loadAgent', () => {
  it('prefers the project file, then home, then none', async () => {
    const none = async () => undefined;
    expect(await loadAgent(none, dir)).toBeUndefined();
    await store.write('forge.config.json', '{"agent":{"preset":"codex"}}');
    expect((await loadAgent(none, dir))!.name).toBe('Codex');
    expect((await loadAgent(async () => '{"agent":{"preset":"claude-code"}}', dir))!.name).toBe('Claude Code');
    await expect(loadAgent(async () => '{"agent":{"preset":"x"}}', dir)).rejects.toThrow(/Unknown agent preset/);
    await expect(loadAgent(async () => '{"agent":{"command":"foo"}}', dir)).rejects.toThrow(/\{prompt\}/);
  });
});

describe('settings', () => {
  const none = async () => undefined;
  it('hides keys from the agent unless you choose them', () => {
    expect(toAgent({ preset: 'claude-code' }).unsetEnv).toContain('ANTHROPIC_API_KEY');
    expect(toAgent({ preset: 'claude-code', signIn: 'api-key', unsetEnv: ['X'] }).unsetEnv).toEqual(['X']);
    expect(toAgent({ preset: 'copilot' }).unsetEnv).toContain('GH_TOKEN');
  });
  it('really keeps a hidden key from the command, whatever its case', async () => {
    process.env.VF_TEST_KEY = 'secret';
    const script = join(dir, 'a.cjs');
    await store.write('a.cjs', "require('fs').writeFileSync('ready.txt', process.env.VF_TEST_KEY ? 'leaked' : 'ready')");
    const command = `"${process.execPath}" "${script}" {prompt}`;
    try {
      expect(await checkAgent(toAgent({ command, unsetEnv: [process.platform === 'win32' ? 'vf_test_key' : 'VF_TEST_KEY'] }))).toBeUndefined();
      expect(await checkAgent(toAgent({ command }))).toMatch(/did not do a small test task/);
    } finally { delete process.env.VF_TEST_KEY; }
  });
  it('puts the model in the command and refuses anything a shell could read', () => {
    expect(toAgent({ preset: 'codex', model: 'gpt-5.6-terra' }).command).toMatch(/ --model gpt-5\.6-terra$/);
    for (const model of ['a b', 'a&b', '$(x)', '"']) expect(() => toAgent({ preset: 'codex', model })).toThrow(/model name/);
  });
  it('saves a choice, keeps the rest of the file, and can go back to your own command', async () => {
    await store.write('forge.config.json', '{"other":1,"agent":{"command":"mine {prompt}","timeoutMinutes":3}}');
    await saveSettings({ preset: 'copilot', signIn: 'api-key' }, dir);
    expect(JSON.parse((await store.readText('forge.config.json'))!)).toEqual({ other: 1, agent: { command: 'mine {prompt}', timeoutMinutes: 3, preset: 'copilot', signIn: 'api-key' } });
    expect((await loadAgent(none, dir))!.name).toBe('GitHub Copilot');
    await saveSettings({ preset: 'none' }, dir);
    expect(await loadAgent(none, dir)).toBeUndefined();
    await saveSettings({ preset: undefined }, dir);
    expect((await loadAgent(none, dir))!.command).toBe('mine {prompt}');
    await expect(saveSettings({ preset: 'nope' }, dir)).rejects.toThrow(/Unknown agent preset/);
    expect((await homeSettings(dir)).preset).toBeUndefined();
  });
  it('does not overwrite a settings file it cannot read', async () => {
    await store.write('forge.config.json', '{ broken');
    await expect(saveSettings({ preset: 'codex' }, dir)).rejects.toThrow(/not valid JSON/);
    expect(await store.readText('forge.config.json')).toBe('{ broken');
  });
});
