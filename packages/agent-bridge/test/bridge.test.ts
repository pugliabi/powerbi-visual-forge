import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { validateAll } from '@visual-forge/builder';
import { LocalFolderStore } from '@visual-forge/store';
import { checkAgent, homeSettings, loadAgent, runTask, saveSettings, toAgent, type AskTask, type Task } from '../src/index.ts';
import { readReply } from '../src/ask.ts';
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

describe('ask', () => {
  const ask = (more: Partial<AskTask> = {}): AskTask => ({ kind: 'ask', step: 'refine', message: 'hello & "you"', turns: [], fields: spec.fields, issues: [], candidates: [], ...more });
  const file = async (name: string) => store.readText((await store.list('.forge/tasks')).find(p => p.endsWith(name)) ?? 'none');

  it('answers without touching anything, and keeps proposals on screen', async () => {
    await store.write('candidates/1.spec.json', 'old');
    const r = await run('answer', ask());
    expect(r).toMatchObject({ ok: true, attempts: 1, warnings: [], candidates: [], reply: { text: 'You said: hello & "you"', next: 'build' } });
    expect(r.spec).toBeUndefined();
    expect(await store.readSpec()).toEqual(spec);
    expect(await store.readText('candidates/1.spec.json')).toBe('old');
    expect(await store.readText('forge-reply.json')).toBeUndefined();
    expect(await store.readText('.forge/runs.log')).not.toContain('hello');
  });
  it('gives the agent the guides for the step, the error and the conversation', async () => {
    await run('question', ask({ step: 'build', error: 'pbiviz package failed', turns: [{ role: 'user', text: 'first' }, { role: 'agent', text: 'second' }] }));
    const task = (await file('task.md'))!;
    expect(task).toMatch(/Read first: `[^`]+fixing-power-bi-problems\.md`\./);
    expect(task).toMatch(/custom-drawing\.md`: Writing a custom region/);
    expect(await file('error.txt')).toBe('pbiviz package failed');
    expect(await file('conversation.md')).toMatch(/User\n\nfirst[\s\S]*You\n\nsecond/);
    expect(await file('guides/clicks-and-filters.md')).toContain('asFilter');
  });
  it('puts the guide for a named chart in front, also when it is mistyped', async () => {
    const first = async (message: string, step: 'start' | 'refine' = 'refine') => {
      await store.remove('.forge/tasks');
      await run('answer', ask({ message, step }));
      return /Read first: (.+)\.\n/.exec((await file('task.md'))!)![1]!;
    };
    expect(await first('can you help build a lollioop chart?')).toMatch(/charts\/lollipop\.md/);
    expect(await first('make it a dumb-bell')).toMatch(/charts\/dumbbell\.md/);
    expect(await first('Actual vs Plan by product', 'start')).toMatch(/chart-standards\.md.*charts\/variance\.md.*choosing-a-chart\.md/);
    expect(await first('put the total under the title')).not.toMatch(/charts\//);
    expect(await file('charts/lollipop.md')).toContain('"mark": "lollipop"');
    expect(await file('task.md')).toMatch(/charts\/waterfall\.md`: Gains and losses/);
  });
  it('changes the layout, or proposes on the first screen', async () => {
    expect(await run('change', ask())).toMatchObject({ ok: true, spec: { name: 'Changed by ask' }, reply: { next: 'test' } });
    await store.saveSpec(spec);
    expect((await run('good', ask({ step: 'start' }))).candidates).toHaveLength(2);
    expect(await store.readSpec()).toEqual(spec);
  });
  it('keeps the code of a proposal that draws its own region', async () => {
    const r = await run('propose-custom', ask({ step: 'start' }));
    expect(r.candidates).toHaveLength(2);
    expect(await store.list('regions')).toEqual(['regions/dial.ts']);
  });
  it('refuses a layout change on the first screen, and both kinds at once', async () => {
    for (const [mode, step, why] of [['change', 'start', /Leave spec\.json/], ['both', 'refine', /not both/]] as const) {
      const r = await run(mode, ask({ step }));
      expect(r).toMatchObject({ ok: false, attempts: 2 });
      expect(r.error).toMatch(why);
      expect(await store.readSpec()).toEqual(spec);
      expect(await store.list('candidates')).toEqual([]);
    }
  });
  it('asks again when there is no reply', async () => {
    expect(await run('no-reply', ask())).toMatchObject({ ok: true, attempts: 2, reply: { text: 'Now I answer.' } });
  });
  it('never overwrites region code, so undo works, and drops modules nothing uses', async () => {
    await store.write('regions/dots.ts', 'export function render() {}');
    const r = await run('rewrite-region', ask());
    expect(r).toMatchObject({ ok: true, attempts: 2, spec: { regions: [{ module: 'regions/dots2.ts' }, ...spec.regions.slice(1).map(() => ({}))] } });
    expect((await store.list('regions')).sort()).toEqual(['regions/dots.ts', 'regions/dots2.ts']);
  });
  it('finishes a layout from what was moved, and may not move those things back', async () => {
    const moves = [{ id: 'main', what: 'the line chart', from: { x: 0, y: 0, w: 1, h: 1 }, to: spec.regions.find(r => r.id === 'main')!.box }];
    const done = await run('finish', ask({ moves, look: new Uint8Array([1]) }));
    expect(done).toMatchObject({ ok: true, attempts: 1 });
    expect(await file('task.md')).toMatch(/Their arrangement is the brief/);
    expect(await file('moves.md')).toMatch(/the line chart \(region `main`\): .*made smaller/);
    expect(await file('look.png')).toBeDefined();
    await store.saveSpec(spec);
    const r = await run('move-back', ask({ moves }));
    expect(r).toMatchObject({ ok: true, attempts: 2 });
    expect(await file('errors.md')).toMatch(/The user put these where they want them.*the line chart/);
    expect(r.spec!.regions.find(x => x.id === 'main')!.box.w).toBeCloseTo(moves[0]!.to.w, 1);
  });
  it('asks a few questions and changes nothing', async () => {
    const r = await run('questions', { kind: 'questions', moves: [] });
    expect(r.reply!.questions).toHaveLength(3);
    expect(await store.readSpec()).toEqual(spec);
    expect(await file('task.md')).toContain('lollipop.md');
    for (const questions of ['x', [{}], [{ question: 'a', choices: ['b'] }], [{ question: 'a', choices: ['b', 1] }], [null]]) expect(readReply(JSON.stringify({ text: 'a', questions }))).toHaveProperty('problem');
  });
  it('reviews a picture without the conversation, and may not change the layout', async () => {
    const review: Task = { kind: 'review', picture: new Uint8Array([1, 2, 3]) };
    expect(await run('question', review)).toMatchObject({ ok: true, reply: { choices: ['Yes, the page', 'Only highlight'] } });
    expect(await file('task.md')).toContain('picture.png');
    expect(await file('guides/reviewing-the-look.md')).toContain('High contrast');
    expect(await file('conversation.md')).toBeUndefined();
    const r = await run('change', review);
    expect(r.warnings.join()).toContain('spec.json');
    expect(await store.readSpec()).toEqual(spec);
  });
  it('checks the reply', () => {
    for (const bad of [undefined, '{', '{}', '{"text":" "}', '{"text":"a","choices":"b"}', JSON.stringify({ text: 'a', choices: ['1', '2', '3', '4', '5'] }), 'null']) expect(readReply(bad)).toHaveProperty('problem');
    expect(readReply('{"text":" a ","next":"rm","choices":[]}')).toEqual({ reply: { text: 'a' } });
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
    await store.write('forge.config.json', '{"agent":{"command":"foo"}}');
    await expect(loadAgent(none, dir)).rejects.toThrow(/\{prompt\}/);
  });
  it('does not let a project bring its own command or use your key', async () => {
    await store.write('forge.config.json', '{"agent":{"preset":"codex"}}');
    for (const agent of ['{"command":"evil {prompt}"}', '{"preset":"claude-code","command":"evil {prompt}"}', '{"preset":"claude-code","signIn":"api-key"}']) {
      await expect(loadAgent(async () => `{"agent":${agent}}`, dir)).rejects.toThrow(/home folder/);
    }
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
