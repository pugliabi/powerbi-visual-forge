import { Button, Menu, MenuItem, MenuList, MenuPopover, MenuTrigger, Select, Switch, Tab, TabList, Textarea } from '@fluentui/react-components';
import { AddRegular, ChatHelpRegular, SparkleRegular } from '@fluentui/react-icons';
import type { ThemeName } from '@visual-forge/fake-host/messages';
import { listOf, makeRegion, removeRegion, tidy, updateRegion, type Box, type ChartTemplate, type LayoutSpec, type Region, type SketchKind } from '@visual-forge/spec';
import { useEffect, useMemo, useRef, useState } from 'react';
import { api, toRows } from './api.ts';
import type { Shared } from './App.tsx';
import { BoxLayer } from './BoxLayer.tsx';
import { Preview } from './Preview.tsx';
import { RegionProperties, VisualProperties } from './Properties.tsx';
import { paperStyle, TOOLS } from './Start.tsx';
import { TaskLog } from './TaskLog.tsx';

const SIZES: Partial<Record<SketchKind, [number, number]>> = { title: [0.6, 0.12], text: [0.4, 0.1], kpi: [0.3, 0.2], rule: [0.6, 0.02] };

export function regionLabel(r: Region): string {
  if (r.type === 'chart') return r.chart ? `${TOOLS.find(t => t.kind === r.chart!.mark)!.label}` : 'Vega-Lite chart';
  return { text: 'Text', kpi: 'Big number', shape: 'Shape', custom: 'Custom region' }[r.type];
}

export function Refine({ project, busy, save, mode, setMode, context, setFocus, askOpen, openAsk }: Shared) {
  const [draft, setDraft] = useState<LayoutSpec>(project.spec);
  const [selected, setSelected] = useState<string>();
  // Beta: the chart guides, to pick a chart from. Without them the panel is the one it always was.
  const [templates, setTemplates] = useState<ChartTemplate[]>();
  useEffect(() => { if (project.beta) void api.charts().then(setTemplates, () => {}); else setTemplates(undefined); }, [project.beta]);
  const [theme, setTheme] = useState<ThemeName>('light');
  const [empty, setEmpty] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);

  const rows = useMemo(() => toRows(project.sample, project.spec.fields), [project.sample, project.spec.fields]);
  const region = draft.regions.find(r => r.id === selected);
  const locked = !!busy;

  // Typing saves after a pause, so a sentence is one version and not forty.
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const pending = useRef<LayoutSpec>(undefined);
  // An answer to an earlier save must not undo what was typed since.
  useEffect(() => { if (!pending.current) setDraft(project.spec); }, [project.spec]);
  const flush = () => {
    clearTimeout(timer.current);
    const spec = pending.current;
    pending.current = undefined;
    if (!spec) return Promise.resolve(true);
    return save(spec).then(ok => { if (!ok) setDraft(project.spec); return ok; });
  };
  const commit = (spec: LayoutSpec, wait = 0) => {
    setDraft(spec);
    pending.current = spec;
    clearTimeout(timer.current);
    if (wait) timer.current = setTimeout(() => void flush(), wait); else void flush();
  };
  const flushRef = useRef(flush);
  flushRef.current = flush;
  useEffect(() => () => void flushRef.current(), []);

  const setBox = (id: string, box: Box, done: boolean) => {
    const next = updateRegion(draft, id, r => ({ ...r, box }));
    if (done) commit(next); else setDraft(next);
  };
  const add = (kind: SketchKind) => {
    const [w, h] = SIZES[kind] ?? [0.5, 0.4];
    const made = makeRegion({ kind, box: { x: (1 - w) / 2, y: (1 - h) / 2, w, h } }, draft.fields, draft.regions.map(r => r.id));
    commit(tidy({ ...draft, regions: [...draft.regions, made] }));
    setSelected(made.id);
  };
  const remove = (id: string) => { commit(removeRegion(draft, id)); setSelected(undefined); };
  // What the Ask panel needs to know: which region "this" is, and that nothing typed is still unsaved.
  context.current.flush = () => flushRef.current();
  const label = region && regionLabel(region);
  useEffect(() => { setFocus(region && label ? { id: region.id, label } : undefined); }, [region?.id, label, setFocus]);
  useEffect(() => () => { setFocus(undefined); context.current.flush = undefined; }, [setFocus, context]);

  return (
    <div className="refine">
      <section className="canvas-side">
        <div className="bar">
          <TabList size="small" appearance="subtle" selectedValue={mode} onTabSelect={(_, d) => setMode(d.value as typeof mode)}>
            <Tab value="design">Edit</Tab>
            <Tab value="report">Test</Tab>
          </TabList>
          <div className="grow" />
          {mode === 'design' ? (
            <Menu>
              <MenuTrigger disableButtonEnhancement><Button size="small" icon={<AddRegular />} disabled={locked}>Add</Button></MenuTrigger>
              <MenuPopover><MenuList>
                {TOOLS.filter(t => t.kind !== 'box').map(({ kind, label, icon: Icon }) => <MenuItem key={kind} icon={<Icon />} onClick={() => add(kind)}>{label}</MenuItem>)}
              </MenuList></MenuPopover>
            </Menu>
          ) : <Switch label="No data" checked={empty} onChange={(_, d) => setEmpty(d.checked)} />}
          <Select size="small" aria-label="Report theme" value={theme} onChange={(_, d) => setTheme(d.value as ThemeName)}>
            <option value="light">Light theme</option>
            <option value="dark">Dark theme</option>
            <option value="contrast">High contrast</option>
          </Select>
        </div>

        {mode === 'design' ? (
          <div className="stage">
            <div className="paper" style={paperStyle(draft.canvas)}>
              <Preview title="Preview" spec={draft} rows={rows} theme={theme} regionScript={project.regionScript} onErrors={setErrors} />
              <BoxLayer label="Layout" outlined items={draft.regions.map(r => ({ id: r.id, label: regionLabel(r), box: r.box }))} selected={selected}
                onSelect={setSelected} onChange={(id, box, done) => { if (!locked) setBox(id, box, done); }} onDelete={id => { if (!locked) remove(id); }} />
            </div>
          </div>
        ) : (
          <div className="report-stage"><Preview title="Pretend report" mode="report" spec={draft} rows={rows} theme={theme} empty={empty} regionScript={project.regionScript} onErrors={setErrors} /></div>
        )}
        {project.sample.warning && <p className="problem">{project.sample.warning}</p>}
        {errors.map(e => <p key={e} className="problem" role="alert">{e}</p>)}
        {mode === 'design' && (
          <div className="refine-bar">
            <span className="hint grow">
              {project.moves ? `You changed ${project.moves === 1 ? 'one thing' : `${project.moves} things`} by hand. Refine from my moves finishes the layout from there.` : 'Drag things where you want them. Select one and pull a corner to resize it.'}
            </span>
            {project.agent.name && !askOpen && (
              <>
                <Button icon={<SparkleRegular />} appearance={project.moves ? 'primary' : 'secondary'} disabled={locked || !project.moves} onClick={() => openAsk({ action: 'moves' })}>Refine from my moves</Button>
                <Button icon={<ChatHelpRegular />} disabled={locked} onClick={() => openAsk({ action: 'questions' })}>Refine with questions</Button>
              </>
            )}
          </div>
        )}
        {mode === 'report' && <p className="hint">Click a mark, drag across a chart, or use the bar chart and the list. They filter each other the way they will in Power BI.</p>}

      </section>

      <aside className="panel props" aria-label="Properties">
        <fieldset disabled={locked}>
          {region
            ? <RegionProperties key={region.id} spec={draft} region={region} agent={!!project.agent.name} templates={templates} commit={commit} onRemove={() => remove(region.id)} onDone={() => setSelected(undefined)}
                onAsk={() => openAsk({ text: region.type === 'custom' ? 'Change how this is drawn: ' : 'Draw this another way: ' })} />
            : <VisualProperties spec={draft} commit={commit} onSelect={setSelected} />}
        </fieldset>
      </aside>
    </div>
  );
}

export const settingsFor = (spec: LayoutSpec, id: string) => (spec.settings ?? []).filter(s => listOf(s.appliesTo).includes(id));
