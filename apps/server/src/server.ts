/** The local server behind the studio. Binds to this machine only. */
import { execFile } from 'node:child_process';
import { readdir, readFile, stat } from 'node:fs/promises';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { BuildError } from '@visual-forge/builder';
import { previewPage, PREVIEW_CSP } from '@visual-forge/fake-host/bundle';
import type { LayoutSpec } from '@visual-forge/spec';
import { formatIssues } from '@visual-forge/spec/validate';
import { findDesktop } from '@visual-forge/test-publisher';
import { WebSocketServer, type WebSocket } from 'ws';
import { NO_AGENT, type Forge } from './forge.ts';

const studioDir = fileURLToPath(new URL('../../studio/', import.meta.url));
const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf',
};
const MAX_BODY = 25 * 1024 * 1024;

class HttpError extends Error {
  readonly status: number;
  constructor(status: number, message: string) { super(message); this.status = status; }
}

export type ServerEvent =
  | { type: 'project' }
  | { type: 'log'; task: string; line: string }
  | { type: 'busy'; task: string | null }
  | { type: 'invalid-edit'; message: string };

export interface StudioServer { url: string; server: Server; close(): Promise<void> }

export async function startServer(forge: Forge, options: { port?: number; log?: (line: string) => void } = {}): Promise<StudioServer> {
  const log = options.log ?? (() => {});
  await ensureStudio(log);
  const preview = await previewPage();
  const sockets = new Set<WebSocket>();
  const send = (event: ServerEvent) => { for (const s of sockets) s.send(JSON.stringify(event)); };
  let busy: string | null = null;

  /** One long task at a time. They all write to the same project. */
  async function task<T>(name: string, work: (line: (text: string) => void) => Promise<T>): Promise<T> {
    notBusy();
    busy = name;
    send({ type: 'busy', task: name });
    try {
      return await work(line => { log(line); send({ type: 'log', task: name, line }); });
    } finally {
      busy = null;
      send({ type: 'busy', task: null });
      send({ type: 'project' });
    }
  }
  function notBusy(): void { if (busy) throw new HttpError(409, `Busy with "${busy}". Try again when it is done.`); }
  /** A quick change to the project, answered with its new state. */
  const change = (work: (body: any) => Promise<unknown>) => async (body: any) => { notBusy(); await work(body); return project(); };

  async function rows(spec: LayoutSpec) {
    const sample = await forge.rows(spec);
    return { ...sample, rows: sample.rows.map(r => spec.fields.map(f => r[f.id] ?? null)) };
  }

  async function project() {
    const spec = await forge.spec();
    const agent = await forge.agent().then(
      a => ({ name: a?.name, hint: a ? undefined : NO_AGENT }),
      e => ({ name: undefined, hint: (e as Error).message }));
    return {
      forge: await forge.info(), spec, issues: await forge.validate(), history: await forge.store.history(), candidates: await forge.candidates(),
      agent, sample: await rows(spec), regionScript: await forge.regionScript(), busy, desktop: !!findDesktop(),
    };
  }

  const routes: Record<string, (body: any) => Promise<unknown>> = {
    'GET /api/project': project,
    'POST /api/rows': b => rows(b.spec as LayoutSpec),
    'PUT /api/spec': change(async b => {
      const issues = await forge.save(b.spec as LayoutSpec);
      if (issues.length) throw new HttpError(422, formatIssues(issues));
    }),
    'PUT /api/fields': change(b => forge.setFields(b.fields)),
    'POST /api/undo': change(() => forge.store.undo()),
    'POST /api/redo': change(() => forge.store.redo()),
    'POST /api/sketch': change(b => forge.fromSketch(b.sketch, b.fields)),
    'POST /api/accept': change(b => forge.accept(String(b.path))),
    'POST /api/propose': b => task('propose', l => forge.propose({
      fields: b.fields, description: b.description, sketch: b.sketch,
      image: b.image && { name: String(b.image.name), bytes: new Uint8Array(Buffer.from(b.image.data, 'base64')) },
    }, l)),
    'POST /api/revise': b => task('revise', l => forge.revise(String(b.instruction ?? ''), l)),
    'POST /api/custom-region': b => task('custom-region', l => forge.customRegion(String(b.regionId), String(b.instruction ?? ''), l)),
    'POST /api/build': () => task('build', l => forge.build(l)),
    'POST /api/test': b => task('test', l => (b.path === 'service' ? forge.testService(String(b.workspaceId ?? '').trim(), l) : forge.testDesktop(l))),
  };

  const server = createServer((req, res) => {
    void handle(req, res).catch(e => {
      const status = e instanceof HttpError ? e.status : e instanceof BuildError ? 422 : 400;
      json(res, status, { error: (e as Error).message, output: e instanceof BuildError ? e.output : undefined });
    });
  });

  async function handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
    if (!isLocal(req)) throw new HttpError(403, 'This server only answers pages it served itself.');
    const path = new URL(req.url ?? '/', 'http://x').pathname;
    if (path === '/preview') {
      res.writeHead(200, { 'content-type': TYPES['.html'], 'content-security-policy': PREVIEW_CSP, 'cache-control': 'no-store' }).end(preview);
      return;
    }
    if (path === '/api/download' && req.method === 'GET') {
      const { name } = await forge.info();
      const file = await forge.store.readBytes(`dist/${name}.pbiviz`);
      if (!file) throw new HttpError(404, 'Build the visual first.');
      res.writeHead(200, { 'content-type': 'application/octet-stream', 'content-disposition': `attachment; filename="${name}.pbiviz"` }).end(file);
      return;
    }
    const route = routes[`${req.method} ${path}`];
    if (route) return json(res, 200, (await route(req.method === 'GET' ? undefined : await body(req))) ?? {});
    if (path.startsWith('/api/') || req.method !== 'GET') throw new HttpError(404, 'Not found.');
    const root = join(studioDir, 'dist');
    const file = resolve(root, `.${decodeURIComponent(path === '/' ? '/index.html' : path)}`);
    if (!file.startsWith(root + sep)) throw new HttpError(404, 'Not found.');
    const content = await readFile(file).catch(() => { throw new HttpError(404, 'Not found.'); });
    res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'x-frame-options': 'DENY' }).end(content);
  }

  const wss = new WebSocketServer({ noServer: true });
  server.on('upgrade', (req, socket, head) => {
    if (!isLocal(req) || req.url !== '/events') { socket.destroy(); return; }
    wss.handleUpgrade(req, socket, head, ws => { sockets.add(ws); ws.on('close', () => sockets.delete(ws)); });
  });

  // Someone edited spec.json by hand, or an agent did it from a chat.
  const stopWatching = forge.store.watchSpec(text => {
    if (busy) return;
    void (async () => {
      try {
        const issues = await forge.save(JSON.parse(text) as LayoutSpec);
        if (issues.length) throw new Error(formatIssues(issues));
        send({ type: 'project' });
      } catch (e) {
        send({ type: 'invalid-edit', message: `spec.json was edited, but it is not valid yet.\n${(e as Error).message}` });
      }
    })();
  });

  await new Promise<void>((ok, fail) => { server.once('error', fail); server.listen(options.port ?? 0, '127.0.0.1', ok); });
  return {
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}/`,
    server,
    async close() {
      stopWatching();
      for (const s of sockets) s.terminate();
      server.closeAllConnections();
      await new Promise(r => server.close(r));
    },
  };
}

/**
 * This server can run an agent and write files, so other web pages must not reach it. Checking Host stops
 * DNS rebinding. Checking Origin stops cross-site requests and the sandboxed preview frame, whose origin is "null".
 */
function isLocal(req: IncomingMessage): boolean {
  const host = req.headers.host ?? '';
  if (!/^(127\.0\.0\.1|localhost)(:\d+)?$/.test(host)) return false;
  return req.headers.origin === undefined || req.headers.origin === `http://${host}`;
}

function json(res: ServerResponse, status: number, value: unknown): void {
  if (res.headersSent) { res.end(); return; }
  res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(JSON.stringify(value));
}

async function body(req: IncomingMessage): Promise<any> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req as AsyncIterable<Buffer>) {
    size += chunk.length;
    if (size > MAX_BODY) throw new HttpError(413, 'That is too large. The limit is 25 MB.');
    chunks.push(chunk);
  }
  const text = Buffer.concat(chunks).toString();
  try { return text ? JSON.parse(text) : {}; } catch { throw new HttpError(400, 'The request is not valid JSON.'); }
}

/** Builds the studio front end the first time, and again when its source is newer. */
async function ensureStudio(log: (line: string) => void): Promise<void> {
  const newest = async (dir: string) => {
    const files = await readdir(dir, { recursive: true, withFileTypes: true }).catch(() => []);
    return Math.max(0, ...(await Promise.all(files.filter(f => f.isFile()).map(async f => (await stat(join(f.parentPath, f.name))).mtimeMs))));
  };
  const packages = fileURLToPath(new URL('../../../packages/', import.meta.url));
  const source = Math.max(await newest(join(studioDir, 'src')), await newest(join(packages, 'spec', 'src')));
  const built = await stat(join(studioDir, 'dist', 'index.html')).then(s => s.mtimeMs, () => 0);
  if (built > source) return;
  log('Building the studio (only when it changed)');
  const vite = fileURLToPath(new URL('../../../node_modules/vite/bin/vite.js', import.meta.url));
  await promisify(execFile)(process.execPath, [vite, 'build'], { cwd: studioDir, windowsHide: true });
}
