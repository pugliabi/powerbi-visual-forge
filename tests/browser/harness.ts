import { build } from 'esbuild';
import { chromium, type Browser, type Page } from 'playwright';

let browser: Browser | undefined;
export async function openPage(): Promise<Page> {
  browser ??= await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
  page.on('pageerror', e => console.error('page error:', e.message));
  return page;
}
export const closeBrowser = async () => { await browser?.close(); browser = undefined; };

/** Bundles a TypeScript entry for a classic script tag. */
export async function bundle(contents: string): Promise<string> {
  const out = await build({ stdin: { contents, resolveDir: import.meta.dirname, loader: 'ts' }, bundle: true, write: false, format: 'iife', platform: 'browser', logLevel: 'error' });
  return out.outputFiles[0]!.text;
}
