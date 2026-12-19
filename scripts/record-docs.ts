/**
 * Makes the pictures, GIFs and video in docs/images by driving the real app with your real agent.
 *   node scripts/record-docs.ts          everything (about six minutes, uses your agent)
 *   node scripts/record-docs.ts stills   only what needs no agent
 *   node scripts/record-docs.ts beta     only the beta pictures and the custom drawings, which need no agent either
 * Needs ffmpeg, and `npx playwright install chromium-headless-shell` once.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, type Locator, type Page } from 'playwright';
import { Forge, startServer } from '@visual-forge/server';
import { recipe, RECIPES } from '../tests/examples.ts';

const out = fileURLToPath(new URL('../docs/images/', import.meta.url));
const work = mkdtempSync(join(tmpdir(), 'vf-record-'));
// A neutral folder, so nobody's user name ends up in a picture.
const library = 'C:\\Demo\\Visual Forge';
const SIZE = { width: 1440, height: 810 };
const onlyStills = process.argv.includes('stills');
const onlyBeta = process.argv.includes('beta');
process.env.VISUAL_FORGE_HOME = join(work, 'home');
mkdirSync(out, { recursive: true });
if (existsSync(library)) throw new Error(`${library} already exists. Move it away first, because this script makes and removes that folder.`);

// ---- Recording ----------------------------------------------------------------------------------

interface Frame { file: string; at: number; speed: number }

/** Saves what the page shows, frame by frame, and remembers how fast each stretch should play. */
class Recorder {
  frames: Frame[] = [];
  speed = 1;
  private page: Page;
  private stopCast: () => Promise<void> = async () => {};
  constructor(page: Page) { this.page = page; }

  async start(): Promise<void> {
    const cdp = await this.page.context().newCDPSession(this.page);
    cdp.on('Page.screencastFrame', f => {
      const file = join(work, `f${String(this.frames.length).padStart(6, '0')}.jpg`);
      writeFileSync(file, Buffer.from(f.data, 'base64'));
      this.frames.push({ file, at: Date.now(), speed: this.speed });
      void cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {});
    });
    await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: SIZE.width, maxHeight: SIZE.height, everyNthFrame: 1 });
    this.stopCast = async () => { await cdp.send('Page.stopScreencast').catch(() => {}); };
  }
  async stop(): Promise<void> { await this.stopCast(); this.frames.push({ ...this.frames.at(-1)!, at: Date.now(), speed: this.speed }); }

  /** Writes the frames from `from` on as a list ffmpeg can read. */
  list(from = 0, to = this.frames.length): string {
    const path = join(work, `list-${from}-${to}.txt`);
    const part = this.frames.slice(from, to);
    const lines = part.slice(0, -1).map((f, i) => `file '${f.file.replaceAll('\\', '/')}'\nduration ${Math.max(0.001, (part[i + 1]!.at - f.at) / 1000 / f.speed).toFixed(4)}`);
    writeFileSync(path, `${lines.join('\n')}\nfile '${part.at(-1)!.file.replaceAll('\\', '/')}'\n`);
    return path;
  }
}

const ffmpeg = (...args: string[]) => execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args], { stdio: 'inherit' });
const mp4 = (list: string, file: string) => ffmpeg('-f', 'concat', '-safe', '0', '-i', list, '-vf', `fps=30,scale=${SIZE.width}:-2,format=yuv420p`, '-c:v', 'libx264', '-crf', '23', '-preset', 'slow', '-movflags', '+faststart', file);
const gif = (list: string, file: string, width = 1000) => ffmpeg('-f', 'concat', '-safe', '0', '-i', list, '-vf',
  `fps=10,scale=${width}:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=256:stats_mode=full[p];[b][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle`, '-loop', '0', file);

/** The whole tour as a GIF, because GitHub does not play a repository's video inside a README. A bit faster, so it stays small. */
const tourGif = () => ffmpeg('-i', join(out, 'visual-forge-tour.mp4'), '-vf',
  'setpts=PTS/1.5,fps=6,scale=960:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=160:stats_mode=full[p];[b][p]paletteuse=dither=none:diff_mode=rectangle', '-loop', '0', join(out, 'visual-forge-tour.gif'));

/** A cursor and a caption drawn over the page. They let clicks through. */
async function overlay(page: Page): Promise<void> {
  await page.evaluate(() => {
    if (document.getElementById('rec')) return;
    const el = document.createElement('div');
    el.id = 'rec';
    el.innerHTML = `<style>
      #rec, #rec * { pointer-events: none; }
      #rec-cap { position: fixed; left: 50%; bottom: 26px; transform: translateX(-50%); max-width: 900px; padding: 12px 22px; border-radius: 10px; background: #0f1f1bee; color: #fff; font: 600 20px/1.35 "Segoe UI", sans-serif; z-index: 2147483646; opacity: 0; transition: opacity .25s; text-align: center; box-shadow: 0 6px 24px #0005; }
      #rec-cur { position: fixed; left: 0; top: 0; width: 26px; height: 26px; z-index: 2147483647; }
      #rec-cur.down { scale: .82; }
    </style><div id="rec-cap"></div><svg id="rec-cur" viewBox="0 0 24 24"><path d="M4 2l15 11.500-6.600 1.100 3.800 7.200-3 1.500-3.700-7.300L4 20.500z" fill="#111" stroke="#fff" stroke-width="1.600" stroke-linejoin="round"/></svg>`;
    document.body.append(el);
    const cur = document.getElementById('rec-cur')!;
    cur.style.translate = `${innerWidth / 2}px ${innerHeight / 2}px`;
    addEventListener('pointermove', e => { cur.style.translate = `${e.clientX - 4}px ${e.clientY - 2}px`; }, true);
    addEventListener('pointerdown', () => cur.classList.add('down'), true);
    addEventListener('pointerup', () => cur.classList.remove('down'), true);
  });
}

// ---- Acting -------------------------------------------------------------------------------------

const browser = await chromium.launch();
const pause = (ms: number) => new Promise(r => setTimeout(r, ms));
let at = { x: SIZE.width / 2, y: SIZE.height / 2 };

function actor(page: Page, rec?: Recorder) {
  const say = (text: string) => page.evaluate(t => { const c = document.getElementById('rec-cap'); if (c) { c.textContent = t; c.style.opacity = t ? '1' : '0'; } }, text);
  const glide = async (x: number, y: number, ms = 550) => {
    const steps = Math.max(2, Math.round(ms / 25));
    const from = { ...at };
    for (let i = 1; i <= steps; i++) {
      const t = i / steps, ease = t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2;
      await page.mouse.move(from.x + (x - from.x) * ease, from.y + (y - from.y) * ease);
      await pause(14);
    }
    at = { x, y };
  };
  const middle = async (l: Locator) => { await l.scrollIntoViewIfNeeded(); const b = (await l.boundingBox())!; return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
  const click = async (l: Locator) => {
    await l.waitFor();
    const m = await middle(l);
    await glide(m.x, m.y);
    await pause(150);
    await page.mouse.down(); await pause(70); await page.mouse.up();
    await pause(350);
  };
  const type = async (l: Locator, text: string) => { await click(l); await page.keyboard.press('Control+A'); await page.keyboard.type(text, { delay: 38 }); await pause(300); };
  const drag = async (from: { x: number; y: number }, to: { x: number; y: number }, ms = 900) => {
    await glide(from.x, from.y); await page.mouse.down(); await pause(120); await glide(to.x, to.y, ms); await pause(150); await page.mouse.up(); await pause(400);
  };
  /** Waits for something slow. The video plays it faster and says so. */
  const slow = async (what: string, done: () => Promise<unknown>) => {
    const started = Date.now();
    const note = setInterval(() => void say(`${what} (${Math.round((Date.now() - started) / 1000)} seconds, sped up)`).catch(() => {}), 1000);
    await say(what);
    if (rec) rec.speed = 14;
    try { await done(); } finally { clearInterval(note); if (rec) rec.speed = 1; }
    console.log(`${what}: ${Math.round((Date.now() - started) / 1000)} s`);
  };
  const still = async (name: string, height = SIZE.height) => {
    await page.evaluate(() => { const r = document.getElementById('rec'); if (r) r.style.display = 'none'; });
    await page.screenshot({ path: join(out, name), clip: { x: 0, y: 0, width: SIZE.width, height } });
    await page.evaluate(() => { const r = document.getElementById('rec'); if (r) r.style.display = ''; });
  };
  return { say, glide, middle, click, type, drag, slow, still };
}

async function open(url: string): Promise<Page> {
  const page = await browser.newPage({ viewport: SIZE });
  page.on('pageerror', e => console.error('page error:', e.message));
  // Nothing about this computer or its owner belongs in a picture.
  await page.route('**/api/folders', async route => {
    const body = route.request().postDataJSON() as { path?: string };
    const res = await route.fetch({ postData: JSON.stringify({ path: body.path ?? 'C:\\Demo' }) });
    const folder = await res.json();
    if (folder.places) folder.places = folder.places.filter((p: { name: string }) => ['Visual Forge', 'Home', 'Desktop', 'Documents', 'C:'].includes(p.name));
    await route.fulfill({ response: res, json: folder });
  });
  await page.route('**/api/agents', async route => {
    const res = await route.fetch();
    const s = await res.json();
    for (const a of s.agents) { delete a.plan; a.keySet = false; }
    await route.fulfill({ response: res, json: s });
  });
  await page.goto(url);
  return page;
}

/** A full-screen card for titles and the terminal. */
async function card(page: Page, html: string): Promise<void> {
  await page.setContent(`<style>
    body { margin: 0; height: 100vh; display: grid; place-items: center; background: radial-gradient(circle at 22% 45%, #11786540, transparent 60%), #0b1412; color: #eef6f3; font-family: "Segoe UI", sans-serif; }
    h1 { font-size: 64px; margin: 0 0 12px; letter-spacing: -1px; } h1 b { color: #52c7aa; } p { font-size: 26px; color: #a9c2ba; margin: 6px 0; }
    .term { width: 980px; background: #0c0f0e; border: 1px solid #24443b; border-radius: 12px; padding: 26px 30px; font: 20px/1.6 "Cascadia Mono", Consolas, monospace; white-space: pre-wrap; min-height: 300px; }
    .term i { font-style: normal; color: #52c7aa; } .center { text-align: center; } svg { width: 120px; height: 120px; margin-bottom: 18px; }
  </style>${html}`);
}

// ---- Pictures that need no agent ------------------------------------------------------------------

async function makeLibrary(): Promise<void> {
  for (const [name, from] of [['Budget against actual', 'variance'], ['Regional trend', 'line'], ['Sales by rep', 'lollipop']] as const) {
    const spec = recipe(from);
    const forge = await Forge.create(join(library, name.toLowerCase().replaceAll(' ', '-')), { name, fields: spec.fields });
    await forge.save(spec);
    await pause(30);
  }
}

async function stills(): Promise<void> {
  const studio = await startServer(undefined, { library });
  const page = await open(studio.url);
  const a = actor(page);
  await page.getByRole('heading', { name: 'Recent' }).waitFor();
  await a.still('home.png', 420);
  await page.getByRole('button', { name: 'Browse' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: /Visual Forge/ }).last().click();
  await dialog.getByRole('button', { name: /^Regional trend/ }).waitFor();
  await a.still('browse.png');
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await page.getByRole('button', { name: 'Settings' }).click();
  await dialog.getByRole('radio', { name: /Claude Code/ }).click();
  await dialog.getByText('Sign in with').waitFor();
  await pause(400);
  await a.still('settings.png');
  await dialog.getByRole('button', { name: 'Cancel' }).click();

  // The sketch, also as a GIF.
  await page.getByRole('textbox', { name: 'Name' }).fill('Sketched');
  await page.getByRole('button', { name: 'Create' }).click();
  await page.getByRole('group', { name: 'Sketch' }).waitFor();
  await overlay(page);
  const rec = new Recorder(page);
  await rec.start();
  const pad = (await page.getByRole('group', { name: 'Sketch' }).boundingBox())!;
  const p = (x: number, y: number) => ({ x: pad.x + pad.width * x, y: pad.y + pad.height * y });
  for (const [tool, from, to] of [['Line chart', [0.03, 0.26], [0.97, 0.95]], ['Title', [0.03, 0.05], [0.6, 0.2]], ['Big number', [0.68, 0.04], [0.97, 0.22]]] as const) {
    await a.click(page.getByRole('button', { name: tool, exact: true }).first());
    await a.drag(p(from[0], from[1]), p(to[0], to[1]), 700);
  }
  await a.still('start-sketch.png');
  await a.click(page.getByRole('button', { name: 'Use this layout' }));
  await page.getByRole('tab', { name: 'Edit' }).waitFor();
  await pause(1800);
  await rec.stop();
  gif(rec.list(), join(out, 'sketch.gif'));
  await page.close();
  await studio.close();

  await gallery();
  await banner();
}

/** The top of the README. */
async function banner(): Promise<void> {
  const page = await browser.newPage({ viewport: { width: 1280, height: 480 } });
  const tile = (name: string, style: string) => `<div class="tile" style="${style}"><img src="data:image/png;base64,${cropped.get(name)!}"></div>`;
  await page.setContent(`<style>
    body { margin: 0; height: 480px; overflow: hidden; position: relative; background: radial-gradient(circle at 20% 40%, #11786555, transparent 60%), #0b1412; color: #eef6f3; font-family: "Segoe UI", sans-serif; }
    .words { position: absolute; left: 64px; top: 118px; width: 600px; } svg { width: 76px; height: 76px; } h1 { font-size: 58px; line-height: 1.05; margin: 20px 0 14px; letter-spacing: -1.5px; } h1 b { color: #52c7aa; } p { margin: 0; font-size: 23px; color: #a9c2ba; }
    .tile { position: absolute; background: #fff; border-radius: 12px; padding: 14px; box-shadow: 0 18px 50px #0009; } .tile img { display: block; width: 100%; }
  </style><div class="words">${icon}<h1>Power BI<br><b>Visual Forge</b></h1><p>Make a custom visual by saying what you want.</p></div>
  ${tile('waterfall', 'left:980px;top:30px;width:330px;rotate:4deg')}${tile('variance', 'left:880px;top:246px;width:400px;rotate:-2deg')}${tile('lollipop', 'left:694px;top:76px;width:340px;rotate:-4deg')}`);
  await page.screenshot({ path: join(out, 'banner.png') });
  await page.close();
}

const cropped = new Map<string, string>();
const icon = readFileSync(fileURLToPath(new URL('../apps/studio/public/icon.svg', import.meta.url)), 'utf8');

/** All chart guides on one sheet, and one visual in its four views. */
async function gallery(): Promise<void> {
  const tiles: string[] = [];
  for (const name of RECIPES) {
    const spec = recipe(name);
    const forge = await Forge.create(join(work, 'gallery', name), { name, fields: spec.fields });
    await forge.save(spec);
    const picture = join(work, `${name}.png`);
    writeFileSync(picture, await forge.picture());
    if (name === 'variance') writeFileSync(join(out, 'four-views.png'), readFileSync(picture));
    // The first view on the sheet is the visual as designed.
    const { width, height } = spec.canvas;
    const page = await browser.newPage({ viewport: { width, height } });
    await page.setContent(`<body style="margin:0;overflow:hidden"><img style="position:absolute;left:-24px;top:-38px" src="data:image/png;base64,${readFileSync(picture).toString('base64')}">`);
    await page.waitForFunction(() => document.images[0]!.complete);
    cropped.set(name, (await page.screenshot()).toString('base64'));
    tiles.push(`<figure><div><img src="data:image/png;base64,${cropped.get(name)}"></div><figcaption>${{ 'part-to-whole': 'Part to whole', 'small-multiples': 'Small multiples' }[name] ?? name[0]!.toUpperCase() + name.slice(1)}</figcaption></figure>`);
    await page.close();
  }
  const page = await browser.newPage({ viewport: { width: 1500, height: 900 } });
  await page.setContent(`<style>body{margin:0;padding:28px;background:#f3f5f4;font:600 17px "Segoe UI",sans-serif;color:#1f2d29;display:grid;grid-template-columns:repeat(4,1fr);gap:22px}
    figure{margin:0;background:#fff;border:1px solid #d9e2df;border-radius:10px;padding:14px} figure div{height:200px;display:flex;align-items:center;justify-content:center} img{max-width:100%;max-height:200px} figcaption{margin-top:10px}</style>${tiles.join('')}`);
  await page.screenshot({ path: join(out, 'chart-gallery.png'), fullPage: true });
  await page.close();
}

// ---- Beta, and drawings beyond the chart types ------------------------------------------------------

async function beta(): Promise<void> {
  // The switch is kept in the home folder. Recording gets a home of its own, so it never changes yours.
  const mine = { HOME: process.env.HOME, USERPROFILE: process.env.USERPROFILE };
  const home = join(work, 'beta-home');
  mkdirSync(home, { recursive: true });
  process.env.HOME = home; process.env.USERPROFILE = home;
  const studio = await startServer(await Forge.create(join(work, 'beta', 'sales-by-region'), { name: 'Sales by region', fields: 'Date:date,Region:text,Sales:number,Target:number' }));
  try {
    const page = await open(studio.url);
    const a = actor(page);
    const dialog = page.getByRole('dialog');
    const turnedOn = page.waitForEvent('load');
    await page.getByRole('button', { name: 'Settings' }).click();
    await dialog.getByRole('switch', { name: /Beta features/ }).click();
    await turnedOn;
    await page.locator('.beta-badge').waitFor();
    await page.getByRole('button', { name: 'Settings' }).click();
    const field = dialog.locator('.fui-Field', { hasText: 'Beta features' });
    await field.getByRole('switch', { checked: true }).waitFor();
    await pause(300);
    await field.screenshot({ path: join(out, 'beta-switch.png') });
    await dialog.getByRole('button', { name: 'Cancel' }).click();

    // More room for the canvas and the panel.
    await page.getByRole('button', { name: 'Ask', exact: true }).click();
    await page.getByRole('tab', { name: 'Refine', exact: true }).click();
    await page.locator('.region-list').getByRole('button', { name: 'Line chart' }).click();
    const chart = page.getByRole('combobox', { name: 'Chart', exact: true });
    const drawn = () => page.frameLocator('iframe[title="Preview"]').locator('[data-vf-region] svg .role-mark path').first().waitFor();
    await chart.selectOption('guide:waterfall');
    await page.getByRole('combobox', { name: 'In place of Change' }).waitFor();
    await drawn();
    await pause(600);
    await a.still('beta-refine.png');

    await chart.selectOption('guide:line');
    await page.getByRole('checkbox', { name: 'Drag to filter a range' }).check();
    await pause(900); // the change is saved before the report is opened
    await page.getByRole('tab', { name: 'Test', exact: true }).click();
    const visual = page.frameLocator('iframe[title="Pretend report"]').locator('.visual-tile [data-vf-region] svg').last();
    await visual.waitFor();
    await pause(800);
    const box = (await visual.boundingBox())!;
    await a.drag({ x: box.x + box.width * 0.3, y: box.y + box.height * 0.5 }, { x: box.x + box.width * 0.62, y: box.y + box.height * 0.5 }, 500);
    await pause(900);
    await a.still('beta-drag.png');
    await page.close();
  } finally {
    await studio.close();
    process.env.HOME = mine.HOME; process.env.USERPROFILE = mine.USERPROFILE;
  }
}

/** The three finished custom drawings in examples/custom, on one sheet. */
async function customCharts(): Promise<void> {
  const from = (name: string, file: string) => fileURLToPath(new URL(`../examples/custom/${name}/${file}`, import.meta.url));
  const tiles: string[] = [];
  for (const [name, caption] of [['radar', 'Radar (spider) chart'], ['network', 'Network chart'], ['correlation', 'Correlation plot']] as const) {
    const spec = JSON.parse(readFileSync(from(name, 'spec.json'), 'utf8'));
    const forge = await Forge.create(join(work, 'custom', name), { name: spec.name, fields: spec.fields });
    await forge.store.write(`regions/${name}.ts`, readFileSync(from(name, `regions/${name}.ts`), 'utf8'));
    if (existsSync(from(name, 'data/sample.csv'))) await forge.store.write('data/sample.csv', readFileSync(from(name, 'data/sample.csv'), 'utf8'));
    await forge.save(spec);
    // The first view on the sheet is the visual as designed.
    const { width, height } = spec.canvas;
    const page = await browser.newPage({ viewport: { width, height } });
    await page.setContent(`<body style="margin:0;overflow:hidden"><img style="position:absolute;left:-24px;top:-38px" src="data:image/png;base64,${Buffer.from(await forge.picture()).toString('base64')}">`);
    await page.waitForFunction(() => document.images[0]!.complete);
    tiles.push(`<figure><div><img src="data:image/png;base64,${(await page.screenshot()).toString('base64')}"></div><figcaption>${caption}</figcaption></figure>`);
    await page.close();
  }
  const page = await browser.newPage({ viewport: { width: 1500, height: 500 } });
  await page.setContent(`<style>body{margin:0;padding:28px;background:#f3f5f4;font:600 17px "Segoe UI",sans-serif;color:#1f2d29;display:grid;grid-template-columns:repeat(3,1fr);gap:22px}
    figure{margin:0;background:#fff;border:1px solid #d9e2df;border-radius:10px;padding:14px} figure div{height:330px;display:flex;align-items:center;justify-content:center} img{max-width:100%;max-height:330px} figcaption{margin-top:10px}</style>${tiles.join('')}`);
  await page.screenshot({ path: join(out, 'custom-charts.png'), fullPage: true });
  await page.close();
}

// ---- The tour -------------------------------------------------------------------------------------

async function tour(): Promise<void> {
  const studio = await startServer(undefined, { library });
  const page = await open(studio.url);
  const rec = new Recorder(page);
  const a = actor(page, rec);
  await card(page, `<div class="center">${icon}<h1>Power BI <b>Visual Forge</b></h1><p>Make a Power BI custom visual by saying what you want.</p></div>`);
  await rec.start();
  await pause(3200);

  // Install: the real command and what it really prints.
  await card(page, '<div><p style="margin-bottom:18px">1. Install it once. No admin rights needed.</p><div class="term" id="t"></div></div>');
  const term = (html: string) => page.evaluate(h => { document.getElementById('t')!.innerHTML = h; }, html);
  let line = '<i>PS C:\\powerbi-visual-forge&gt;</i> ';
  for (const ch of 'npm run install-app') { line += ch; await term(line); await pause(45); }
  await pause(500);
  for (const l of ['\n\nBuilding the studio', '\nInstalling to %LOCALAPPDATA%\\Programs\\Visual Forge', '\n\nInstalled. Open "Visual Forge" from the Start menu, or run: visual-forge --help']) { line += l; await term(line); await pause(900); }
  await pause(1600);

  await page.goto(studio.url);
  await page.getByRole('heading', { name: 'Recent' }).waitFor();
  await overlay(page);
  await a.say('2. Open it from the Start menu. Your recent visuals are here.');
  await pause(2200);
  await a.type(page.getByRole('textbox', { name: 'Name' }), 'Sales by product');
  await a.click(page.getByRole('button', { name: 'Create' }));
  await page.getByRole('group', { name: 'Sketch' }).waitFor();

  await a.say('3. List the fields it takes. They become the field wells in Power BI.');
  const names = page.getByRole('textbox', { name: 'Field name' });
  const kinds = page.locator('.start select');
  for (const [i, name, kind] of [[0, 'Product', 'text'], [1, 'Sales', 'measure'], [2, 'Target', 'measure']] as const) {
    await a.type(names.nth(i), name);
    await kinds.nth(i).selectOption(kind);
    await pause(250);
  }
  await pause(600);

  const askFrom = rec.frames.length;
  await a.say('4. Say what you want. Pictures and sketches work too.');
  await a.type(page.getByRole('textbox', { name: 'Message' }), 'A lollipop chart of sales by product, biggest first');
  await a.click(page.getByRole('button', { name: 'Send' }));
  await a.slow('Claude makes two or three layouts', () => page.getByRole('button', { name: 'Use this one' }).first().waitFor({ timeout: 300_000 }));
  await a.say('5. Did you mean this? Pick the closest one.');
  await pause(2600);
  await a.still('candidates.png');
  const askTo = rec.frames.length;
  await a.click(page.getByRole('button', { name: 'Use this one' }).first());
  await page.getByRole('tab', { name: 'Edit' }).waitFor();
  await pause(1200);

  const moveFrom = rec.frames.length;
  await a.say('6. Arrange it by hand. Drag things, or pull a side.');
  const chart = page.locator('.refine .box').last();
  await a.click(chart);
  const handle = await a.middle(page.locator('.refine .handle.e'));
  await a.drag(handle, { x: handle.x - 190, y: handle.y });
  await pause(500);
  await a.still('refine-edit.png');
  await a.say('Then let the assistant finish it around what you placed.');
  await pause(1500);
  await a.click(page.getByRole('button', { name: /^Refine from my moves/ }));
  const replies = () => page.locator('.turn.agent').count();
  const until = async (n: number) => { await page.waitForFunction(c => document.querySelectorAll('.turn.agent').length >= c, n, { timeout: 300_000 }); await pause(700); };
  let n = await replies();
  await a.slow('Claude finishes the layout', () => until(n + 1));
  await a.say('Your placement stays. Undo takes it back.');
  await pause(3200);
  const moveTo = rec.frames.length;

  await a.say('7. Or let it ask you a few questions.');
  await a.click(page.getByRole('button', { name: 'Refine with questions' }));
  n = await replies();
  await a.slow('Claude thinks of questions about this visual', () => page.getByText(/Question 1 of/).waitFor({ timeout: 300_000 }));
  await a.say('Press an answer, type your own, or skip.');
  await pause(1600);
  await a.still('refine-questions.png');
  const questions = page.locator('.questions');
  while (!(await questions.getByText('Your answers').count())) { await a.click(questions.locator(':scope > button').first()); await pause(500); }
  await pause(1400);
  n = await replies();
  await a.click(questions.getByRole('button', { name: 'Refine with these answers' }));
  await a.slow('Claude makes all the changes at once', () => until(n + 1));
  await a.say('All your answers, in one go.');
  await pause(3200);

  await a.say('8. Have it look at a picture of the result.');
  await a.click(page.getByRole('button', { name: 'Check how it looks' }));
  n = await replies();
  await a.slow('Claude looks at four views of the visual', () => until(n + 1));
  await a.say('It says what to fix, and offers the fixes.');
  await pause(3400);
  await a.still('review.png');
  // Taking the advice is part of the story, when there is any.
  const fix = page.locator('.turn.agent').last().getByRole('button').first();
  if (await fix.count()) {
    n = await replies();
    await a.click(fix);
    await a.slow('Claude fixes what it found', () => until(n + 1));
    await a.say('Fixed, with one press.');
    await pause(2600);
  }

  await a.say('9. Test it. Click a mark and the other visuals filter.');
  await a.click(page.getByRole('tab', { name: 'Test', exact: true }));
  await pause(1300);
  const report = page.frameLocator('iframe[title="Pretend report"]');
  const mark = report.locator('.visual-tile .mark-symbol.role-mark path, .visual-tile .mark-rect.role-mark path').nth(1);
  const spot = await a.middle(mark);
  await a.glide(spot.x, spot.y); await page.mouse.down(); await pause(70); await page.mouse.up();
  await pause(2600);
  await a.still('test-report.png');

  await a.say('10. Build it. This is a real .pbiviz for your own reports.');
  await a.click(page.getByRole('tab', { name: 'Build and test' }));
  await a.click(page.getByRole('button', { name: 'Build the visual' }));
  await a.slow('Microsoft\'s tools package the visual', () => page.getByRole('link', { name: /Download/ }).or(page.getByRole('button', { name: /Download/ })).waitFor({ timeout: 300_000 }));
  await a.say('Download it, or test it in Power BI Desktop or a workspace.');
  await pause(3200);
  await a.still('build.png');
  await card(page, `<div class="center">${icon}<h1>Power BI <b>Visual Forge</b></h1><p>Everything also works from the command line and from a chat.</p><p style="color:#52c7aa">visual-forge --help</p></div>`);
  await pause(3200);
  await rec.stop();

  mp4(rec.list(), join(out, 'visual-forge-tour.mp4'));
  tourGif();
  gif(rec.list(askFrom, askTo), join(out, 'ask.gif'));
  gif(rec.list(moveFrom, moveTo), join(out, 'refine-moves.gif'));
  await page.close();
  await studio.close();
}

// ---------------------------------------------------------------------------------------------------

try {
  if (!onlyBeta) {
    await makeLibrary();
    await stills();
  }
  await beta();
  await customCharts();
  if (!onlyStills && !onlyBeta) await tour();
} finally {
  await browser.close();
  rmSync(work, { recursive: true, force: true, maxRetries: 5 });
  rmSync(library, { recursive: true, force: true, maxRetries: 5 });
}
process.exit();
