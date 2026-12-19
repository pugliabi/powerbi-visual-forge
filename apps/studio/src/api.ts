import type { ChartTemplate, Field, LayoutSpec, Row, Sketch, SketchShape } from '@visual-forge/spec';

type Cell = string | number | boolean | null;
export interface Sample { rows: Cell[][]; source: 'csv' | 'dummy'; warning?: string }
export interface Candidate { path: string; spec: LayoutSpec }
export interface Project {
  forge: { name: string; displayName: string; guid: string; version: string };
  spec: LayoutSpec;
  issues: { gate: string; path: string; message: string }[];
  history: { versions: number; canUndo: boolean; canRedo: boolean };
  candidates: Candidate[];
  chat: ChatEntry[];
  /** How many things were moved, resized or added by hand since the layout was last made. */
  moves: number;
  agent: { name?: string; hint?: string };
  sample: Sample;
  regionScript: string;
  draft?: Draft;
  /** What was repaired when it was opened. */
  note?: string;
  /** There is a home screen to go back to. */
  library: boolean;
  busy: string | null;
  desktop: boolean;
  /** The beta features are on. */
  beta: boolean;
}
export interface Home { beta?: boolean; open: boolean; library?: string; visuals: { path: string; displayName: string; changed: string; inLibrary: boolean }[] }
export interface Folder { path: string; parent?: string; visual?: string; folders: { name: string; path: string; visual?: string }[]; places: { name: string; path: string }[] }
/** Unfinished work that is not in the layout yet. */
export interface Draft { fields?: Field[]; fieldsFrom?: string; shapes?: SketchShape[]; screen?: string }
export type SignIn = 'subscription' | 'api-key';
export interface AgentChoice { preset?: string; signIn: SignIn; model?: string }
export interface AgentStatus { id: string; label: string; version?: string; account: string; signedIn?: boolean; plan?: string; login: string; key: string; keySet: boolean }
export interface AgentSettings extends AgentChoice { /** The user's own command line, from the file. */ command?: string; agents: AgentStatus[]; /** The open visual has a settings file of its own. */ overridden: boolean; beta: boolean }
export interface Question { question: string; choices: string[] }
export interface ChatEntry { role: 'user' | 'agent'; text: string; choices?: string[]; next?: 'test' | 'build'; picture?: string; did?: 'changed' | 'proposed'; version?: number; questions?: Question[] }
export interface AskInput { message: string; step: string; regionId?: string; error?: string; fields?: Field[]; sketch?: Sketch; image?: { name: string; data: string } }
export interface TaskResult { ok: boolean; candidates: Candidate[]; spec?: LayoutSpec; error?: string }
export type TestResult =
  | { path: 'desktop'; project: string; note?: string }
  | { path: 'service'; published: { webUrl: string; embedUrl: string; reportId: string; embedToken?: string } };
export type ServerEvent =
  | { type: 'project' }
  | { type: 'log'; task: string; line: string }
  | { type: 'busy'; task: string | null }
  | { type: 'invalid-edit'; message: string };

export class ApiError extends Error {
  readonly output?: string;
  constructor(message: string, output?: string) { super(message); this.output = output; }
}

/** `late` lets it finish while the window closes. */
async function call<T>(method: string, path: string, body?: unknown, late = false): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api/${path}`, { method, keepalive: late, ...(body === undefined ? {} : { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }) });
  } catch { throw new ApiError('Visual Forge has stopped. Start it again from the Start menu, or with "visual-forge studio".'); }
  const value = await res.json();
  if (!res.ok) throw new ApiError(value.error ?? `Request failed (${res.status})`, value.output);
  return value as T;
}

export const api = {
  home: () => call<Home>('GET', 'home'),
  goHome: () => call<Home>('POST', 'home', {}),
  open: (path: string) => call<Project>('POST', 'open', { path }),
  forget: (path: string) => call<Home>('POST', 'forget', { path }),
  folders: (path?: string) => call<Folder>('POST', 'folders', { path }),
  saveDraft: (guid: string, draft: Draft) => call<void>('PUT', 'draft', { guid, ...draft }, true),
  create: (name: string) => call<Project>('POST', 'new', { name }),
  agents: () => call<AgentSettings>('GET', 'agents'),
  saveAgent: (choice: AgentChoice) => call<void>('PUT', 'agent', choice),
  checkAgent: (choice: AgentChoice) => call<{ problem?: string }>('POST', 'agent/check', choice),
  signIn: (preset: string) => call<void>('POST', 'agent/sign-in', { preset }),
  setBeta: (on: boolean) => call<void>('PUT', 'beta', { on }),
  charts: () => call<ChartTemplate[]>('GET', 'charts'),
  project: () => call<Project>('GET', 'project'),
  rows: (spec: LayoutSpec) => call<Sample>('POST', 'rows', { spec }),
  saveSpec: (spec: LayoutSpec) => call<Project>('PUT', 'spec', { spec }),
  setFields: (fields: Field[]) => call<Project>('PUT', 'fields', { fields }),
  undo: () => call<Project>('POST', 'undo', {}),
  redo: () => call<Project>('POST', 'redo', {}),
  useSketch: (sketch: Sketch, fields: Field[]) => call<Project>('POST', 'sketch', { sketch, fields }),
  accept: (path: string) => call<Project>('POST', 'accept', { path }),
  ask: (input: AskInput) => call<TaskResult>('POST', 'ask', input),
  refineMoves: () => call<TaskResult>('POST', 'refine-moves', {}),
  questions: () => call<TaskResult>('POST', 'questions', {}),
  review: () => call<TaskResult>('POST', 'review', {}),
  clearChat: () => call<Project>('POST', 'chat/clear', {}),
  build: () => call<{ path: string; bytes: number; seconds: number }>('POST', 'build', {}),
  test: (path: 'desktop' | 'service', workspaceId?: string) => call<TestResult>('POST', 'test', { path, workspaceId }),
};

/** Rows travel as arrays, with dates as text. */
export function toRows(sample: Sample, fields: Field[]): Row[] {
  return sample.rows.map(cells => Object.fromEntries(fields.map((f, i) => {
    const v = cells[i] ?? null;
    return [f.id, f.type === 'date' && typeof v === 'string' ? new Date(v) : v];
  })));
}

/** Listens to the server and reconnects when it restarts. */
export function listen(onEvent: (e: ServerEvent) => void): () => void {
  let socket: WebSocket | undefined;
  let closed = false;
  let lost = false;
  const connect = () => {
    if (closed) return;
    socket = new WebSocket(`ws://${location.host}/events`);
    socket.onopen = () => { if (lost) onEvent({ type: 'project' }); lost = false; };
    socket.onmessage = e => onEvent(JSON.parse(String(e.data)) as ServerEvent);
    socket.onclose = () => { lost = true; setTimeout(connect, 1500); };
  };
  connect();
  return () => { closed = true; socket?.close(); };
}
