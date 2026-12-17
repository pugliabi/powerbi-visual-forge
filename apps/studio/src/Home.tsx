import { Button, Input, MessageBar, MessageBarBody, Title3, Tooltip } from '@fluentui/react-components';
import { DismissRegular, FolderOpenRegular, SettingsRegular } from '@fluentui/react-icons';
import { useEffect, useState } from 'react';
import { api, type Home as HomeData } from './api.ts';
import type { Shared } from './App.tsx';

const SHOWN = 10;

/** Where the Start menu app opens: go on with something recent, find a visual on this computer, or make one. */
export function Home({ home, onHome, onBrowse, error, run, openSettings }: { home: HomeData; onHome(h: HomeData): void; onBrowse(): void; error?: string } & Pick<Shared, 'run' | 'openSettings'>) {
  const [name, setName] = useState('');
  const [working, setWorking] = useState(false);
  const [all, setAll] = useState(false);
  const go = async (work: Parameters<typeof run>[0]) => { setWorking(true); await run(work); setWorking(false); };

  // An agent or the command line can add a visual while this is open.
  useEffect(() => {
    let here = true;
    const look = () => void api.home().then(h => { if (here && !h.open) onHome(h); }, () => {});
    const timer = setInterval(look, 5000);
    window.addEventListener('focus', look);
    return () => { here = false; clearInterval(timer); window.removeEventListener('focus', look); };
  }, [onHome]);

  const visuals = all ? home.visuals : home.visuals.slice(0, SHOWN);
  return (
    <main className="home">
      <div className="home-title"><img src="/icon.svg" alt="" width={32} height={32} /><Title3 as="h1">Visual Forge</Title3>
        <div className="grow" />
        <Tooltip content="Settings" relationship="label"><Button appearance="subtle" icon={<SettingsRegular />} onClick={openSettings} /></Tooltip>
      </div>
      {error && <MessageBar intent="error" layout="multiline"><MessageBarBody className="pre">{error}</MessageBarBody></MessageBar>}
      <form className="row" onSubmit={e => { e.preventDefault(); void go(() => api.create(name)); }}>
        <Input className="grow" aria-label="Name" placeholder="Name a new visual, such as Sales by region" value={name} maxLength={80} onChange={(_, d) => setName(d.value)} />
        <Button type="submit" appearance="primary" disabled={!name.trim() || working}>Create</Button>
      </form>
      <section>
        <div className="recent-top">
          <h2>Recent</h2>
          <Button icon={<FolderOpenRegular />} disabled={working} onClick={onBrowse}>Browse</Button>
        </div>
        {!visuals.length && <p className="hint">Visuals you or your agent work on show up here.</p>}
        <ul className="visuals">
          {visuals.map(v => (
            <li key={v.path}>
              <Button className="open" appearance="subtle" size="large" disabled={working} onClick={() => go(() => api.open(v.path))}>
                <span className="what"><span>{v.displayName}</span>{!v.inLibrary && <span className="hint" title={v.path}>{v.path}</span>}</span>
                <span className="hint">{new Date(v.changed).toLocaleDateString(undefined, { dateStyle: 'medium' })}</span>
              </Button>
              {!v.inLibrary && (
                <Tooltip content="Take off this list. The files stay" relationship="label">
                  <Button appearance="subtle" size="small" icon={<DismissRegular />} onClick={() => void api.forget(v.path).then(onHome, () => {})} />
                </Tooltip>
              )}
            </li>
          ))}
        </ul>
        {home.visuals.length > SHOWN && !all && <Button appearance="subtle" onClick={() => setAll(true)}>Show all {home.visuals.length}</Button>}
      </section>
      <p className="hint">New visuals are saved in {home.library}</p>
    </main>
  );
}
