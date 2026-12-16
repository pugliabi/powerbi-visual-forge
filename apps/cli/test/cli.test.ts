import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, expect, it } from 'vitest';

const main = fileURLToPath(new URL('../src/main.ts', import.meta.url));
let dir: string;
beforeAll(async () => { dir = await mkdtemp(join(tmpdir(), 'vf-cli-')); });
afterAll(() => rm(dir, { recursive: true, force: true }));
// A home folder of our own, so a real forge.config.json never decides a test.
const run = (...args: string[]) => new Promise<{ code: number; out: string; err: string }>(ok =>
  execFile(process.execPath, [main, ...args], { cwd: dir, env: { ...process.env, USERPROFILE: dir, HOME: dir } }, (e, out, err) => ok({ code: e ? Number(e.code) : 0, out, err })));

it('creates, validates and reports problems as JSON', async () => {
  const made = JSON.parse((await run('new', 'My Visual', '--fields', 'Day:date,Sales:number', '--json')).out);
  expect(made.forge).toMatchObject({ name: 'my-visual', displayName: 'My Visual' });
  expect(made.forge.guid).toMatch(/^myVisual[0-9A-F]{32}$/);
  expect(JSON.parse((await run('validate', '--dir', 'my-visual', '--json')).out)).toEqual({ ok: true, issues: [] });

  const path = join(dir, 'my-visual', 'spec.json');
  const spec = JSON.parse(await readFile(path, 'utf8'));
  spec.regions[0].box.w = 4;
  await writeFile(path, JSON.stringify(spec));
  const bad = await run('validate', '--dir', 'my-visual', '--json');
  expect(bad.code).toBe(1);
  expect(JSON.parse(bad.out).issues[0]).toMatchObject({ gate: 'layout', path: '/regions/0/box' });
  const build = await run('build', '--dir', 'my-visual', '--json');
  expect(build.code).toBe(1);
  expect(JSON.parse(build.out)).toMatchObject({ ok: false, gate: 'layout' });
});
it('turns a sketch into a layout with no agent', async () => {
  await run('new', 'Sketchy', '--fields', 'Region:text,Sales:number');
  await writeFile(join(dir, 's.json'), JSON.stringify({ canvas: { width: 600, height: 400 }, shapes: [{ id: 'a', kind: 'arc', box: { x: 0, y: 0, w: 1, h: 1 } }] }));
  const r = JSON.parse((await run('propose', '--sketch', 's.json', '--dir', 'sketchy', '--json')).out);
  expect(r.spec.regions[0].chart.mark).toBe('arc');
});
it('explains mistakes', async () => {
  expect((await run('build')).err).toMatch(/not a Visual Forge project/);
  expect((await run('nope')).code).toBe(2);
  expect((await run('new', 'Bad', '--fields', 'A:money')).err).toMatch(/date, text or number/);
  expect((await run('propose', '--describe', 'x', '--dir', 'sketchy')).err).toMatch(/No agent is set up/);
});
