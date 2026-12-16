import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { validateAll } from '@visual-forge/builder';
import { LocalFolderStore } from '@visual-forge/store';
import { loadAgent, runTask, toAgent, type Task } from '../src/index.ts';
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
