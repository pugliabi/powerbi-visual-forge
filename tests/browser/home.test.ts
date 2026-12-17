import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Page } from 'playwright';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { Forge, startServer, type StudioServer } from '@visual-forge/server';
import { closeBrowser, openPage } from './harness.ts';

let library: string, studio: StudioServer, page: Page;
beforeAll(async () => {
  library = await mkdtemp(join(tmpdir(), 'vf-home-'));
  await Forge.create(join(library, 'sales'), { name: 'Sales' });
  await mkdir(join(library, 'not-a-visual'));
  studio = await startServer(undefined, { library });
  page = await openPage();
  await page.goto(studio.url);
});
afterAll(async () => { await closeBrowser(); await studio.close(); await rm(library, { recursive: true, force: true, maxRetries: 5 }); });

const post = (path: string, body: unknown) => fetch(`${studio.url}api/${path}`, { method: 'POST', body: JSON.stringify(body) });
const heading = () => page.locator('.top .name').innerText();

it('lists visuals, opens one and comes back', async () => {
  await page.getByText('Your visuals').waitFor();
  expect(await page.locator('.visuals li').count()).toBe(1);
  await page.screenshot({ path: 'test-results/home.png' });
  expect((await fetch(`${studio.url}api/project`)).status).toBe(409);
  await page.getByRole('button', { name: /^Sales/ }).click();
  await expect.poll(heading).toBe('Sales');
  await page.getByRole('button', { name: 'All visuals' }).click();
  await page.getByText('Your visuals').waitFor();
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

it('keeps names unique and folders inside the library', async () => {
  expect((await post('new', { name: 'sales BY region' })).status).toBe(409);
  for (const folder of ['../x', '..', 'a/b', 'C:\\x', '']) expect((await post('open', { folder })).status).toBe(400);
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
