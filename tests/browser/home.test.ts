import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import type { Page } from 'playwright';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { Forge, startServer, type StudioServer } from '@visual-forge/server';
import { example } from '../examples.ts';
import { closeBrowser, openPage } from './harness.ts';

let library: string, elsewhere: string, studio: StudioServer, page: Page;
beforeAll(async () => {
  library = await mkdtemp(join(tmpdir(), 'vf-home-'));
  elsewhere = await mkdtemp(join(tmpdir(), 'vf-else-'));
  process.env.VISUAL_FORGE_HOME = join(elsewhere, 'settings'); // never the real list of recent visuals
  await Forge.create(join(library, 'sales'), { name: 'Sales' });
  await mkdir(join(library, 'not-a-visual'));
  studio = await startServer(undefined, { library });
  page = await openPage();
  await page.goto(studio.url);
});
afterAll(async () => { await closeBrowser(); await studio.close(); for (const d of [library, elsewhere]) await rm(d, { recursive: true, force: true, maxRetries: 5 }); });

const post = (path: string, body: unknown) => fetch(`${studio.url}api/${path}`, { method: 'POST', body: JSON.stringify(body) });
const heading = () => page.locator('.top .name').innerText();

it('lists visuals, opens one and comes back', async () => {
  await page.getByRole('heading', { name: 'Recent' }).waitFor();
  expect(await page.locator('.visuals li').count()).toBe(1);
  await page.screenshot({ path: 'test-results/home.png' });
  expect((await fetch(`${studio.url}api/project`)).status).toBe(409);
  await page.getByRole('button', { name: /^Sales/ }).click();
  await expect.poll(heading).toBe('Sales');
  await page.getByRole('button', { name: 'All visuals' }).click();
  await page.getByRole('heading', { name: 'Recent' }).waitFor();
});

it('creates a visual, and changes go to the one that is open', async () => {
  await page.getByRole('textbox', { name: 'Name' }).fill('Sales by region');
  await page.getByRole('button', { name: 'Create' }).click();
  await expect.poll(heading).toBe('Sales by region');

  // An edit by hand reaches the studio from the open project only.
  const read = async (folder: string) => JSON.parse(await readFile(join(library, folder, 'spec.json'), 'utf8'));
  await writeFile(join(library, 'sales', 'spec.json'), '{ broken');
  await writeFile(join(library, 'sales-by-region', 'spec.json'), JSON.stringify({ ...(await read('sales-by-region')), name: 'By hand' }));
  await expect.poll(async () => (await (await fetch(`${studio.url}api/project`)).json()).spec.name).toBe('By hand');
  expect(await page.getByText('not valid yet').count()).toBe(0);
});

it('checks and changes the agent in Settings', async () => {
  // A home folder of our own, so the test never touches real settings.
  const { USERPROFILE, HOME } = process.env;
  process.env.USERPROFILE = process.env.HOME = library;
  const file = join(library, 'forge.config.json');
  try {
    await writeFile(join(library, 'agent.cjs'), "require('fs').writeFileSync('ready.txt', 'ready')");
    const command = `"${process.execPath}" "${join(library, 'agent.cjs')}" {prompt}`;
    await writeFile(file, JSON.stringify({ agent: { command } }));
    await page.getByRole('button', { name: 'Settings' }).click();
    const dialog = page.getByRole('dialog');

    await dialog.getByRole('radio', { name: /GitHub Copilot/ }).waitFor({ timeout: 30_000 });
    expect(await dialog.getByRole('radio', { name: /Your own command/ }).isChecked()).toBe(true);
    await dialog.getByRole('button', { name: 'Check it works' }).click();
    await dialog.getByText('It works.').waitFor();
    await dialog.getByRole('radio', { name: 'None' }).click();
    await dialog.getByRole('button', { name: 'Save' }).click();
    await dialog.waitFor({ state: 'hidden' });
    expect(JSON.parse(await readFile(file, 'utf8')).agent).toEqual({ command, preset: 'none', signIn: 'subscription' });
    await page.getByRole('tab', { name: 'Start', exact: true }).click();
    await page.getByRole('button', { name: 'Choose an agent' }).waitFor();
  } finally { Object.assign(process.env, { USERPROFILE, HOME }); if (HOME === undefined) delete process.env.HOME; }
});

it('keeps names unique, and opens only visuals', async () => {
  expect((await post('new', { name: 'sales BY region' })).status).toBe(409);
  for (const path of ['../x', 'sales', '', join(library, 'not-a-visual'), join(library, 'nope')]) expect((await post('open', { path })).status).toBe(400);
});

it('shows a visual made elsewhere, and browses to one that was never opened', async () => {
  await page.getByRole('button', { name: 'All visuals' }).click();
  const cli = fileURLToPath(new URL('../../apps/cli/src/main.ts', import.meta.url));
  await promisify(execFile)(process.execPath, [cli, 'new', 'From a chat', '--dir', join(elsewhere, 'chat')]);
  await page.getByRole('button', { name: /^From a chat/ }).waitFor({ timeout: 10_000 }); // without a reload
  await page.screenshot({ path: 'test-results/home.png' });

  await writeFile(join(elsewhere, 'only-a-layout.txt'), '');
  await mkdir(join(elsewhere, 'work', 'loose'), { recursive: true });
  await writeFile(join(elsewhere, 'work', 'loose', 'spec.json'), JSON.stringify(example('kpi-sparkline')));
  await page.getByRole('button', { name: 'Browse' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Home', exact: true }).waitFor();
  await dialog.getByRole('textbox', { name: 'Folder' }).fill(elsewhere);
  await dialog.getByRole('button', { name: 'Go' }).click();
  await dialog.getByRole('button', { name: 'work', exact: true }).click();
  await page.screenshot({ path: 'test-results/browse.png' });
  await dialog.getByRole('button', { name: /\(loose\)/ }).click();
  await page.getByText('made into a project').waitFor();
  await page.getByRole('button', { name: 'All visuals' }).click();
  await page.locator('.visuals li').first().getByText('loose').waitFor();
  await page.locator('.visuals li').filter({ hasText: 'From a chat' }).getByRole('button', { name: /Take off this list/ }).click();
  await expect.poll(() => page.getByText('From a chat').count()).toBe(0);
  expect(await readFile(join(elsewhere, 'chat', 'spec.json'), 'utf8')).toContain('specVersion');
});

it('opens a visual the way it was left, with its unfinished sketch', async () => {
  await page.getByRole('textbox', { name: 'Name' }).fill('Half done');
  await page.getByRole('button', { name: 'Create' }).click();
  await expect.poll(heading).toBe('Half done');
  const box = (await page.getByRole('group', { name: 'Sketch' }).boundingBox())!;
  await page.mouse.move(box.x + 40, box.y + 60);
  await page.mouse.down();
  await page.mouse.move(box.x + 240, box.y + 180, { steps: 4 });
  await page.mouse.up();
  await page.getByRole('textbox', { name: 'Field name' }).first().fill('Order date');
  // Leaving at once must not lose it.
  await page.getByRole('button', { name: 'All visuals' }).click();
  await page.getByRole('button', { name: /^Half done/ }).click();
  await expect.poll(() => page.locator('.start .box').count()).toBe(1);
  expect(await page.getByRole('textbox', { name: 'Field name' }).first().inputValue()).toBe('Order date');

  await page.getByRole('tab', { name: 'Build and test' }).click();
  await page.getByRole('textbox', { name: 'Workspace id' }).waitFor();
  await page.reload();
  await page.getByRole('textbox', { name: 'Workspace id' }).waitFor();
  await page.getByRole('tab', { name: 'Start', exact: true }).click();
  expect(await page.locator('.start .box').count()).toBe(1);
});

it('stops once the last window closes', async () => {
  let idle = false;
  const own = await startServer(undefined, { library, onIdle: () => { idle = true; } });
  const tab = await openPage();
  await tab.goto(own.url);
  await tab.getByText('Saved in').waitFor();
  await tab.waitForTimeout(13_000);
  expect(idle).toBe(false);
  await tab.close();
  await expect.poll(() => idle, { timeout: 20_000 }).toBe(true);
  await own.close();
});
