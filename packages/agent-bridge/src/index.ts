/** Runs the user's own agent on a task folder and checks what comes back. The studio never calls a model. */
import { readdir, readFile } from 'node:fs/promises';
import { templateFrom, type ChartTemplate, type Field, type Issue, type LayoutSpec, type Sketch } from '@visual-forge/spec';
import { formatIssues } from '@visual-forge/spec/validate';
import type { Agent } from './config.ts';
import { askText, imageName, movedBack, movesText, questionsText, readReply, REPLY, reviewText, type AskTask, type Guide, type QuestionsTask, type Reply, type ReviewTask } from './ask.ts';
import { taskText } from './prompts.ts';
import { runAgent } from './run.ts';

export { STEPS, type AskTask, type Move, type Question, type Reply, type ReviewTask, type Step, type Turn } from './ask.ts';
export * from './config.ts';
export * from './status.ts';

/** The part of ProjectStore the bridge needs. */
export interface TaskFiles {
  readText(path: string): Promise<string | undefined>;
  write(path: string, content: string | Uint8Array): Promise<void>;
  remove(path: string): Promise<void>;
  list(dir: string): Promise<string[]>;
  localPath(path?: string): string;
}

export type Task =
  | { kind: 'propose'; fields: Field[]; description?: string; image?: { name: string; bytes: Uint8Array }; sketch?: Sketch }
  | { kind: 'revise'; instruction: string }
  | { kind: 'custom-region'; regionId: string; instruction: string; module: string }
  | AskTask
  | QuestionsTask
  | ReviewTask;

export interface Candidate { path: string; spec: LayoutSpec }
export interface TaskResult {
  ok: boolean;
  candidates: Candidate[];
  /** Set when the layout changed. */
  spec?: LayoutSpec;
  /** What the agent says, for `ask`. */
  reply?: Reply;
  attempts: number;
  warnings: string[];
  /** Why it failed, ready to show. */
  error?: string;
}

export interface TaskOptions {
  log?: (line: string) => void;
  validate(spec: unknown, regions: Record<string, string>): Promise<Issue[]>;
}

const repo = new URL('../../../', import.meta.url);

export async function runTask(files: TaskFiles, agent: Agent, task: Task, options: TaskOptions): Promise<TaskResult> {
  const log = options.log ?? (() => {});
  const id = `${new Date().toISOString().replace(/\D/g, '').slice(0, 14)}-${task.kind}`;
  const dir = `.forge/tasks/${id}`;
  const before = await snapshot(files);
  if (task.kind === 'propose' || task.kind === 'ask') await files.remove('candidates');
  await writeTask(files, dir, task);
  const allowed = (path: string) => outputs(task).some(re => re.test(path));

  const result: TaskResult = { ok: false, candidates: [], attempts: 0, warnings: [] };
  let problems = '';
  for (result.attempts = 1; result.attempts <= 2; result.attempts++) {
    const retry = result.attempts === 2;
    if (retry) {
      log('The answer did not pass the checks. Asking once more with the errors.');
      await files.write(`${dir}/errors.md`, `# Your last answer was rejected\n\nFix these and write the files again. Everything in task.md still applies.\n\n${problems}\n`);
    }
    const prompt = `Read ${dir}/task.md${retry ? ` and ${dir}/errors.md` : ''} and do exactly what it says.`;
    log(`Running ${agent.name}`);
    const run = await runAgent(agent, prompt, files.localPath(), log);
    if (run.timedOut || run.code !== 0) {
      result.error = run.timedOut
        ? `${agent.name} did not finish within ${Math.round(agent.timeoutMs / 60_000)} minutes.`
        : `The agent command failed (exit code ${run.code}).\n\nCommand: ${agent.command}\n\n${run.output.trim().slice(-3000)}\n\nSettings lets you change the agent, its sign-in and its model, and check that it works.`;
      break;
    }
    problems = await collect(files, dir, task, before, options, result);
    if (!problems) { result.ok = true; break; }
    result.error = `The agent's answer did not pass the checks:\n\n${problems}`;
  }
  result.attempts = Math.min(result.attempts, 2);
  // One bad proposal should not cost the user the good ones.
  if (!result.ok && result.candidates.length && (task.kind === 'propose' || result.reply)) {
    result.ok = true;
    result.warnings.push(`Some proposals were dropped. ${result.error}`);
  }
  if (result.ok) delete result.error;

  const stray = await settleStray(files, before, allowed);
  if (stray.length) result.warnings.push(`Ignored files the agent was not asked to write: ${stray.join(', ')}`);
  if (!result.ok) await restore(files, before, allowed);
  if (task.kind === 'ask') {
    // Proposals stay on screen until there are new ones. A module nothing uses would only confuse a later build.
    if (!result.candidates.length) await putBack(files, before, p => p.startsWith('candidates/'));
    const now = result.spec ?? (JSON.parse(before.get('spec.json') ?? '{"regions":[]}') as LayoutSpec);
    const used = new Set([now, ...result.candidates.map(c => c.spec)].flatMap(s => s.regions.map(r => (r.type === 'custom' ? r.module : ''))));
    for (const path of await files.list('regions')) if (!before.has(path) && !used.has(path)) await files.remove(path);
  }
  for (const w of result.warnings) log(w);
  return result;
}

const CANDIDATE = /^candidates\/[^/]+\.spec\.json$/;
const outputs = (task: Task): RegExp[] =>
  task.kind === 'review' || task.kind === 'questions' ? [/^forge-reply\.json$/] : task.kind === 'ask' ? [CANDIDATE, /^forge-reply\.json$/, /^spec\.json$/, /^regions\/[\w-]+\.ts$/] : task.kind === 'propose' ? [CANDIDATE] : task.kind === 'revise' ? [/^spec\.json$/] : [/^spec\.json$/, new RegExp(`^${task.module.replace(/[.]/g, '\\.')}$`)];

async function writeTask(files: TaskFiles, dir: string, task: Task): Promise<void> {
  if (task.kind === 'review') {
    const guides = await copyGuides(files, dir);
    await files.write(`${dir}/task.md`, reviewText(dir, guides.filter(g => g.names).map(g => g.file.slice('charts/'.length))));
    await files.write(`${dir}/picture.png`, task.picture);
    return;
  }
  if (task.kind === 'questions') {
    const guides = await copyGuides(files, dir);
    await files.write(`${dir}/task.md`, questionsText(task, dir, guides.filter(g => g.names).map(g => g.file.slice('charts/'.length))));
    if (task.look) await files.write(`${dir}/look.png`, task.look);
    if (task.moves.length) await files.write(`${dir}/moves.md`, movesText(task.moves));
    return;
  }
  if (task.kind !== 'ask') await files.write(`${dir}/task.md`, taskText(task, dir));
  if (task.kind === 'propose') {
    if (task.description) await files.write(`${dir}/description.txt`, task.description);
    if (task.image) await files.write(`${dir}/${imageName(task.image.name)}`, task.image.bytes);
    if (task.sketch) await files.write(`${dir}/sketch.json`, JSON.stringify(task.sketch, null, 2));
  } else if (task.kind === 'ask') {
    const guides = await copyGuides(files, dir);
    await files.write(`${dir}/task.md`, askText(task, dir, guides));
    await files.write(`${dir}/message.txt`, task.message);
    if (task.turns.length) await files.write(`${dir}/conversation.md`, task.turns.map(t => `## ${t.role === 'user' ? 'User' : 'You'}\n\n${t.text}\n`).join('\n'));
    if (task.error) await files.write(`${dir}/error.txt`, task.error);
    if (task.look) await files.write(`${dir}/look.png`, task.look);
    if (task.moves) await files.write(`${dir}/moves.md`, movesText(task.moves));
    if (task.issues.length) await files.write(`${dir}/issues.txt`, formatIssues(task.issues));
    if (task.image) await files.write(`${dir}/${imageName(task.image.name)}`, task.image.bytes);
    if (task.sketch) await files.write(`${dir}/sketch.json`, JSON.stringify(task.sketch, null, 2));
    for (const [i, c] of task.candidates.entries()) await files.write(`${dir}/current-candidates/${i + 1}.spec.json`, JSON.stringify(c, null, 2));
  } else await files.write(`${dir}/instruction.txt`, task.instruction);
  const copy = async (from: string, to: string) => files.write(`${dir}/${to}`, new Uint8Array(await readFile(new URL(from, repo))));
  await copy('packages/spec/layout-spec.v1.schema.json', 'layout-spec.v1.schema.json');
  await copy('skills/visual-forge/references/layout-spec.md', 'layout-spec.md');
  for (const name of await readdir(new URL('examples/', repo))) if (name.endsWith('.spec.json')) await copy(`examples/${name}`, `examples/${name}`);
  // Worked custom drawings, each with its layout and its module, to copy from when a chart type or Vega-Lite cannot draw what is asked.
  for (const name of await readdir(new URL('examples/custom/', repo), { recursive: true })) {
    const path = name.replaceAll('\\', '/');
    if (/\.(json|ts)$/.test(path)) await copy(`examples/custom/${path}`, `examples/custom/${path}`);
  }
}

/** The chart guides as templates, so a chart from a guide can be used with no agent. A guide with several charts has none. */
export async function chartTemplates(): Promise<ChartTemplate[]> {
  const from = new URL('skills/visual-forge/references/charts/', repo);
  const all: ChartTemplate[] = [];
  for (const name of (await readdir(from)).sort()) {
    if (!name.endsWith('.md')) continue;
    const text = await readFile(new URL(name, from), 'utf8');
    const about = /^description: (.+?)\s*$/m.exec(text)?.[1];
    const spec = /```json\r?\n([\s\S]+?)```/.exec(text)?.[1];
    const made = about && spec && templateFrom(name.slice(0, -3), about, JSON.parse(spec) as LayoutSpec);
    if (made) all.push({ ...made, title: /^# (.+?)\s*$/m.exec(text)?.[1] ?? made.title });
  }
  return all;
}

/** Puts the guides in the task folder, so every agent can read them, and returns what each is about. */
async function copyGuides(files: TaskFiles, dir: string): Promise<Guide[]> {
  const guides: Guide[] = [];
  const from = new URL('skills/visual-forge/references/', repo);
  for (const folder of ['', 'charts/']) {
    for (const name of await readdir(new URL(folder, from))) {
      if (!name.endsWith('.md')) continue;
      const text = await readFile(new URL(folder + name, from), 'utf8');
      const head = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text)?.[1];
      const line = (key: string) => new RegExp(`^${key}: (.+?)\\s*$`, 'm').exec(head ?? '')?.[1];
      const about = line('description');
      if (!about) continue; // layout-spec.md is copied for every task
      guides.push({ file: folder + name, about, names: line('names')?.split(/,\s*/) });
      await files.write(`${dir}/guides/${folder}${name}`, text);
    }
  }
  return guides;
}

/** Reads the answer into `result` and returns what is wrong with it, or an empty string. */
async function collect(files: TaskFiles, dir: string, task: Task, before: Map<string, string>, options: TaskOptions, result: TaskResult): Promise<string> {
  const regions: Record<string, string> = {};
  for (const path of await files.list('regions')) if (path.endsWith('.ts')) regions[path] = (await files.readText(path))!;
  const read = async (path: string): Promise<{ spec?: LayoutSpec; problem?: string }> => {
    const text = await files.readText(path);
    if (text === undefined) return { problem: `${path} was not written.` };
    let value: unknown;
    try { value = JSON.parse(text); } catch (e) { return { problem: `${path} is not valid JSON: ${(e as Error).message}` }; }
    const issues = await options.validate(value, regions);
    return issues.length ? { problem: `${path}:\n${formatIssues(issues)}` } : { spec: value as LayoutSpec };
  };

  const proposals = async (fields: Field[]): Promise<string> => {
    const paths = (await files.list('candidates')).filter(p => CANDIDATE.test(p)).slice(0, 3);
    const problems: string[] = [];
    result.candidates = [];
    for (const path of paths) {
      const { spec, problem } = await read(path);
      const other = spec && fieldProblem(spec, fields);
      if (problem || other) problems.push(problem ?? `${path}: ${other}`);
      // A missing reason is a pity, but no ground to lose a good layout.
      else result.candidates.push({ path, spec: spec! });
    }
    if (paths.length < 2) problems.push(`Write two or three proposals in candidates/. Found ${paths.length}.`);
    return problems.join('\n\n');
  };
  if (task.kind === 'propose') return proposals(task.fields);

  if (task.kind === 'review' || task.kind === 'questions') {
    const answer = readReply(await files.readText(REPLY));
    await files.remove(REPLY);
    if ('problem' in answer) return answer.problem;
    result.reply = answer.reply;
    return '';
  }
  if (task.kind === 'ask') {
    const answer = readReply(await files.readText(REPLY));
    await files.remove(REPLY); // an old one must not pass for the next answer
    if ('problem' in answer) return answer.problem;
    result.reply = answer.reply;
    result.candidates = [];
    const start = task.step === 'start' || task.step === 'candidates';
    const changed = !sameJson(await files.readText('spec.json'), before.get('spec.json'));
    const proposed = (await files.list('candidates')).length > 0;
    // The agent may not be able to delete files, so a wrong kind of answer is cleared away before it tries again.
    const startOver = async (why: string) => {
      await files.remove('candidates');
      await restore(files, before, p => p === 'spec.json' || p.startsWith('regions/'));
      return `${why} The project is back as it was, so write all your files again.`;
    };
    if (changed && proposed) return startOver('Write either proposals in candidates/ or a changed spec.json, not both.');
    if (changed && start) return startOver('Leave spec.json as it was. On this screen, write proposals in candidates/ instead.');
    if (proposed) return proposals(start ? task.fields : (JSON.parse(before.get('spec.json')!) as LayoutSpec).fields);
    const overwritten = Object.keys(regions).find(p => before.has(p) && before.get(p) !== regions[p]);
    if (overwritten) return startOver(`${overwritten} already existed. Write the new version to a new file in regions/ and point the region's "module" at it.`);
    if (!changed) { await putBack(files, before, p => p === 'spec.json'); return ''; }
  }

  const { spec, problem } = await read('spec.json');
  if (problem) return problem;
  if (task.kind === 'revise' && JSON.stringify(spec) === JSON.stringify(JSON.parse(before.get('spec.json') ?? 'null'))) return 'spec.json was not changed.';
  if (task.kind === 'custom-region') {
    const region = spec!.regions.find(r => r.id === task.regionId);
    if (region?.type !== 'custom' || region.module !== task.module) return `spec.json: region "${task.regionId}" must have type "custom" and module "${task.module}".`;
  }
  const back = task.kind === 'ask' && task.moves && movedBack(task.moves, spec!);
  if (back) return back;
  result.spec = spec;
  return '';
}

function sameJson(a: string | undefined, b: string | undefined): boolean {
  try { return a === b || JSON.stringify(JSON.parse(a!)) === JSON.stringify(JSON.parse(b!)); } catch { return false; }
}

function fieldProblem(spec: LayoutSpec, fields: Field[]): string | undefined {
  const key = (f: Field) => `${f.id}:${f.kind}:${f.type}`;
  const [have, want] = [spec.fields.map(key).sort().join(), fields.map(key).sort().join()];
  return have === want ? undefined : `the fields must be exactly the ones in task.md (${fields.map(f => f.id).join(', ')}).`;
}

async function snapshot(files: TaskFiles): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  for (const path of await files.list('.')) if (!/^(\.forge|dist|test|\.git)\//.test(path)) out.set(path, (await files.readText(path)) ?? '');
  return out;
}

/** Puts back project files the agent changed without being asked. New stray files are left alone and reported. */
async function settleStray(files: TaskFiles, before: Map<string, string>, allowed: (p: string) => boolean): Promise<string[]> {
  const after = await snapshot(files);
  const stray = [...after.keys()].filter(p => !allowed(p) && !before.has(p));
  for (const [path, text] of before) {
    if (allowed(path) || after.get(path) === text) continue;
    stray.push(path);
    // Pictures do not survive a round trip through text, and nothing but text is worth restoring here.
    if (/\.(json|ts|txt|csv|md)$|^\.gitignore$/.test(path)) await files.write(path, text);
  }
  return stray;
}

async function restore(files: TaskFiles, before: Map<string, string>, allowed: (p: string) => boolean): Promise<void> {
  for (const path of (await snapshot(files)).keys()) if (allowed(path) && !before.has(path)) await files.remove(path);
  await putBack(files, before, allowed);
}
async function putBack(files: TaskFiles, before: Map<string, string>, which: (p: string) => boolean): Promise<void> {
  for (const [path, text] of before) if (which(path) && (await files.readText(path)) !== text) await files.write(path, text);
}
