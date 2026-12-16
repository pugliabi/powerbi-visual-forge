/** A stand-in agent. FAKE_AGENT picks what it writes. Each run is logged, so tests can count them. */
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const mode = process.env.FAKE_AGENT;
const prompt = process.argv.at(-1);
appendFileSync('.forge/runs.log', prompt + '\n');
const task = /Read (\S+)\/task\.md/.exec(prompt)[1];
const retry = existsSync(`${task}/errors.md`);
const good = name => JSON.parse(readFileSync(`${task}/examples/${name}.spec.json`, 'utf8'));
const put = (path, value) => writeFileSync(path, typeof value === 'string' ? value : JSON.stringify(value, null, 2));
mkdirSync('candidates', { recursive: true });

const propose = (a, b) => { put('candidates/1.spec.json', a); put('candidates/2.spec.json', b); };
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
  case 'revise-bad': put('spec.json', bad); break;
  case 'region': {
    const s = JSON.parse(readFileSync('spec.json', 'utf8'));
    mkdirSync('regions', { recursive: true });
    put('regions/main.ts', retry ? 'export function render(el: HTMLElement) { el.textContent = "x"; }' : 'export function render() { fetch("/x"); }');
    s.regions = s.regions.map(r => (r.id === 'main' ? { id: 'main', type: 'custom', box: r.box, module: 'regions/main.ts', fields: ['date', 'value'] } : r));
    put('spec.json', s);
  }
}
