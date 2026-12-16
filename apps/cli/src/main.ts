#!/usr/bin/env node
import { spawn } from 'node:child_process';
import { readdir, readFile } from 'node:fs/promises';
import { basename, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { BuildError, doctor, Forge, startServer } from '@visual-forge/server';

const HELP = `Power BI Visual Forge

  visual-forge studio [dir]                  Open the studio. Creates a project if the folder is empty or new
  visual-forge new <name> [--fields "Date:date,Value:number"]
                                             Create a project. Types: date, text, number. Add ? for optional
  visual-forge propose --describe "<text>" | --image <file> | --sketch <file>
                                             Ask your agent for two or three layouts
  visual-forge accept <n>                    Make proposal n the current layout
  visual-forge revise "<instruction>"        Ask your agent to change the layout
  visual-forge region <id> "<instruction>"   Ask your agent to write a custom D3 region
  visual-forge validate                      Check spec.json and the custom regions
  visual-forge build                         Package dist/<name>.pbiviz
  visual-forge test --desktop                Open a real report with the visual in Power BI Desktop
  visual-forge test --service --workspace <id>
                                             Publish that report to a Fabric workspace
  visual-forge doctor                        Check what is installed and signed in

  --dir <folder>   Work on another project than the current folder
  --json           Print the result as JSON
  --no-open        Do not open a browser or Desktop
  --port <n>       Port for the studio
`;

const { values: o, positionals } = parse();
const [command, ...rest] = positionals;
const say = (line: string) => { if (o.json) process.stderr.write(line + '\n'); else console.log(line); };
const done = (result: unknown, text: string) => console.log(o.json ? JSON.stringify(result, null, 2) : text);
const open = () => Forge.open(o.dir ?? '.');

function parse() {
  try {
    return parseArgs({
      allowPositionals: true,
      allowNegative: true,
      options: {
        json: { type: 'boolean' }, dir: { type: 'string' }, help: { type: 'boolean', short: 'h' },
        fields: { type: 'string' }, author: { type: 'string' }, email: { type: 'string' },
        describe: { type: 'string' }, image: { type: 'string' }, sketch: { type: 'string' },
        desktop: { type: 'boolean' }, service: { type: 'boolean' }, workspace: { type: 'string' },
        open: { type: 'boolean', default: true }, port: { type: 'string' },
      },
    });
  } catch (e) {
    console.error(`${(e as Error).message}\n\n${HELP}`);
    process.exit(2);
  }
}

function need(value: string | undefined, what: string): string {
  if (!value?.trim()) throw new Error(`${what}. See visual-forge --help.`);
  return value;
}

const commands: Record<string, () => Promise<void>> = {
  async new() {
    const name = need(rest[0], 'Give the visual a name');
    const dir = o.dir ?? (name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'visual');
    const forge = await Forge.create(dir, { name, fields: o.fields, author: o.author, email: o.email });
    const path = forge.store.localPath();
    done({ ok: true, dir: path, forge: await forge.info() }, `Created ${path}\nNext: visual-forge studio "${dir}"`);
  },

  async studio() {
    const dir = rest[0] ?? o.dir ?? '.';
    const files = await readdir(dir).catch(() => [] as string[]);
    if (!files.includes('forge.json')) {
      if (files.some(f => !f.startsWith('.'))) {
        throw new Error(`${resolve(dir)} has other files in it and is not a Visual Forge project. Give a new folder name: visual-forge studio my-visual`);
      }
      const name = basename(resolve(dir)).replace(/[-_]+/g, ' ').replace(/^./, c => c.toUpperCase());
      await Forge.create(dir, { name, fields: o.fields, author: o.author, email: o.email });
      say(`Created a new project in ${resolve(dir)}`);
    }
    const { url } = await startServer(await Forge.open(dir), { port: Number(o.port ?? 0), log: say });
    done({ ok: true, url }, `Studio: ${url}\nPress Ctrl+C to stop.`);
    if (o.open) openBrowser(url);
  },

  async propose() {
    const forge = await open();
    const sketch = o.sketch ? JSON.parse(await readFile(o.sketch, 'utf8')) : undefined;
    const image = o.image ? { name: basename(o.image), bytes: new Uint8Array(await readFile(o.image)) } : undefined;
    // A sketch on its own needs no agent. It already is the layout.
    if (sketch && !o.describe && !image && !(await forge.agent())) {
      const spec = await forge.fromSketch(sketch);
      return done({ ok: true, spec }, 'No agent is set up, so the sketch became the layout as it is.');
    }
    const r = await forge.propose({ description: o.describe, image, sketch }, say);
    if (!r.ok) throw new Error(r.error);
    done(r, `${r.candidates.map((c, i) => `${i + 1}. ${c.spec.name}: ${c.spec.rationale}`).join('\n')}\nPick one with: visual-forge accept <n>`);
  },

  async accept() {
    const forge = await open();
    const list = await forge.candidates();
    const pick = list[Number(need(rest[0], 'Say which proposal')) - 1];
    if (!pick) throw new Error(`There is no proposal ${rest[0]}. There are ${list.length}.`);
    const spec = await forge.accept(pick.path);
    done({ ok: true, spec }, `"${spec.name}" is now the layout.`);
  },

  async revise() {
    const r = await (await open()).revise(need(rest[0], 'Say what to change'), say);
    if (!r.ok) throw new Error(r.error);
    done(r, 'Changed spec.json.');
  },

  async region() {
    const r = await (await open()).customRegion(need(rest[0], 'Give the region id'), need(rest[1], 'Say what it should draw'), say);
    if (!r.ok) throw new Error(r.error);
    done(r, 'Wrote the region and updated spec.json.');
  },

  async validate() {
    const issues = await (await open()).validate();
    done({ ok: !issues.length, issues }, issues.length ? issues.map(i => `[${i.gate}] ${i.path}: ${i.message}`).join('\n') : 'Valid.');
    if (issues.length) process.exitCode = 1;
  },

  async build() {
    const forge = await open();
    const r = await forge.build(say);
    const file = forge.store.localPath(r.path);
    done({ ok: true, ...r, file }, `Built ${file} (${Math.round(r.bytes / 1024)} KB, ${r.seconds.toFixed(1)} s)`);
  },

  async test() {
    if (!!o.desktop === !!o.service) throw new Error('Choose --desktop, or --service --workspace <id>.');
    const forge = await open();
    const r = o.service ? await forge.testService(need(o.workspace, 'Give --workspace <id>'), say) : await forge.testDesktop(say, o.open);
    if (r.path === 'desktop') return done({ ok: !r.note, ...r }, `Test project: ${r.project}`);
    const { embedToken: _, ...published } = r.published; // a token does not belong in a terminal or a log
    done({ ok: true, path: 'service', published }, `Published: ${published.webUrl}`);
    if (o.open) openBrowser(published.webUrl);
  },

  async doctor() {
    const forge = await open().catch(() => undefined);
    const checks = await doctor(forge && (p => forge.store.readText(p)));
    const mark = { ok: 'ok     ', missing: 'MISSING', info: 'note   ' };
    done({ ok: checks.every(c => c.status !== 'missing'), checks }, checks.map(c => `${mark[c.status]}  ${c.name}: ${c.detail}`).join('\n'));
    if (checks.some(c => c.status === 'missing')) process.exitCode = 1;
  },
};

function openBrowser(url: string): void {
  const [program, args] = process.platform === 'win32' ? ['rundll32', ['url.dll,FileProtocolHandler', url]]
    : process.platform === 'darwin' ? ['open', [url]] : ['xdg-open', [url]];
  spawn(program as string, args as string[], { detached: true, stdio: 'ignore' }).on('error', () => say(`Open ${url} in your browser.`)).unref();
}

if (o.help || !command) console.log(HELP);
else if (!Object.hasOwn(commands, command)) {
  console.error(`Unknown command "${command}".\n\n${HELP}`);
  process.exitCode = 2;
} else {
  try { await commands[command]!(); } catch (e) {
    const { message } = e as Error;
    const build = e instanceof BuildError ? e : undefined;
    if (o.json) console.log(JSON.stringify({ ok: false, error: message, ...(build ? { gate: build.gate, output: build.output } : {}) }, null, 2));
    else console.error(`${message}${build?.output ? `\n\n${build.output.trim().split('\n').slice(-30).join('\n')}` : ''}`);
    process.exitCode = 1;
  }
}
