import { Button, Input, MessageBar, MessageBarBody, Title3, Tooltip } from '@fluentui/react-components';
import { SettingsRegular } from '@fluentui/react-icons';
import { useState } from 'react';
import { api, type Home as HomeData } from './api.ts';
import type { Shared } from './App.tsx';

/** Where the Start menu app opens: make a visual, or pick one you already have. */
export function Home({ home, error, run, openSettings }: { home: HomeData; error?: string } & Pick<Shared, 'run' | 'openSettings'>) {
  const [name, setName] = useState('');
  const [working, setWorking] = useState(false);
  const go = async (work: Parameters<typeof run>[0]) => { setWorking(true); await run(work); setWorking(false); };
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
      {home.visuals.length > 0 && (
        <section>
          <h2>Your visuals</h2>
          <ul className="visuals">
            {home.visuals.map(v => (
              <li key={v.folder}>
                <Button appearance="subtle" size="large" disabled={working} onClick={() => go(() => api.open(v.folder))}>
                  <span>{v.displayName}</span>
                  <span className="hint">{new Date(v.changed).toLocaleDateString(undefined, { dateStyle: 'medium' })}</span>
                </Button>
              </li>
            ))}
          </ul>
        </section>
      )}
      <p className="hint">Saved in {home.library}</p>
    </main>
  );
}
