/** Builds the preview frame page. Node only. */
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

/**
 * Inline scripts only, no eval, no network. With `sandbox="allow-scripts"` on the iframe this mirrors
 * how Power BI isolates a visual, and it contains region code an agent wrote.
 */
export const PREVIEW_CSP = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; font-src data:; connect-src 'none'; form-action 'none'; base-uri 'none'";

let page: Promise<string> | undefined;

export function previewPage(): Promise<string> {
  page ??= make();
  page.catch(() => { page = undefined; });
  return page;
}

async function make(): Promise<string> {
  const out = await build({
    entryPoints: [fileURLToPath(new URL('./frame.ts', import.meta.url))], bundle: true, write: false, format: 'iife', platform: 'browser',
    target: 'es2022', minify: true, legalComments: 'none', logLevel: 'error',
  });
  const css = await readFile(new URL('./frame.css', import.meta.url), 'utf8');
  const script = out.outputFiles[0]!.text.replaceAll('</script', '<\\/script');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${PREVIEW_CSP}"><title>Preview</title><style>${css}</style></head><body><script>${script}</script></body></html>`;
}
