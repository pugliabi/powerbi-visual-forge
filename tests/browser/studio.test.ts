import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import JSZip from 'jszip';
import type { Page } from 'playwright';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { BuildError, type Packager } from '@visual-forge/builder';
import { Forge, startServer, type StudioServer } from '@visual-forge/server';
import { closeBrowser, openPage } from './harness.ts';

// Packaging for real is the build test's job. This one only has to look like a package.
let failBuild = false;
const packager: Packager = {
  async package(files) {
    if (failBuild) throw new BuildError('package', 'no luck', 'line 7 is wrong');
    const { visual } = JSON.parse(String(files['pbiviz.json']));
    const zip = new JSZip();
    zip.file('package.json', JSON.stringify({ visual, resources: [{ file: 'resources/v.json' }] }));
    zip.file('resources/v.json', JSON.stringify({ visual, content: { js: '1' } }));
    return zip.generateAsync({ type: 'uint8array' });
  },
};
let dir: string, studio: StudioServer, page: Page, forge: Forge;
const problems: string[] = [];

beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), 'vf-studio-'));
  forge = await Forge.create(dir, { name: 'Sales', fields: 'Date:date,Value:number,Series:text?' }, packager);
  const agent = fileURLToPath(new URL('../../packages/agent-bridge/test/fake-agent.mjs', import.meta.url));
  process.env.VISUAL_FORGE_TRUST_PROJECTS = '1'; // the stand-in agent is a command in the project
  await writeFile(join(dir, 'forge.config.json'), JSON.stringify({ agent: { command: `"${process.execPath}" "${agent}" {prompt}` } }));
  studio = await startServer(forge);
  page = await openPage();
  await page.setViewportSize({ width: 1500, height: 900 });
  page.on('pageerror', e => problems.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !/status of 4\d\d/.test(m.text())) problems.push(m.text()); });
  await page.goto(studio.url);
});
afterAll(async () => { delete process.env.FAKE_AGENT; delete process.env.VISUAL_FORGE_TRUST_PROJECTS; await closeBrowser(); await studio.close(); await rm(dir, { recursive: true, force: true, maxRetries: 5 }); });

const tab = (name: string) => page.getByRole('tab', { name, exact: true }).click();
async function say(text: string) {
  await page.getByRole('textbox', { name: 'Message' }).fill(text);
  await page.getByRole('button', { name: 'Send' }).click();
}
const spec = async () => JSON.parse(await readFile(join(dir, 'spec.json'), 'utf8'));
const frame = (title: string) => page.frameLocator(`iframe[title="${title}"]`);
async function drag(from: [number, number], to: [number, number]) {
  await page.mouse.move(...from);
  await page.mouse.down();
  await page.mouse.move((from[0] + to[0]) / 2, (from[1] + to[1]) / 2, { steps: 4 });
  await page.mouse.move(...to, { steps: 4 });
  await page.mouse.up();
}

it('lets a well take several fields, with sample fields of its own', async () => {
  const takes = page.getByRole('combobox', { name: 'How many fields Value takes' });
  const samples = page.getByRole('textbox', { name: /^Sample field \d of Value$/ });
  const values = () => samples.evaluateAll(els => els.map(e => (e as HTMLInputElement).value));
  // Only a well you group by can be a hierarchy.
  await expect.poll(() => takes.locator('option').allInnerTexts()).toEqual(['One field', 'Several fields']);
  expect(await page.getByRole('combobox', { name: 'How many fields Date takes' }).locator('option').allInnerTexts()).toContain('Hierarchy to drill');
  await takes.selectOption('many');
  await expect.poll(values).toEqual(['Sales', 'Units', 'Returns']);
  await page.screenshot({ path: 'test-results/start-wells.png' });
  await samples.nth(1).fill('Sales');
  await expect.poll(() => page.getByRole('alert').allInnerTexts()).toEqual(['Two sample fields have the same name.']);
  // Back to a well of one, with no sample: the rest of this file starts from there.
  await takes.selectOption('one');
  await expect.poll(values).toEqual(['Sales']);
  await samples.first().fill('');
  await expect.poll(values).toEqual(['']);
  await expect.poll(() => page.getByRole('alert').count()).toBe(0);
});

it('sketches a layout with no AI', async () => {
  const canvas = (await page.getByRole('group', { name: 'Sketch' }).boundingBox())!;
  const at = (x: number, y: number): [number, number] => [canvas.x + canvas.width * x, canvas.y + canvas.height * y];
  await drag(at(0.02, 0.25), at(0.98, 0.95));
  await page.getByRole('button', { name: 'Title', exact: true }).click();
  await drag(at(0.02, 0.03), at(0.6, 0.2));
  await page.getByRole('textbox', { name: 'Note' }).fill('Sales this year');
  await page.getByRole('button', { name: 'Big number' }).click();
  await drag(at(0.65, 0.03), at(0.98, 0.2));
  await page.screenshot({ path: 'test-results/studio-start.png' });
  await page.getByRole('button', { name: 'Use this layout' }).click();

  await expect.poll(() => frame('Preview').locator('[data-vf-region] svg').count()).toBeGreaterThan(0);
  const s = await spec();
  expect(s.regions.map((r: any) => r.type)).toEqual(['chart', 'text', 'kpi']);
  expect(s.regions[1].text).toBe('Sales this year');
  expect(await frame('Preview').locator('body').innerText()).toContain('Sales this year');
});

it('moves, changes and undoes a region', async () => {
  const before = await spec();
  const chart = page.getByRole('button', { name: /^Line chart\. Arrow keys/ });
  await chart.click({ position: { x: 200, y: 150 } });
  await page.screenshot({ path: 'test-results/studio-refine.png' });
  await page.getByRole('combobox', { name: 'Chart', exact: true }).selectOption('bar');
  await expect.poll(async () => (await spec()).regions[0].chart.mark).toBe('bar');
  expect((await spec()).regions[0].chart.encoding.x.field).toBe('value');

  await page.getByRole('button', { name: /^Big number\. Arrow keys/ }).focus();
  await page.keyboard.press('ArrowLeft');
  await expect.poll(async () => (await spec()).regions[2].box.x).toBeCloseTo(before.regions[2].box.x - 0.01, 3);

  for (let i = 0; i < 2; i++) { await page.getByRole('button', { name: /Undo/ }).click(); await page.waitForTimeout(250); }
  expect(await spec()).toEqual(before);
  await page.getByRole('button', { name: /Redo/ }).click();
  await expect.poll(async () => (await spec()).regions[0].chart.mark).toBe('bar');
  await page.getByRole('button', { name: /Undo/ }).click();
  await expect.poll(spec).toEqual(before);
});

it('resizes with the mouse', async () => {
  await page.getByRole('button', { name: /^Line chart\. Arrow keys/ }).click({ position: { x: 200, y: 150 } });
  const handle = (await page.locator('.refine .handle.n').boundingBox())!;
  const before = (await spec()).regions[0].box;
  await drag([handle.x + 6, handle.y + 6], [handle.x + 6, handle.y + 76]);
  await expect.poll(async () => (await spec()).regions[0].box.y).toBeGreaterThan(before.y + 0.05);
  const after = (await spec()).regions[0].box;
  expect(after.y + after.h).toBeCloseTo(before.y + before.h, 2);
});

it('cross-filters in the Test view', async () => {
  await tab('Test');
  const report = frame('Pretend report');
  await expect.poll(() => report.locator('.bar').count()).toBe(48);
  await report.locator('.slicer label', { hasText: 'Beta' }).click();
  await expect.poll(() => report.locator('.mark-line path').count()).toBe(1);
  await page.screenshot({ path: 'test-results/studio-test.png' });
  await tab('Edit');
});

it('reloads when spec.json is edited by hand, and says so when the edit is broken', async () => {
  const s = await spec();
  s.regions[1].text = 'Edited by hand';
  await writeFile(join(dir, 'spec.json'), JSON.stringify(s));
  await expect.poll(() => frame('Preview').locator('body').innerText(), { timeout: 5000 }).toContain('Edited by hand');
  const { versions } = await forge.store.history();
  await writeFile(join(dir, 'spec.json'), '{ "specVersion": 1 }');
  await expect.poll(() => page.locator('.banner').innerText().catch(() => ''), { timeout: 5000 }).toContain('not valid yet');
  expect((await forge.store.history()).versions).toBe(versions);
  await writeFile(join(dir, 'spec.json'), JSON.stringify(s));
  await page.getByRole('button', { name: 'Dismiss' }).click();
});

it('asks the agent, shows proposals and accepts one', async () => {
  process.env.FAKE_AGENT = 'good';
  await tab('Start');
  await say('a line over time');
  await expect.poll(() => page.getByRole('button', { name: 'Use this one' }).count(), { timeout: 10_000 }).toBe(2);
  await expect.poll(() => frame('Preview of Two').locator('svg').count()).toBeGreaterThan(0);
  await page.screenshot({ path: 'test-results/studio-candidates.png' });
  await page.getByRole('button', { name: 'Use this one' }).nth(1).click();
  await expect.poll(async () => (await spec()).name).toBe('Two');
  expect((await spec()).rationale).toBeUndefined();

  process.env.FAKE_AGENT = 'change';
  await say('Rename it');
  await expect.poll(async () => (await spec()).name).toBe('Changed by ask');
  await page.getByText('I renamed it.').waitFor();
  await page.screenshot({ path: 'test-results/studio-ask.png' });
  await page.getByRole('button', { name: 'Undo this change' }).click();
  await expect.poll(async () => (await spec()).name).toBe('Two');
  await expect.poll(() => page.getByRole('button', { name: 'Undo this change' }).count()).toBe(0);
});

it('asks back, and an offered answer is sent as the next message', async () => {
  process.env.FAKE_AGENT = 'question';
  await say('add a brush');
  const choice = page.getByRole('button', { name: 'Yes, the page' });
  await choice.waitFor();
  process.env.FAKE_AGENT = 'answer';
  await choice.click();
  await page.getByText('You said: Yes, the page').waitFor();
  expect(await choice.count()).toBe(0);
  // It survives a reload, and goes when asked.
  await page.reload();
  await page.getByText('You said: Yes, the page').waitFor();
  await page.getByRole('button', { name: 'Go to Build and test' }).click();
  await page.getByRole('button', { name: 'Build the visual' }).waitFor();
  await page.getByRole('button', { name: 'New conversation' }).click();
  await expect.poll(() => page.locator('.turn').count()).toBe(0);
});

it('has the agent look at a picture, and offers its fixes', async () => {
  process.env.FAKE_AGENT = 'question';
  await page.getByRole('button', { name: 'Check how it looks' }).click();
  await page.getByRole('button', { name: 'Only highlight' }).waitFor();
  const pictures = (await forge.store.list('.forge/tasks')).filter(p => p.endsWith('picture.png'));
  expect((await forge.store.readBytes(pictures.at(-1)!))!.length).toBeGreaterThan(10_000);
});

it('refines from what was moved by hand', async () => {
  await tab('Refine');
  const button = page.getByRole('button', { name: /^Refine from my moves/ });
  await expect.poll(() => button.isDisabled()).toBe(true);
  const chart = (await page.getByRole('button', { name: /^Line chart\. Arrow keys/ }).boundingBox())!;
  await drag([chart.x + chart.width / 2, chart.y + chart.height / 2], [chart.x + chart.width / 2, chart.y + chart.height / 2 - 60]);
  await page.getByText('You changed one thing by hand').waitFor();
  const placed = (await spec()).regions.find((r: any) => r.type === 'chart').box;
  await page.screenshot({ path: 'test-results/studio-edit.png' });
  expect(await button.innerText()).toContain('(1)');
  // With the chat closed the buttons are under the canvas.
  await page.getByRole('button', { name: 'Ask', exact: true }).click();
  await page.locator('.refine-bar').getByRole('button', { name: 'Refine with questions' }).waitFor();
  await page.getByRole('button', { name: 'Ask', exact: true }).click();
  process.env.FAKE_AGENT = 'finish';
  await button.click();
  await page.getByText('I lined it up.').waitFor();
  expect((await spec()).regions.find((r: any) => r.type === 'chart').box).toEqual(placed);
  await expect.poll(() => button.isDisabled()).toBe(true); // moves count from here
  await page.getByRole('button', { name: 'Undo this change' }).click();
  await expect.poll(() => button.isDisabled()).toBe(false); // and come back with undo
});

it('refines with questions, one at a time', async () => {
  process.env.FAKE_AGENT = 'questions';
  await page.getByRole('button', { name: 'Refine with questions' }).click();
  const card = page.locator('.questions');
  await card.getByText('Question 1 of 3').waitFor();
  await page.screenshot({ path: 'test-results/studio-questions.png' });
  await card.getByRole('button', { name: 'The trend' }).click();
  await card.getByRole('textbox', { name: 'Another answer' }).fill('The board');
  await card.getByRole('button', { name: 'Next' }).click();
  await card.getByRole('button', { name: 'Skip' }).click();
  await card.getByText('Your answers').waitFor();
  await card.getByRole('button', { name: 'Back' }).click();
  await card.getByRole('button', { name: 'Back' }).click();
  expect(await card.getByRole('textbox', { name: 'Another answer' }).inputValue()).toBe('The board');
  await card.getByRole('button', { name: 'Next' }).click();
  await card.getByRole('button', { name: 'Skip' }).click();
  await page.screenshot({ path: 'test-results/studio-answers.png' });
  expect(await card.getByRole('button', { name: 'Refine with these answers' }).evaluate(b => { const r = b.getBoundingClientRect(), box = b.closest('.turns')!.getBoundingClientRect(); return r.bottom <= box.bottom + 1; })).toBe(true);
  process.env.FAKE_AGENT = 'answer';
  await card.getByRole('button', { name: 'Refine with these answers' }).click();
  await page.getByText('You said: Refine it with my answers:').waitFor();
  const text = await page.locator('.turn.agent').last().innerText();
  expect(text).toContain('What comes first? The trend');
  expect(text).toContain('Who reads it? The board');
  expect(text).not.toContain('colour');
  expect(await card.count()).toBe(0);
});

it('keeps the message when the agent fails, and does not offer its own help for that', async () => {
  process.env.FAKE_AGENT = 'crash';
  await say('x');
  await expect.poll(() => page.locator('.banner').innerText().catch(() => '')).toContain('not signed in');
  expect(await page.getByRole('textbox', { name: 'Message' }).inputValue()).toBe('x');
  expect(await page.getByRole('button', { name: 'Ask for help' }).count()).toBe(0);
});

it('offers help with a failed build and sends the error along', async () => {
  failBuild = true;
  await tab('Build and test');
  await page.getByRole('button', { name: 'Build the visual' }).click();
  await page.getByRole('button', { name: 'Ask for help' }).click();
  failBuild = false;
  await page.getByText('About the error:').waitFor();
  await page.screenshot({ path: 'test-results/studio-help.png' });
  process.env.FAKE_AGENT = 'answer';
  await page.getByRole('button', { name: 'Send' }).click();
  await page.getByText('You said: What went wrong').waitFor();
  const errors = (await forge.store.list('.forge/tasks')).filter(p => p.endsWith('error.txt'));
  expect(await forge.store.readText(errors.at(-1)!)).toMatch(/no luck[\s\S]*line 7 is wrong/);
});

it('builds and downloads', async () => {
  await tab('Build and test');
  await page.getByRole('button', { name: 'Build the visual' }).click();
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('link', { name: /Download/ }).or(page.getByRole('button', { name: /Download/ })).click()]);
  expect(download.suggestedFilename()).toBe('sales.pbiviz');
  await page.screenshot({ path: 'test-results/studio-build.png' });
  expect(problems).toEqual([]);
});

it('answers only its own pages', async () => {
  const get = (headers: Record<string, string>, path = 'api/project') => page.request.fetch(studio.url + path, { headers }).then(r => r.status());
  expect(await get({})).toBe(200);
  expect(await get({ origin: 'https://evil.example' })).toBe(403);
  expect(await get({ origin: 'null' })).toBe(403);
  expect(await get({ host: 'evil.example' })).toBe(403);
  expect(await get({}, '..%2f..%2fpackage.json')).toBe(404);
});
