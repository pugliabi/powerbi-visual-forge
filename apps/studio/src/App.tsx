import {
  Button, createDarkTheme, createLightTheme, FluentProvider, MessageBar, MessageBarActions, MessageBarBody, Spinner, Tab, TabList, Tooltip, type BrandVariants,
} from '@fluentui/react-components';
import { ArrowRedoRegular, ArrowUndoRegular, DismissRegular, HomeRegular, SettingsRegular } from '@fluentui/react-icons';
import type { LayoutSpec } from '@visual-forge/spec';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api, listen, type Home as HomeData, type Project } from './api.ts';
import { Build } from './Build.tsx';
import { Candidates } from './Candidates.tsx';
import { Home } from './Home.tsx';
import { Refine } from './Refine.tsx';
import { Settings } from './Settings.tsx';
import { Start } from './Start.tsx';

// Fabric's green, so the studio looks at home if it becomes a workload.
const brand: BrandVariants = {
  10: '#001A14', 20: '#00261E', 30: '#003329', 40: '#004034', 50: '#004D3F', 60: '#005A4B', 70: '#0C695A', 80: '#117865', 90: '#1F8A76',
  100: '#2AAC94', 110: '#3ABB9F', 120: '#52C7AA', 130: '#78D3B9', 140: '#9EE0CB', 150: '#C0ECDD', 160: '#E3F7EF',
};
const light = createLightTheme(brand);
const dark = { ...createDarkTheme(brand), colorBrandForeground1: brand[110], colorBrandForeground2: brand[120] };

export type Screen = 'start' | 'candidates' | 'refine' | 'build';

/** What every screen gets. `run` shows errors, and a spinner while it works. */
export interface Shared {
  project: Project;
  log: string[];
  busy: string | null;
  go(screen: Screen): void;
  run(work: () => Promise<Project | void>): Promise<boolean>;
  save(spec: LayoutSpec): Promise<boolean>;
  openSettings(): void;
}

export function App() {
  const prefersDark = useMedia('(prefers-color-scheme: dark)');
  const [project, setProject] = useState<Project>();
  const [home, setHome] = useState<HomeData>();
  const [screen, setScreen] = useState<Screen>();
  const [error, setError] = useState<string>();
  const [log, setLog] = useState<string[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [settings, setSettings] = useState(false);
  const openSettings = useCallback(() => setSettings(true), []);
  const saving = useRef(Promise.resolve());

  const show = useCallback((p: Project) => {
    setHome(undefined);
    setProject(p);
    setBusy(p.busy);
    // A new project opens on Start. One with work in it opens where the work is.
    setScreen(s => s ?? (p.history.versions > 1 ? 'refine' : 'start'));
  }, []);
  const showHome = useCallback((h: HomeData) => { setProject(undefined); setScreen(undefined); setLog([]); setHome(h); }, []);
  const latest = useRef(0);
  /** Events can come faster than answers. Only the newest answer counts, or an old one could bring back a finished task. */
  const reload = useCallback(async () => {
    const turn = ++latest.current;
    try {
      const h = await api.home();
      const p = h.open ? await api.project() : undefined;
      if (turn !== latest.current) return;
      if (p) show(p); else showHome(h);
    } catch (e) { if (turn === latest.current) setError((e as Error).message); }
  }, [show, showHome]);

  useEffect(() => { void reload(); }, [reload]);
  useEffect(() => listen(e => {
    if (e.type === 'project') void reload();
    if (e.type === 'busy') { setBusy(e.task); if (e.task) setLog([]); }
    if (e.type === 'log') setLog(l => [...l.slice(-300), e.line]);
    if (e.type === 'invalid-edit') setError(e.message);
  }), [reload]);

  const run = useCallback(async (work: () => Promise<Project | void>) => {
    setError(undefined);
    try {
      const p = await work();
      if (p) show(p);
      return true;
    } catch (e) { setError((e as Error).message); return false; }
  }, [show]);

  /** Saves in order, so a quick second edit never lands before the first. */
  const save = useCallback((spec: LayoutSpec) => {
    const next = saving.current.then(() => run(() => api.saveSpec(spec)));
    saving.current = next.then(() => {});
    return next;
  }, [run]);

  const undo = useCallback(() => run(api.undo), [run]);
  const redo = useCallback(() => run(api.redo), [run]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || (e.target as HTMLElement).closest('input, textarea')) return;
      const key = e.key.toLowerCase();
      if (key === 'z' && !e.shiftKey) { e.preventDefault(); void undo(); }
      if (key === 'y' || (key === 'z' && e.shiftKey)) { e.preventDefault(); void redo(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [undo, redo]);

  const shared = useMemo(() => project && { project, log, busy, go: setScreen, run, save, openSettings }, [project, log, busy, run, save, openSettings]);
  useEffect(() => { document.title = project ? `${project.forge.displayName} - Visual Forge` : 'Visual Forge'; }, [project]);

  return (
    <FluentProvider theme={prefersDark ? dark : light} className="app">
      {settings && <Settings onClose={() => setSettings(false)} />}
      {home ? (
        <Home home={home} error={error} run={run} openSettings={openSettings} />
      ) : !shared || !screen ? (
        <div className="center">{error ? <MessageBar intent="error"><MessageBarBody>{error}</MessageBarBody></MessageBar> : <Spinner label="Opening the project" />}</div>
      ) : (
        <>
          <header className="top">
            {shared.project.library ? (
              <Tooltip content="All visuals" relationship="label">
                <Button appearance="subtle" icon={<HomeRegular />} disabled={!!busy} onClick={() => run(async () => { await saving.current; showHome(await api.goHome()); })} />
              </Tooltip>
            ) : <img src="/icon.svg" alt="" width={24} height={24} />}
            <strong className="name" title={shared.project.forge.displayName}>{shared.project.forge.displayName}</strong>
            <TabList selectedValue={screen} onTabSelect={(_, d) => setScreen(d.value as Screen)}>
              <Tab value="start">Start</Tab>
              {shared.project.candidates.length > 0 && <Tab value="candidates">Did you mean this?</Tab>}
              <Tab value="refine">Refine</Tab>
              <Tab value="build">Build and test</Tab>
            </TabList>
            <div className="grow" />
            <Tooltip content="Undo (Ctrl+Z)" relationship="label">
              <Button appearance="subtle" icon={<ArrowUndoRegular />} disabled={!shared.project.history.canUndo || !!busy} onClick={undo} />
            </Tooltip>
            <Tooltip content="Redo (Ctrl+Y)" relationship="label">
              <Button appearance="subtle" icon={<ArrowRedoRegular />} disabled={!shared.project.history.canRedo || !!busy} onClick={redo} />
            </Tooltip>
            <Tooltip content="Settings" relationship="label">
              <Button appearance="subtle" icon={<SettingsRegular />} onClick={openSettings} />
            </Tooltip>
          </header>
          {error && (
            <MessageBar intent="error" layout="multiline" className="banner">
              <MessageBarBody className="pre">{error}</MessageBarBody>
              <MessageBarActions containerAction={<Button appearance="transparent" aria-label="Dismiss" icon={<DismissRegular />} onClick={() => setError(undefined)} />} />
            </MessageBar>
          )}
          <main className="screen" key={shared.project.forge.guid}>
            {/* Start keeps its sketch while you look at other screens. */}
            <div className="keep" hidden={screen !== 'start'}><Start {...shared} /></div>
            {screen === 'candidates' && <Candidates {...shared} />}
            {screen === 'refine' && <Refine {...shared} />}
            {screen === 'build' && <Build {...shared} />}
          </main>
        </>
      )}
    </FluentProvider>
  );
}

function useMedia(query: string): boolean {
  const [on, setOn] = useState(() => matchMedia(query).matches);
  useEffect(() => {
    const m = matchMedia(query);
    const change = () => setOn(m.matches);
    m.addEventListener('change', change);
    return () => m.removeEventListener('change', change);
  }, [query]);
  return on;
}
