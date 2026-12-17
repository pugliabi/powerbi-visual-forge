#!/usr/bin/env node
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { basename, dirname, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { agentStatus, BuildError, checkAgent, defaultLibrary, doctor, folderName, Forge, homeSettings, recents, saveSettings, startServer, STEPS, toAgent, type SignIn } from '@visual-forge/server';

const HELP = `Power BI Visual Forge

  visual-forge app [folder]                  Open the studio on all your visuals. Default: "Visual Forge" in your home folder
  visual-forge studio [dir]                  Open the studio. Creates a project if the folder is empty or new
  visual-forge recent                        List the visuals worked on lately, wherever they are
  visual-forge new <name> [--fields "Date:date,Value:number"]
                                             Create a project. Types: date, text, number. Add ? for optional.
                                             --author and --email go into the visual
  visual-forge propose --describe "<text>" | --image <file> | --sketch <file>
                                             Ask your agent for two or three layouts
  visual-forge accept <n>                    Make proposal n the current layout
  visual-forge revise "<instruction>"        Ask your agent to change the layout
  visual-forge ask "<message>" [--step start|candidates|refine|build] [--image <file>]
                                             Talk to the assistant. It answers, asks back, or changes the layout
  visual-forge picture [file.png]            Save a picture of the visual in four views. Needs no agent
  visual-forge refine                        Ask your agent to finish the layout from what you moved by hand
  visual-forge questions                     Ask your agent which questions would improve the visual. Answer with ask
  visual-forge review                        Ask your agent to look at that picture and say what to fix
  visual-forge region <id> "<instruction>"   Ask your agent to write a custom D3 region
  visual-forge validate                      Check spec.json and the custom regions
  visual-forge build                         Package dist/<name>.pbiviz
  visual-forge test --desktop                Open a real report with the visual in Power BI Desktop
  visual-forge test --service --workspace <id>
                                             Publish that report to a Fabric workspace
  visual-forge agent [claude-code|codex|copilot|none] [--sign-in subscription|api-key] [--model <name>] [--check]
                                             Choose the agent for the AI steps, or show what is there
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
/** Failing to note a project is no reason to fail the command. */
const remember = (path: string) => recents().add(path).catch(() => {});
/** Every project the command line touches shows up under Recent in the app. */
async function open(): Promise<Forge> {
  const forge = await Forge.open(o.dir ?? '.');
  await remember(forge.store.localPath());
  return forge;
}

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
        'sign-in': { type: 'string' }, model: { type: 'string' }, check: { type: 'boolean' }, step: { type: 'string' },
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
    const dir = o.dir ?? (folderName(name));
    const forge = await Forge.create(dir, { name, fields: o.fields, author: o.author, email: o.email });
    const path = forge.store.localPath();
    await remember(path);
    done({ ok: true, dir: path, forge: await forge.info() }, `Created ${path}\nNext: visual-forge studio "${dir}"`);
  },

  /** What the Start menu runs. It has no console, so it ends with its window and shows a failed start in Notepad. */
  async app() {
    const library = resolve(rest[0] ?? o.dir ?? defaultLibrary());
    await mkdir(library, { recursive: true });
    const { url } = await startServer(undefined, { port: Number(o.port ?? 0), log: say, library, onIdle: () => process.exit() }).catch(async e => {
      if (o.open && process.platform === 'win32') {
        const log = join(library, 'visual-forge-error.txt');
        await writeFile(log, `Visual Forge could not start.\r\n\r\n${(e as Error).stack}\r\n`);
        spawn('notepad.exe', [log], { detached: true, stdio: 'ignore' }).unref();
      }
      throw e;
    });
    done({ ok: true, url, library }, `Visual Forge: ${url}\nIt stops when you close the window.`);
    if (o.open) openWindow(url);
  },

  async studio() {
    const dir = rest[0] ?? o.dir ?? '.';
    const files = await readdir(dir).catch(() => [] as string[]);
    if (!files.includes('forge.json') && !files.includes('spec.json')) {
      if (files.some(f => !f.startsWith('.'))) {
        throw new Error(`${resolve(dir)} has other files in it and is not a Visual Forge project. Give a new folder name: visual-forge studio my-visual`);
      }
      const name = basename(resolve(dir)).replace(/[-_]+/g, ' ').replace(/^./, c => c.toUpperCase());
      await Forge.create(dir, { name, fields: o.fields, author: o.author, email: o.email });
      say(`Created a new project in ${resolve(dir)}`);
    }
    const { forge, note } = await Forge.resume(dir);
    if (note) say(note);
    await remember(forge.store.localPath());
    const { url } = await startServer(forge, { port: Number(o.port ?? 0), log: say, library: defaultLibrary() });
    done({ ok: true, url }, `Studio: ${url}\nPress Ctrl+C to stop.`);
    if (o.open) openBrowser(url);
  },

  async recent() {
    const visuals = await recents().list(defaultLibrary());
    done({ ok: true, visuals }, visuals.map(v => `${v.changed.slice(0, 10)}  ${v.displayName}\n            ${v.path}`).join('\n') || 'Nothing yet. Start with: visual-forge new <name>');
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

  async ask() {
    const step = STEPS.find(s => s === (o.step ?? 'refine'));
    if (!step) throw new Error(`Unknown step "${o.step}". Use ${STEPS.join(', ')}.`);
    const image = o.image ? { name: basename(o.image), bytes: new Uint8Array(await readFile(o.image)) } : undefined;
    const r = await (await open()).ask({ message: rest[0], step, image }, say);
    if (!r.ok) throw new Error(r.error);
    const { text, choices } = r.reply!;
    const did = r.spec ? '\n\nChanged spec.json.' : r.candidates.length ? `\n\n${r.candidates.map((c, i) => `${i + 1}. ${c.spec.name}: ${c.spec.rationale}`).join('\n')}\nPick one with: visual-forge accept <n>` : '';
    done(r, `${text}${choices ? `\n${choices.map(c => `  - ${c}`).join('\n')}` : ''}${did}`);
  },

  async picture() {
    const file = resolve(rest[0] ?? join(o.dir ?? '.', '.forge', 'picture.png'));
    const bytes = await (await open()).picture();
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, bytes);
    done({ ok: true, file }, `Saved ${file}`);
  },

  async review() {
    const r = await (await open()).review(say);
    if (!r.ok) throw new Error(r.error);
    done(r, r.reply!.text);
  },

  async refine() {
    const r = await (await open()).refineMoves(say);
    if (!r.ok) throw new Error(r.error);
    done(r, r.reply!.text);
  },

  async questions() {
    const r = await (await open()).questions(say);
    if (!r.ok) throw new Error(r.error);
    done(r, [r.reply!.text, ...(r.reply!.questions ?? []).map((q, i) => `\n${i + 1}. ${q.question}\n${q.choices.map(c => `   - ${c}`).join('\n')}`)].join('\n'));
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

  async agent() {
    if (rest[0]) await saveSettings({ preset: rest[0], signIn: (o['sign-in'] ?? 'subscription') as SignIn, model: o.model });
    const settings = await homeSettings();
    const current = settings.preset ?? (settings.command ? 'your own command' : 'none');
    if (o.check && current === 'none') throw new Error('No agent is set up. Choose one first, such as: visual-forge agent claude-code --check');
    if (o.check) {
      say(`Checking ${current} with a small task`);
      const problem = await checkAgent(toAgent(settings));
      if (problem) throw new Error(problem);
    }
    const agents = await agentStatus();
    const line = (a: typeof agents[number]) => `${a.id === current ? '*' : ' '} ${a.id}: ${!a.version ? 'not installed'
      : `${a.signedIn === undefined ? `sign-in unknown` : a.signedIn ? `signed in to your ${a.account}${a.plan ? ` (${a.plan})` : ''}` : `not signed in. Run: ${a.login}`}${a.keySet ? `. ${a.key} is set too` : ''}`}`;
    done({ ok: true, preset: current, signIn: settings.signIn ?? 'subscription', model: settings.model, agents },
      `Using: ${current}${settings.preset && current !== 'none' ? ` with the ${settings.signIn ?? 'subscription'} sign-in${settings.model ? ` and ${settings.model}` : ''}` : ''}${o.check ? '. It works.' : ''}\n${agents.map(line).join('\n')}`);
  },

  async doctor() {
    const forge = await open().catch(() => undefined);
    const checks = await doctor(forge && (p => forge.store.readText(p)));
    const mark = { ok: 'ok     ', missing: 'MISSING', info: 'note   ' };
    done({ ok: checks.every(c => c.status !== 'missing'), checks }, checks.map(c => `${mark[c.status]}  ${c.name}: ${c.detail}`).join('\n'));
    if (checks.some(c => c.status === 'missing')) process.exitCode = 1;
  },
};

/** Edge can show a page as a window of its own. Elsewhere it is a normal tab. */
function openWindow(url: string): void {
  const edge = [process.env['ProgramFiles(x86)'], process.env.ProgramFiles]
    .map(dir => dir && join(dir, 'Microsoft', 'Edge', 'Application', 'msedge.exe')).find(p => p && existsSync(p));
  if (!edge) return openBrowser(url);
  spawn(edge, [`--app=${url}`], { detached: true, stdio: 'ignore' }).on('error', () => openBrowser(url)).unref();
}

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
