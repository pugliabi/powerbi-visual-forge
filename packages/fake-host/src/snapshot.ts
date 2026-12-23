/** Takes a picture of a visual without a window, with the Edge or Chrome that is already there. Node only. */
import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { sampleColumns, type LayoutSpec, type Row } from '@visual-forge/spec';
import { previewPage } from './bundle.ts';
import type { ShowMessage, ThemeName } from './messages.ts';

export interface SnapshotInput { spec: LayoutSpec; rows: Row[]; regionScript?: string }

export function findBrowser(): string | undefined {
  const { VISUAL_FORGE_BROWSER, ProgramFiles, LOCALAPPDATA } = process.env;
  const roots = [process.env['ProgramFiles(x86)'], ProgramFiles, LOCALAPPDATA].filter(r => r !== undefined);
  return [
    VISUAL_FORGE_BROWSER, ...roots.map(r => join(r, 'Microsoft', 'Edge', 'Application', 'msedge.exe')), ...roots.map(r => join(r, 'Google', 'Chrome', 'Application', 'chrome.exe')),
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/microsoft-edge', '/usr/bin/google-chrome', '/usr/bin/chromium',
  ].find(p => p && existsSync(p));
}

const GAP = 24;
const CAPTION = 26;

/** One sheet with the visual as designed, at half size, in a dark report and in high contrast. */
export async function snapshot(input: SnapshotInput): Promise<Uint8Array> {
  // A browser can fail to start when memory is short. Once more is often enough.
  return take(input).catch(() => take(input));
}

async function take({ spec, rows, regionScript }: SnapshotInput): Promise<Uint8Array> {
  const browser = findBrowser();
  if (!browser) throw new Error('A picture needs Microsoft Edge or Google Chrome, and neither was found.');
  const { width: w, height: h } = spec.canvas;
  const half = (n: number) => Math.round(n / 2);
  const views: { label: string; width: number; height: number; x: number; y: number; theme: ThemeName }[] = [
    { label: `1. As designed, ${w} x ${h}`, width: w, height: h, x: 0, y: 0, theme: 'light' },
    { label: `2. Half size, ${half(w)} x ${half(h)}`, width: half(w), height: half(h), x: 1, y: 0, theme: 'light' },
    { label: '3. Dark report', width: w, height: h, x: 0, y: 1, theme: 'dark' },
    { label: '4. High contrast', width: w, height: h, x: 1, y: 1, theme: 'contrast' },
  ];
  const message: Omit<ShowMessage, 'theme'> = { type: 'show', mode: 'design', spec, rows, regionScript };
  const dates = sampleColumns(spec.fields).filter(f => f.type === 'date').map(f => f.id);
  const json = (v: unknown) => JSON.stringify(v).replaceAll('<', '\\u003c');
  // The visual stays in the same sandboxed frame as in the studio. Only this page around it is different.
  const html = `<!doctype html><meta charset="utf-8"><style>
html { margin: 0; background: #c8c6c4; font: 14px/${CAPTION}px "Segoe UI", sans-serif; color: #201f1e; }
figure { position: absolute; margin: 0; } iframe { display: block; border: 0; background: #fff; }</style><script>
const page = ${json(await previewPage())}, message = ${json(message)}, dates = ${json(dates)};
for (const row of message.rows) for (const d of dates) if (row[d] != null) row[d] = new Date(row[d]);
for (const v of ${json(views)}) {
  const figure = document.createElement('figure'), caption = document.createElement('figcaption'), frame = document.createElement('iframe');
  figure.style.left = ${GAP} + v.x * ${w + GAP} + 'px'; figure.style.top = ${GAP / 2} + v.y * ${h + CAPTION + GAP} + 'px';
  caption.textContent = v.label + ' (did not draw)';
  frame.width = v.width; frame.height = v.height; frame.sandbox = 'allow-scripts'; frame.srcdoc = page;
  addEventListener('message', e => {
    if (e.source !== frame.contentWindow) return;
    if (e.data.type === 'ready') frame.contentWindow.postMessage({ ...message, theme: v.theme }, '*');
    if (e.data.type === 'rendered') caption.textContent = v.label + (e.data.errors.length ? ' (error: ' + e.data.errors.join('; ') + ')' : '');
  });
  figure.append(caption, frame); document.documentElement.append(figure);
}</script>`;

  const dir = await mkdtemp(join(tmpdir(), 'visual-forge-picture-'));
  try {
    const [page, picture] = [join(dir, 'page.html'), join(dir, 'picture.png')];
    await writeFile(page, html);
    const output = await new Promise<string>(resolve => execFile(browser, [
      '--headless', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--disable-sync', '--hide-scrollbars',
      '--disable-features=IsolateSandboxedIframes', // frames in other processes can miss the picture
     
      '--host-resolver-rules=MAP * ~NOTFOUND', // nothing here needs the network
      `--user-data-dir=${join(dir, 'profile')}`, `--window-size=${2 * w + 3 * GAP},${2 * (h + CAPTION + GAP)}`, '--virtual-time-budget=5000', `--screenshot=${picture}`, pathToFileURL(page).href,
    ], { windowsHide: true, timeout: 45_000 }, (_e, out, err) => resolve(`${out}${err}`)));
    return new Uint8Array(await readFile(picture).catch(() => { throw new Error(`The browser did not take the picture.\n\n${output.trim().slice(-1000)}`); }));
  } finally { await rm(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }).catch(() => {}); }
}
