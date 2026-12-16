/** Runs the user's own agent on a task folder and checks what comes back. The studio never calls a model. */
import { readdir, readFile } from 'node:fs/promises';
import type { Field, Issue, LayoutSpec, Sketch } from '@visual-forge/spec';
import { formatIssues } from '@visual-forge/spec/validate';
import type { Agent } from './config.ts';
import { imageName, taskText } from './prompts.ts';
import { runAgent } from './run.ts';

export * from './config.ts';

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
  | { kind: 'custom-region'; regionId: string; instruction: string; module: string };

export interface Candidate { path: string; spec: LayoutSpec }
export interface TaskResult {
  ok: boolean;
  candidates: Candidate[];
  spec?: LayoutSpec;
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
  if (task.kind === 'propose') await files.remove('candidates');
  await writeTask(files, dir, task);
  const before = await snapshot(files);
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
        : `The agent command failed (exit code ${run.code}).\n\nCommand: ${agent.command}\n\n${run.output.trim().slice(-3000)}${/API_KEY/.test(run.output) ? `\n\nAn API key in your environment may be overriding the agent's own sign-in. To hide it from the agent, add "unsetEnv": ["ANTHROPIC_API_KEY"] next to "preset" in forge.config.json.` : ''}`;
      break;
    }
    problems = await collect(files, task, before, options, result);
    if (!problems) { result.ok = true; break; }
    result.error = `The agent's answer did not pass the checks:\n\n${problems}`;
  }
  result.attempts = Math.min(result.attempts, 2);
  // One bad proposal should not cost the user the good ones.
  if (!result.ok && result.candidates.length) {
    result.ok = true;
    result.warnings.push(`Some proposals were dropped. ${result.error}`);
  }
  if (result.ok) delete result.error;

  const stray = await settleStray(files, before, allowed);
  if (stray.length) result.warnings.push(`Ignored files the agent was not asked to write: ${stray.join(', ')}`);
  if (!result.ok) await restore(files, before, allowed);
  for (const w of result.warnings) log(w);
  return result;
}

const outputs = (task: Task): RegExp[] =>
  task.kind === 'propose' ? [/^candidates\/[^/]+\.spec\.json$/] : task.kind === 'revise' ? [/^spec\.json$/] : [/^spec\.json$/, new RegExp(`^${task.module.replace(/[.]/g, '\\.')}$`)];

async function writeTask(files: TaskFiles, dir: string, task: Task): Promise<void> {
  await files.write(`${dir}/task.md`, taskText(task, dir));
  if (task.kind === 'propose') {
    if (task.description) await files.write(`${dir}/description.txt`, task.description);
    if (task.image) await files.write(`${dir}/${imageName(task.image.name)}`, task.image.bytes);
    if (task.sketch) await files.write(`${dir}/sketch.json`, JSON.stringify(task.sketch, null, 2));
  } else await files.write(`${dir}/instruction.txt`, task.instruction);
  const copy = async (from: string, to: string) => files.write(`${dir}/${to}`, new Uint8Array(await readFile(new URL(from, repo))));
  await copy('packages/spec/layout-spec.v1.schema.json', 'layout-spec.v1.schema.json');
  await copy('skills/visual-forge/references/layout-spec.md', 'layout-spec.md');
  for (const name of await readdir(new URL('examples/', repo))) if (name.endsWith('.spec.json')) await copy(`examples/${name}`, `examples/${name}`);
}

/** Reads the answer into `result` and returns what is wrong with it, or an empty string. */
async function collect(files: TaskFiles, task: Task, before: Map<string, string>, options: TaskOptions, result: TaskResult): Promise<string> {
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

  if (task.kind === 'propose') {
    const paths = (await files.list('candidates')).filter(p => outputs(task)[0]!.test(p)).slice(0, 3);
    const problems: string[] = [];
    result.candidates = [];
    for (const path of paths) {
      const { spec, problem } = await read(path);
      const other = spec && fieldProblem(spec, task.fields);
      if (problem || other) problems.push(problem ?? `${path}: ${other}`);
      else if (!spec!.rationale?.trim()) problems.push(`${path}: needs a one-sentence "rationale".`);
      else result.candidates.push({ path, spec: spec! });
    }
    if (paths.length < 2) problems.push(`Write two or three proposals in candidates/. Found ${paths.length}.`);
    return problems.join('\n\n');
  }

  const { spec, problem } = await read('spec.json');
  if (problem) return problem;
  if (task.kind === 'revise' && JSON.stringify(spec) === JSON.stringify(JSON.parse(before.get('spec.json') ?? 'null'))) return 'spec.json was not changed.';
  if (task.kind === 'custom-region') {
    const region = spec!.regions.find(r => r.id === task.regionId);
    if (region?.type !== 'custom' || region.module !== task.module) return `spec.json: region "${task.regionId}" must have type "custom" and module "${task.module}".`;
  }
  result.spec = spec;
  return '';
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
  for (const path of (await snapshot(files)).keys()) {
    if (!allowed(path)) continue;
    const old = before.get(path);
    if (old === undefined) await files.remove(path); else await files.write(path, old);
  }
}
