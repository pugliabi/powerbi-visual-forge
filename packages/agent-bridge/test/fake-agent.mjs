/** A stand-in agent. FAKE_AGENT picks what it writes. Each run is logged, so tests can count them. */
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const mode = process.env.FAKE_AGENT;
const prompt = process.argv.at(-1);
appendFileSync('.forge/runs.log', prompt + '\n');
const task = /Read (\S+)\/task\.md/.exec(prompt)[1];
const retry = existsSync(`${task}/errors.md`);
// A review gets no examples.
const good = name => JSON.parse(readFileSync(existsSync(`${task}/examples`) ? `${task}/examples/${name}.spec.json` : 'spec.json', 'utf8'));
const put = (path, value) => writeFileSync(path, typeof value === 'string' ? value : JSON.stringify(value, null, 2));
const asked = existsSync(`${task}/message.txt`);
const reply = value => put('forge-reply.json', value);

const propose = (a, b) => {
  mkdirSync('candidates', { recursive: true });
  if (asked) reply({ text: 'Here are two.' });
  put('candidates/1.spec.json', a); put('candidates/2.spec.json', b); };
const one = { ...good('range-slicer-line'), rationale: 'Shows the trend.' };
const bad = { ...one, regions: [{ ...one.regions[0], box: { x: 0, y: 0, w: 3, h: 1 } }, ...one.regions.slice(1)] };

switch (mode) {
  case 'good': propose(one, { ...one, name: 'Two' }); break;
  case 'fix-on-retry': propose(one, retry ? one : bad); break;
  case 'always-bad': propose(bad, bad); break;
  case 'one-bad': propose(one, bad); break;
  case 'stray': propose(one, one); put('notes.txt', 'hi'); put('forge.json', '{"guid":"stolen"}'); break;
  case 'crash': console.error('not signed in'); process.exit(3); break;
  case 'slow': await new Promise(r => setTimeout(r, 60_000)); break;
  case 'revise': { const s = JSON.parse(readFileSync('spec.json', 'utf8')); s.name = readFileSync(`${task}/instruction.txt`, 'utf8'); put('spec.json', s); break; }
  case 'answer': reply({ text: `You said: ${readFileSync(`${task}/message.txt`, 'utf8')}`, next: 'build' }); break;
  case 'question': reply({ text: 'Should dragging filter the page?', choices: ['Yes, the page', 'Only highlight'] }); break;
  case 'change': { const s = JSON.parse(readFileSync('spec.json', 'utf8')); s.name = 'Changed by ask'; put('spec.json', s); reply({ text: 'I renamed it.', next: 'test' }); break; }
  case 'questions': reply({ text: 'Three things decide this.', questions: [{ question: 'What comes first?', choices: ['The total', 'The trend'] }, { question: 'Who reads it?', choices: ['Managers', 'Analysts'] }, { question: 'Which colour?', choices: ['Blue', 'Grey'] }] }); break;
  // Finishes the layout around what was moved, or undoes it the first time.
  case 'finish': case 'move-back': {
    const s = JSON.parse(readFileSync('spec.json', 'utf8'));
    const id = /region `([^`]+)`/.exec(readFileSync(`${task}/moves.md`, 'utf8'))[1];
    const [x, y, w, h] = / to x (\S+), y (\S+), w (\S+), h ([\d.]+)\./.exec(readFileSync(`${task}/moves.md`, 'utf8')).slice(1).map(Number);
    for (const r of s.regions) {
      if (r.id !== id || (mode === 'move-back' && !retry)) r.box = { x: 0, y: 0, w: 0.1, h: 0.1 };
      else if (retry) r.box = { x, y, w, h };
    }
    put('spec.json', s); reply({ text: 'I lined it up.' }); break;
  }
  case 'both': put('spec.json', { ...one, name: 'Both', rationale: undefined }); propose(one, one); break;
  case 'propose-custom': mkdirSync('regions', { recursive: true }); put('regions/dial.ts', 'export function render(el: HTMLElement) { el.textContent = "dial"; }');
    propose({ ...one, regions: [...one.regions.slice(0, 2), { id: 'main', type: 'custom', box: one.regions[2].box, module: 'regions/dial.ts', fields: one.fields.map(f => f.id) }] }, one); break;
  case 'no-reply': if (retry) reply({ text: 'Now I answer.' }); break;
  case 'rewrite-region': mkdirSync('regions', { recursive: true }); put(retry ? 'regions/dots2.ts' : 'regions/dots.ts', 'export function render(el: HTMLElement) { el.textContent = "new"; }');
    { const s = JSON.parse(readFileSync('spec.json', 'utf8')); s.name = 'Dots'; s.regions[0] = { id: s.regions[0].id, type: 'custom', box: s.regions[0].box, module: retry ? 'regions/dots2.ts' : 'regions/dots.ts', fields: s.fields.map(f => f.id) }; put('spec.json', s); }
    put('regions/unused.ts', 'export const render = () => {};'); reply({ text: 'Done.' }); break;
  case 'revise-bad': put('spec.json', bad); break;
  case 'region': {
    const s = JSON.parse(readFileSync('spec.json', 'utf8'));
    mkdirSync('regions', { recursive: true });
    put('regions/main.ts', retry ? 'export function render(el: HTMLElement) { el.textContent = "x"; }' : 'export function render() { fetch("/x"); }');
    s.regions = s.regions.map(r => (r.id === 'main' ? { id: 'main', type: 'custom', box: r.box, module: 'regions/main.ts', fields: ['date', 'value'] } : r));
    put('spec.json', s);
  }
}
