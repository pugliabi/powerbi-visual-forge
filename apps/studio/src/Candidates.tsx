import { Button, Title3 } from '@fluentui/react-components';
import type { Row } from '@visual-forge/spec';
import { useEffect, useState } from 'react';
import { api, toRows, type Candidate } from './api.ts';
import type { Shared } from './App.tsx';
import { Preview } from './Preview.tsx';

export function Candidates({ project, busy, go, run }: Shared) {
  return (
    <div className="candidates">
      <Title3 as="h1">Did you mean this?</Title3>
      <p className="hint">These are live on sample data. Pick the closest one. You can change everything next.</p>
      <div className="cards">
        {project.candidates.map(c => (
          <CandidateCard key={c.path + JSON.stringify(c.spec)} candidate={c} disabled={!!busy} onPick={async () => { if (await run(() => api.accept(c.path))) go('refine'); }} />
        ))}
      </div>
      <Button appearance="subtle" onClick={() => go('start')}>None of these. Back to Start</Button>
    </div>
  );
}

function CandidateCard({ candidate: { spec }, disabled, onPick }: { candidate: Candidate; disabled: boolean; onPick(): void }) {
  // A proposal can list its fields in another order, so it gets its own rows.
  const [rows, setRows] = useState<Row[]>();
  useEffect(() => { void api.rows(spec).then(s => setRows(toRows(s, spec.fields)), () => setRows([])); }, [spec]);
  return (
    <article className="panel card">
      <div className="paper" style={{ aspectRatio: `${spec.canvas.width} / ${spec.canvas.height}` }}>
        {rows && <Preview title={`Preview of ${spec.name}`} spec={spec} rows={rows} />}
      </div>
      <h2>{spec.name}</h2>
      <p>{spec.rationale}</p>
      <Button appearance="primary" disabled={disabled} onClick={onPick}>Use this one</Button>
    </article>
  );
}
