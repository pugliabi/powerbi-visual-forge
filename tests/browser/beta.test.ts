import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Page } from 'playwright';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { Forge, startServer, type StudioServer } from '@visual-forge/server';
import { closeBrowser, openPage } from './harness.ts';

let dir: string, home: string, studio: StudioServer, page: Page;
const problems: string[] = [];
const old = { HOME: process.env.HOME, USERPROFILE: process.env.USERPROFILE };

beforeAll(async () => {
  // The switch is kept in the home folder, so the test gets one of its own.
  home = await mkdtemp(join(tmpdir(), 'vf-home-'));
  process.env.HOME = home; process.env.USERPROFILE = home;
  dir = await mkdtemp(join(tmpdir(), 'vf-beta-'));
  studio = await startServer(await Forge.create(dir, { name: 'Sales', fields: 'Date:date,Region:text,Sales:number,Target:number' }));
  page = await openPage();
  await page.setViewportSize({ width: 1500, height: 900 });
  page.on('pageerror', e => problems.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !/status of 4\d\d/.test(m.text())) problems.push(m.text()); });
  await page.goto(studio.url);
});
afterAll(async () => {
  process.env.HOME = old.HOME; process.env.USERPROFILE = old.USERPROFILE;
  await closeBrowser(); await studio.close();
  for (const d of [dir, home]) await rm(d, { recursive: true, force: true, maxRetries: 5 });
});

const spec = async () => JSON.parse(await readFile(join(dir, 'spec.json'), 'utf8'));
const chart = async () => (await spec()).regions.find((r: any) => r.type === 'chart');
const settingsFile = async () => JSON.parse(await readFile(join(home, 'forge.config.json'), 'utf8').catch(() => '{}'));
const frame = () => page.frameLocator('iframe[title="Preview"]');
const picker = () => page.getByRole('combobox', { name: 'Chart', exact: true });
async function openChart(label: string) {
  await page.getByRole('tab', { name: 'Refine', exact: true }).click();
  await page.locator('.region-list').getByRole('button', { name: label }).click();
}
async function setBeta(on: boolean) {
  await page.getByRole('button', { name: 'Settings' }).click();
  const loaded = page.waitForEvent('load');
  await page.getByRole('switch', { name: /Beta features/ }).click();
  await loaded;
  await expect.poll(async () => (await settingsFile()).beta === true).toBe(on);
}

it('with beta off, the chart list holds the seven basic charts and nothing says Beta', async () => {
  await openChart('Line chart');
  expect(await picker().locator('option').count()).toBe(7);
  expect(await page.locator('.beta-badge').count()).toBe(0);
});

it('switching beta on opens the app again with the charts from the guides, and no agent is needed to use one', async () => {
  await setBeta(true);
  await expect.poll(() => page.locator('.beta-badge').isVisible()).toBe(true);
  await openChart('Line chart');
  expect(await picker().locator('option').count()).toBe(7 + 13);
  // Three text fields are more than this visual has.
  expect(await picker().locator('option[value="guide:heatmap"]').innerText()).toBe('Heatmap (needs another text field)');
  expect(await picker().locator('option[value="guide:heatmap"]').isDisabled()).toBe(true);

  await picker().selectOption('guide:waterfall');
  await expect.poll(async () => !!(await chart()).vegaLite).toBe(true);
  expect(JSON.stringify((await chart()).vegaLite)).toContain('"region"');
  expect(JSON.stringify((await chart()).vegaLite)).not.toContain('"product"');
  await expect.poll(() => frame().locator('[data-vf-region] svg .role-mark path').count()).toBeGreaterThan(3);
  expect(await frame().locator('[data-vf-state=error]').count()).toBe(0);
  await expect.poll(() => picker().inputValue()).toBe('guide:waterfall');
  await page.screenshot({ path: 'test-results/beta-waterfall.png' });
});

it('every chart has a list per field, and choosing another field redraws it', async () => {
  const measure = page.getByRole('combobox', { name: 'In place of Change' });
  await expect.poll(() => measure.inputValue()).toBe('sales');
  await measure.selectOption('target');
  await expect.poll(async () => JSON.stringify((await chart()).vegaLite).includes('datum.target')).toBe(true);
  expect(JSON.stringify((await chart()).vegaLite)).not.toContain('sales');
  await expect.poll(() => picker().inputValue()).toBe('guide:waterfall');
  expect(await frame().locator('[data-vf-state=error]').count()).toBe(0);
});

it('a chart with a date axis can filter a range, also when it is drawn with Vega-Lite', async () => {
  expect(await page.getByRole('checkbox', { name: 'Drag to filter a range' }).count()).toBe(0); // a waterfall has names along it
  await picker().selectOption('guide:line');
  await expect.poll(async () => JSON.stringify((await chart()).vegaLite).includes('temporal')).toBe(true);
  await page.getByRole('checkbox', { name: 'Drag to filter a range' }).check();
  await expect.poll(async () => (await chart()).interactions?.brush).toEqual({ axis: 'x', asFilter: true });
  await page.screenshot({ path: 'test-results/beta-line.png' });
});

it('switching beta off brings the usual screens back, and the visual made in beta still works', async () => {
  await setBeta(false);
  expect(await page.locator('.beta-badge').count()).toBe(0);
  expect((await settingsFile()).beta).toBeUndefined();
  await openChart('Vega-Lite chart');
  await expect.poll(() => page.getByRole('textbox', { name: 'Vega-Lite' }).isVisible()).toBe(true);
  expect(await page.getByRole('combobox', { name: 'Chart', exact: true }).count()).toBe(0);
  await expect.poll(() => frame().locator('[data-vf-region] svg .role-mark path').count()).toBeGreaterThan(3);
  const project = await (await fetch(`${studio.url}api/project`)).json();
  expect(project.issues).toEqual([]);
  expect(project.beta).toBe(false);
  expect(problems).toEqual([]);
});
