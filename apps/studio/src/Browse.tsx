import { Button, Dialog, DialogActions, DialogBody, DialogContent, DialogSurface, DialogTitle, Input, MessageBar, MessageBarBody, Tooltip } from '@fluentui/react-components';
import { ArrowUpRegular, DataBarVerticalFilled, FolderRegular } from '@fluentui/react-icons';
import { useCallback, useEffect, useState } from 'react';
import { api, type Folder } from './api.ts';

interface Props { onOpen(path: string): void; onClose(): void }

/**
 * Finds a visual anywhere on this computer. Folders that hold one come first and open right away.
 * The dialog stays mounted while it is closed. Taking it away while open leaves the page hidden from screen readers.
 */
export function Browse({ open, ...props }: Props & { open: boolean }) {
  return (
    <Dialog open={open} onOpenChange={(_, d) => { if (!d.open) props.onClose(); }}>
      <DialogSurface><Body {...props} /></DialogSurface>
    </Dialog>
  );
}

function Body({ onOpen, onClose }: Props) {
  const [here, setHere] = useState<Folder>();
  const [typed, setTyped] = useState('');
  const [problem, setProblem] = useState<string>();

  const look = useCallback(async (path?: string) => {
    try {
      const folder = await api.folders(path);
      setHere(folder);
      setTyped(folder.path);
      setProblem(undefined);
      return folder;
    } catch (e) { setProblem((e as Error).message); return undefined; }
  }, []);
  useEffect(() => { void look(); }, [look]);

  return (
    <DialogBody>
      <DialogTitle>Open a visual</DialogTitle>
      <DialogContent className="browse">
        <form className="row" onSubmit={e => { e.preventDefault(); void look(typed).then(f => { if (f?.visual) onOpen(f.path); }); }}>
          <Tooltip content="Up one folder" relationship="label">
            <Button appearance="subtle" icon={<ArrowUpRegular />} disabled={!here?.parent} onClick={() => void look(here!.parent)} />
          </Tooltip>
          <Input className="grow" aria-label="Folder" value={typed} onChange={(_, d) => setTyped(d.value)} />
          <Button type="submit">Go</Button>
        </form>
        <div className="places">{here?.places.map(p => <Button key={p.path} size="small" onClick={() => void look(p.path)}>{p.name}</Button>)}</div>
        {problem && <MessageBar intent="error" layout="multiline"><MessageBarBody>{problem}</MessageBarBody></MessageBar>}
        <ul className="folders" aria-label="Folders">
          {here?.folders.map(f => (
            <li key={f.path}>
              <Button appearance="subtle" icon={f.visual ? <DataBarVerticalFilled color="#117865" /> : <FolderRegular />} onClick={() => (f.visual ? onOpen(f.path) : void look(f.path))}>
                {f.visual && f.visual !== f.name ? `${f.visual} (${f.name})` : f.name}
              </Button>
            </li>
          ))}
          {here && !here.folders.length && <li className="hint none">No folders in here.</li>}
        </ul>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button appearance="primary" disabled={!here?.visual} onClick={() => onOpen(here!.path)}>{here?.visual ? `Open ${here.visual}` : 'Open'}</Button>
      </DialogActions>
    </DialogBody>
  );
}
