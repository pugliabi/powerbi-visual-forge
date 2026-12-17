/** Everything you can do to one visual. The command line and the studio both call this. */
import { randomUUID } from 'node:crypto';
import { basename, resolve } from 'node:path';
import { loadAgent, runTask, type Agent, type Candidate, type Move, type Reply, type Step, type Task, type TaskResult } from '@visual-forge/agent-bridge';
import { BuildError, buildVisual, bundleRegions, lintRegion, PbivizCliPackager, validateAll, type ForgeFile, type Log, type Packager } from '@visual-forge/builder';
import { generateRows, rowsFromCsv } from '@visual-forge/dummy-data';
import { snapshot } from '@visual-forge/fake-host/snapshot';
import { parseFields, relaxUnusedFields, sketchToSpec, starterSpec, toId, type Field, type Issue, type LayoutSpec, type Region, type Row, type Sketch } from '@visual-forge/spec';
import { LocalFolderStore, readProject, toJson, type ProjectStore } from '@visual-forge/store';
import { generateTestProject, openInDesktop, PROJECT, publishTest, type FileMap, type Published } from '@visual-forge/test-publisher';

export const DEFAULT_FIELDS = 'Date:date,Value:number,Series:text?';

/** A folder-safe version of a visual's name. */
export const folderName = (name: string) => name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'visual';

const IGNORE = '.forge/\ndist/\ntest/\n';
const DRAFT = '.forge/draft.json';
export interface Draft {
  fields?: Field[];
  /** The layout's fields, as text, when `fields` was typed. Once those change, `fields` is out of date. */
  fieldsFrom?: string;
  shapes?: Sketch['shapes'];
  screen?: Step;
}

function newForgeFile(displayName: string, options: { author?: string; email?: string } = {}): ForgeFile {
  const name = folderName(displayName);
  return {
    // The GUID is fixed for life. Power BI uses it to tell visuals apart.
    formatVersion: 1, name, displayName, guid: `${toId(name)}${randomUUID().replaceAll('-', '').toUpperCase()}`, version: '1.0.0.0', description: '', supportUrl: 'https://example.com/support',
    author: { name: options.author ?? 'Visual Forge', email: options.email ?? 'noreply@example.com' },
  };
}

export class Forge {
  readonly store: ProjectStore;
  readonly packager: Packager;
  constructor(store: ProjectStore, packager: Packager = new PbivizCliPackager()) { this.store = store; this.packager = packager; }

  static async open(dir: string, packager?: Packager): Promise<Forge> {
    const forge = new Forge(new LocalFolderStore(dir), packager);
    if (!(await forge.store.readText('forge.json'))) {
      throw new Error(`${resolve(dir)} is not a Visual Forge project. Create one with: visual-forge new <name>${(await readProject(resolve(dir))) ? `. It does hold a layout, and this makes it a project: visual-forge studio "${dir}"` : ''}`);
    }
    return forge;
  }

  static async create(dir: string, options: { name?: string; fields?: string | Field[]; author?: string; email?: string } = {}, packager?: Packager): Promise<Forge> {
    const store = new LocalFolderStore(dir);
    if (await store.readText('forge.json')) throw new Error(`${resolve(dir)} already holds a Visual Forge project.`);
    const displayName = (options.name ?? basename(resolve(dir))).trim();
    const fields = typeof options.fields === 'object' ? options.fields : parseFields(options.fields || DEFAULT_FIELDS);
    const forgeFile = newForgeFile(displayName, options);
    const spec = starterSpec(displayName, fields);
    const problems = await validateAll(spec, {});
    if (problems.length) throw new Error(problems.map(p => p.message).join('; '));
    await store.write('forge.json', toJson(forgeFile));
    await store.write('.gitignore', IGNORE);
    await store.saveSpec(spec);
    return new Forge(store, packager);
  }

  /**
   * Opens whatever work is in a folder so it can go on. A layout on its own becomes a project, and a missing or broken
   * layout comes back from the history. `note` says what was repaired.
   */
  static async resume(dir: string, packager?: Packager): Promise<{ forge: Forge; note?: string }> {
    const found = await readProject(resolve(dir));
    if (!found) throw new Error(`There is no visual in ${resolve(dir)}. A visual is a folder with forge.json or spec.json in it.`);
    const forge = new Forge(new LocalFolderStore(dir), packager);
    const { store } = forge;
    const notes: string[] = [];
    if (!(await store.readText('forge.json'))) {
      await store.write('forge.json', toJson(newForgeFile(found.displayName)));
      if (!(await store.readText('.gitignore'))) await store.write('.gitignore', IGNORE);
      notes.push('This folder held only a layout, so it was made into a project.');
    }
    const usable = async (text: string | undefined) => {
      try {
        const spec = JSON.parse(text!) as LayoutSpec;
        return (await forge.validate(spec)).some(i => i.gate === 'schema') ? undefined : spec;
      } catch { return undefined; }
    };
    const text = await store.readText('spec.json');
    const current = await usable(text);
    if (!current) {
      let last: LayoutSpec | undefined;
      for (const path of (await store.list('history')).sort().reverse()) if ((last = await usable(await store.readText(path)))) break;
      if (text?.trim()) await store.write('spec.broken.json', text);
      await store.saveSpec(last ?? starterSpec(found.displayName, parseFields(DEFAULT_FIELDS)));
      notes.push(text?.trim() ? 'The layout could not be read. It is kept as spec.broken.json.' : 'The layout was missing.',
        last ? 'The last good version is back.' : 'There was no earlier version, so this is a new start.');
    } else if (!(await store.history()).versions) await store.saveSpec(current);
    return { forge, note: notes.join(' ') || undefined };
  }

  /** What is on screen but not in the layout yet: the sketch, the field list and the screen itself. */
  async draft(): Promise<Draft | undefined> {
    try { return (JSON.parse((await this.store.readText(DRAFT)) ?? 'null') as Draft | null) ?? undefined; } catch { return undefined; }
  }
  saveDraft(draft: Draft): Promise<void> { return this.store.write(DRAFT, toJson(draft)); }

  async info(): Promise<ForgeFile> {
    const text = await this.store.readText('forge.json');
    if (!text) throw new Error('forge.json is missing.');
    return JSON.parse(text) as ForgeFile;
  }

  async spec(): Promise<LayoutSpec> {
    let spec: LayoutSpec | undefined;
    try { spec = await this.store.readSpec(); } catch (e) { throw new BuildError('schema', `spec.json is not valid JSON: ${(e as Error).message}`); }
    if (!spec) throw new BuildError('schema', 'spec.json is missing.');
    return spec;
  }

  /** Region sources by module path. */
  async regions(): Promise<Record<string, string>> {
    const out: Record<string, string> = {};
    for (const path of await this.store.list('regions')) if (path.endsWith('.ts')) out[path] = (await this.store.readText(path))!;
    return out;
  }

  /** The region modules as one browser script. Modules that fail the lint are left out, so they never run. */
  async regionScript(): Promise<string> {
    const sources = await this.regions();
    for (const [path, source] of Object.entries(sources)) {
      if ((await lintRegion(path, source)).length) delete sources[path];
    }
    return bundleRegions(sources, 'iife');
  }

  async validate(spec?: unknown): Promise<Issue[]> {
    try { return await validateAll(spec ?? (await this.spec()), await this.regions()); } catch (e) {
      if (e instanceof BuildError) return [{ gate: 'schema', path: '/', message: e.message }];
      throw e;
    }
  }

  /** Sample rows: data/sample.csv when there is one, otherwise seeded dummy data. */
  async rows(spec: LayoutSpec, seed?: number): Promise<{ rows: Row[]; source: 'csv' | 'dummy'; warning?: string }> {
    const csv = await this.store.readText('data/sample.csv');
    if (csv) {
      try { return { rows: rowsFromCsv(csv, spec.fields), source: 'csv' }; } catch (e) {
        return { rows: generateRows(spec.fields, { seed }), source: 'dummy', warning: `data/sample.csv was not used. ${(e as Error).message}` };
      }
    }
    return { rows: generateRows(spec.fields, { seed }), source: 'dummy' };
  }

  /** Saves an accepted version. Rejects an invalid one with its issues. */
  async save(spec: LayoutSpec): Promise<Issue[]> {
    const issues = await this.validate(spec);
    if (!issues.length) await this.store.saveSpec(spec);
    return issues;
  }

  /** Replaces the field list and keeps whatever still fits. */
  async setFields(fields: Field[]): Promise<LayoutSpec> {
    const old = await this.spec();
    const kept = relaxUnusedFields({ ...old, fields });
    const next = (await this.validate(kept)).length ? starterSpec(old.name, fields) : kept;
    const issues = await this.save(next);
    if (issues.length) throw new Error(issues.map(i => i.message).join('; '));
    return next;
  }

  async build(log: Log = () => {}): Promise<{ path: string; bytes: number; seconds: number }> {
    const [spec, forge, regions] = [await this.spec(), await this.info(), await this.regions()];
    const result = await buildVisual(spec, forge, regions, this.packager, log);
    const path = `dist/${forge.name}.pbiviz`;
    await this.store.write(path, result.pbiviz);
    await this.store.write(SLOT, result.slot);
    return { path, bytes: result.pbiviz.length, seconds: result.seconds };
  }

  // ---- Agent ------------------------------------------------------------------------------------

  agent(): Promise<Agent | undefined> { return loadAgent(p => this.store.readText(p)); }

  private async task(task: Task, log: Log): Promise<TaskResult> {
    const agent = await this.agent();
    if (!agent) throw new Error(NO_AGENT);
    return runTask(this.store, agent, task, { log, validate: validateAll });
  }

  async propose(input: ProposeInput, log: Log = () => {}): Promise<TaskResult> {
    if (!input.description?.trim() && !input.image && !input.sketch) throw new Error('Give a description, an image or a sketch.');
    if (input.description) await this.store.write('inputs/description.txt', input.description);
    if (input.image) await this.store.write(`inputs/upload${/\.[A-Za-z]+$/.exec(input.image.name)?.[0] ?? '.png'}`, input.image.bytes);
    if (input.sketch) await this.store.write('inputs/sketch.json', toJson(input.sketch));
    return this.task({ kind: 'propose', ...input, fields: input.fields ?? (await this.spec()).fields }, log);
  }

  /** The conversation in the Ask panel, oldest first. */
  async chat(): Promise<ChatEntry[]> {
    try { return JSON.parse((await this.store.readText(CHAT)) ?? '[]') as ChatEntry[]; } catch { return []; }
  }
  clearChat(): Promise<void> { return this.store.remove(CHAT); }

  /** One message to the assistant. It answers, asks back, changes the layout or writes proposals. */
  async ask(input: AskInput, log: Log = () => {}, extra: { look?: Uint8Array; moves?: Move[] } = {}): Promise<TaskResult> {
    const message = input.message?.trim() || (input.image ? 'Make a visual like this picture.' : input.sketch ? 'Make a visual from my sketch.' : '');
    if (!message) throw new Error('Type a message, or add a picture.');
    const [spec, chat] = [await this.spec(), await this.chat()];
    const recent = chat.slice(-TURNS);

    let image = input.image;
    let picture: string | undefined;
    if (image) {
      picture = `inputs/upload${/\.[A-Za-z]+$/.exec(image.name)?.[0] ?? '.png'}`;
      await this.store.write(picture, image.bytes);
    } else {
      // An answer to "which part of the picture?" still needs the picture.
      const path = recent.findLast(c => c.picture)?.picture;
      const bytes = path && (await this.store.readBytes(path));
      if (bytes) image = { name: path, bytes };
    }
    const result = await this.task({
      kind: 'ask', step: input.step, message, image, sketch: input.sketch, error: input.error?.slice(-8000),
      turns: recent.map(({ role, text }) => ({ role, text })), fields: input.fields ?? spec.fields, region: spec.regions.find(r => r.id === input.regionId),
      issues: await this.validate(spec), candidates: (await this.candidates()).map(c => c.spec), ...extra,
    }, log);
    if (!result.ok) return result;

    if (result.spec) { await this.store.saveSpec(result.spec); await this.settle(); }
    const did = result.spec ? 'changed' : result.candidates.length ? 'proposed' : undefined;
    await this.remember(
      { role: 'user', text: message, ...(picture ? { picture } : {}) },
      { role: 'agent', ...result.reply!, ...(did ? { did } : {}), ...(result.spec ? { version: (await this.store.history()).versions } : {}) },
    );
    return result;
  }

  /**
   * What the user moved, resized or added by hand since the layout was last made for them: by the agent, from a proposal or
   * from the sketch. Follows the undo steps, so undoing an agent's change brings the earlier moves back.
   */
  async moves(): Promise<{ moved: Move[]; added: string[] }> {
    const trail = await this.store.trail();
    const settled = new Set(await this.settled());
    const now = await this.spec();
    const from = trail.findLast(n => settled.has(n));
    let old = from === undefined ? undefined : await this.store.version(from);
    if (!old) {
      // Nobody noted where this layout came from: it is older than that, or an agent wrote it from a chat.
      // It then starts at the first version with the same things in it.
      const things = (s: LayoutSpec) => s.regions.map(r => `${r.id}:${r.type}`).sort().join();
      for (const n of trail.toReversed()) {
        const spec = await this.store.version(n);
        if (!spec || things(spec) !== things(now)) break;
        old = spec;
      }
    }
    if (!old) return { moved: [], added: [] };
    const moved = now.regions.flatMap((r): Move[] => {
      const was = old.regions.find(o => o.id === r.id)?.box;
      const far = was && (['x', 'y', 'w', 'h'] as const).some(k => Math.abs(was[k] - r.box[k]) > 0.005);
      return far ? [{ id: r.id, what: nameOf(r), from: was, to: r.box }] : [];
    });
    return { moved, added: now.regions.filter(r => !old.regions.some(o => o.id === r.id)).map(nameOf) };
  }
  private async settled(): Promise<number[]> {
    try { return JSON.parse((await this.store.readText(SETTLED)) ?? '[]') as number[]; } catch { return []; }
  }
  /** Marks the current version as made for the user. Moves count from here. */
  private async settle(): Promise<void> {
    const now = (await this.store.trail()).at(-1);
    if (now !== undefined) await this.store.write(SETTLED, JSON.stringify([...new Set([...(await this.settled()), now])]));
  }

  /** Has the agent finish the layout from what the user arranged. It keeps moved things where they were put. */
  async refineMoves(log: Log = () => {}): Promise<TaskResult> {
    if (!(await this.agent())) throw new Error(NO_AGENT);
    const { moved, added } = await this.moves();
    if (!moved.length && !added.length) throw new Error('Move or resize something first. The assistant refines the layout from that.');
    const message = `${FROM_MOVES}${added.length ? ` I also added ${added.join(', ')}.` : ''}`;
    return this.ask({ message, step: 'refine' }, log, { moves: moved, look: await this.look(log) });
  }

  /** Has the agent think of a few questions about this visual. The answers go back through `ask`. */
  async questions(log: Log = () => {}): Promise<TaskResult> {
    if (!(await this.agent())) throw new Error(NO_AGENT);
    const result = await this.task({ kind: 'questions', look: await this.look(log), moves: (await this.moves()).moved }, log);
    if (result.ok) await this.remember({ role: 'user', text: QUESTIONS }, { role: 'agent', ...result.reply! });
    return result;
  }

  /** The picture when there can be one. Refining also works without. */
  private async look(log: Log): Promise<Uint8Array | undefined> {
    log('Taking a picture of the visual');
    return this.picture().catch(e => { log(`Going on without a picture. ${(e as Error).message.split('\n')[0]}`); return undefined; });
  }

  /** A picture of the visual in four views. Needs no agent. */
  async picture(): Promise<Uint8Array> {
    const [spec, issues] = [await this.spec(), await this.validate()];
    if (issues.length) throw new Error(`The layout has a problem, so there is nothing to look at yet. ${issues[0]!.path}: ${issues[0]!.message}`);
    return snapshot({ spec, rows: (await this.rows(spec)).rows, regionScript: await this.regionScript() });
  }

  /** Has the agent look at a picture of the visual and say what to fix. It changes nothing. */
  async review(log: Log = () => {}): Promise<TaskResult> {
    if (!(await this.agent())) throw new Error(NO_AGENT);
    log('Taking a picture of the visual');
    const result = await this.task({ kind: 'review', picture: await this.picture() }, log);
    if (result.ok) await this.remember({ role: 'user', text: REVIEW }, { role: 'agent', ...result.reply! });
    return result;
  }

  private async remember(...entries: ChatEntry[]): Promise<void> {
    await this.store.write(CHAT, toJson([...(await this.chat()), ...entries].slice(-100)));
  }

  async candidates(): Promise<Candidate[]> {
    const out: Candidate[] = [];
    for (const path of await this.store.list('candidates')) {
      try {
        const spec = JSON.parse((await this.store.readText(path))!) as LayoutSpec;
        if (!(await this.validate(spec)).length) out.push({ path, spec });
      } catch { /* a half-written or hand-edited file is not a candidate */ }
    }
    return out;
  }

  async accept(path: string): Promise<LayoutSpec> {
    const found = (await this.candidates()).find(c => c.path === path);
    if (!found) throw new Error(`There is no valid proposal at ${path}.`);
    const { rationale: _, ...spec } = found.spec;
    await this.save(spec);
    await this.settle();
    return spec;
  }

  /** The layout straight from a sketch, with no AI. */
  async fromSketch(sketch: Sketch, fields?: Field[]): Promise<LayoutSpec> {
    if (!sketch.shapes.length) throw new Error('The sketch is empty.');
    const old = await this.spec();
    await this.store.write('inputs/sketch.json', toJson(sketch));
    const spec = sketchToSpec(sketch, fields ?? old.fields, old.name);
    const issues = await this.save(spec);
    if (issues.length) throw new Error(issues.map(i => i.message).join('; '));
    await this.settle();
    return spec;
  }

  async revise(instruction: string, log: Log = () => {}): Promise<TaskResult> {
    if (!instruction.trim()) throw new Error('Say what to change.');
    const result = await this.task({ kind: 'revise', instruction }, log);
    if (result.spec) { await this.store.saveSpec(result.spec); await this.settle(); }
    return result;
  }

  async customRegion(regionId: string, instruction: string, log: Log = () => {}): Promise<TaskResult> {
    if (!instruction.trim()) throw new Error('Say what the region should draw.');
    const region = (await this.spec()).regions.find(r => r.id === regionId);
    if (!region) throw new Error(`There is no region "${regionId}".`);
    const module = region.type === 'custom' ? region.module : `regions/${regionId}.ts`;
    const result = await this.task({ kind: 'custom-region', regionId, instruction, module }, log);
    if (result.spec) { await this.store.saveSpec(result.spec); await this.settle(); }
    return result;
  }

  // ---- Test in a real report --------------------------------------------------------------------

  /** Builds, then writes the test project to test/. */
  async testProject(log: Log = () => {}): Promise<FileMap> {
    await this.build(log);
    const spec = await this.spec();
    log('Writing the test project');
    const files = await generateTestProject({ spec, rows: (await this.rows(spec)).rows, slotPackage: (await this.store.readBytes(SLOT))! });
    try { await this.store.remove('test'); } catch {
      throw new Error('The test project is open in Power BI Desktop. Close that window and try again.');
    }
    for (const [path, content] of Object.entries(files)) await this.store.write(`test/${path}`, content);
    return files;
  }

  async testDesktop(log: Log = () => {}, open = true): Promise<TestResult> {
    await this.testProject(log);
    const project = this.store.localPath(`test/${PROJECT}.pbip`);
    if (open) { log('Opening Power BI Desktop. Press "Refresh now" when it asks.'); openInDesktop(project); }
    return { path: 'desktop', project };
  }

  /** Publishes to a workspace. When the service refuses, opens Desktop instead and says why. */
  async testService(workspaceId: string, log: Log = () => {}): Promise<TestResult> {
    const files = await this.testProject(log);
    try {
      const published = await publishTest(files, { workspaceId, name: `Visual Forge test - ${(await this.info()).displayName}`, log });
      return { path: 'service', published };
    } catch (e) {
      const note = `The service test failed, so this falls back to Desktop. ${(e as Error).message}`;
      log(note);
      const project = this.store.localPath(`test/${PROJECT}.pbip`);
      try { openInDesktop(project); } catch (d) { throw new Error(`${note} ${(d as Error).message}`); }
      return { path: 'desktop', project, note };
    }
  }
}

export interface ProposeInput { fields?: Field[]; description?: string; image?: { name: string; bytes: Uint8Array }; sketch?: Sketch }
export type TestResult = { path: 'desktop'; project: string; note?: string } | { path: 'service'; published: Published };
export const NO_AGENT = 'No agent is set up. Choose one in Settings, or run: visual-forge agent claude-code (or codex, or copilot).';
export interface AskInput { message?: string; step: Step; regionId?: string; error?: string; fields?: Field[]; image?: { name: string; bytes: Uint8Array }; sketch?: Sketch }
export interface ChatEntry extends Reply {
  role: 'user' | 'agent';
  /** A picture the user sent with it, as a path in the project. */
  picture?: string;
  did?: 'changed' | 'proposed';
  /** How many versions there were after the change. While that is still so, undo takes back exactly this. */
  version?: number;
}
export const REVIEW = 'Check how it looks';
export const FROM_MOVES = 'Refine the layout from what I moved.';
export const QUESTIONS = 'Refine it with questions';
const SETTLED = '.forge/settled.json';

/** What a person would call a region. */
function nameOf(r: Region): string {
  if (r.type === 'text') return `the text "${r.text.replace(/\{\{(field|setting):([^}]*)\}\}/g, '$2').slice(0, 40)}"`;
  if (r.type === 'chart') return r.chart ? `the ${{ point: 'scatter', arc: 'donut' }[r.chart.mark as string] ?? r.chart.mark} chart` : 'the chart';
  return { kpi: 'the big number', shape: 'the shape', custom: 'the custom drawing' }[r.type];
}
const CHAT = '.forge/chat.json';
/** How many earlier messages the agent sees. */
const TURNS = 12;
export const SLOT = '.forge/slot.pbiviz';

