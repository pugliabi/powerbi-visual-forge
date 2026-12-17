import { Button, Field as Labelled, Input, Link, MessageBar, MessageBarBody, Title3 } from '@fluentui/react-components';
import { ArrowDownloadRegular, CloudRegular, DesktopRegular, WrenchRegular } from '@fluentui/react-icons';
import { useEffect, useRef, useState } from 'react';
import { api, ApiError, type TestResult } from './api.ts';
import type { Shared } from './App.tsx';
import { TaskLog } from './TaskLog.tsx';

type Published = Extract<TestResult, { path: 'service' }>['published'];
const WORKSPACE = 'visual-forge.workspace';

export function Build({ project, log, busy, run, openAsk }: Shared) {
  const [built, setBuilt] = useState<{ path: string; bytes: number; seconds: number }>();
  const [output, setOutput] = useState<string>();
  const [test, setTest] = useState<TestResult>();
  const [workspace, setWorkspace] = useState(() => localStorage.getItem(WORKSPACE) ?? '');
  const invalid = project.issues.length > 0;

  const attempt = (work: () => Promise<void>) => run(async () => {
    setOutput(undefined);
    try { await work(); } catch (e) { if (e instanceof ApiError) setOutput(e.output); throw e; }
  });
  const build = () => { setBuilt(undefined); return attempt(async () => setBuilt(await api.build())); };
  const runTest = (path: 'desktop' | 'service') => {
    setTest(undefined);
    if (path === 'service') localStorage.setItem(WORKSPACE, workspace.trim());
    return attempt(async () => setTest(await api.test(path, workspace.trim())));
  };

  return (
    <div className="build">
      <section className="panel">
        <Title3 as="h1">Build</Title3>
        <p className="hint">Checks the layout, packages it with Microsoft's visual tools and checks the result. The first build also installs those tools.</p>
        {invalid && <MessageBar intent="warning" layout="multiline"><MessageBarBody className="pre">{project.issues.map(i => `${i.path}: ${i.message}`).join('\n')}</MessageBarBody></MessageBar>}
        <div className="row">
          <Button appearance="primary" size="large" icon={<WrenchRegular />} disabled={!!busy || invalid} onClick={build}>Build the visual</Button>
          {built && <Button as="a" size="large" href="/api/download" icon={<ArrowDownloadRegular />}>Download .pbiviz</Button>}
        </div>
        {built && <p role="status">Built {project.forge.name}.pbiviz, {Math.round(built.bytes / 1024)} KB, in {built.seconds.toFixed(0)} seconds. It is also at <code>{built.path}</code> in the project folder.</p>}
        {(busy === 'build' || busy === 'test') && <TaskLog label={busy === 'build' ? 'Building' : 'Preparing the test report'} log={log} />}
        {invalid && project.agent.name && <Button className="start-self" onClick={() => openAsk({ text: 'Fix what is wrong with the layout.' })}>Ask for a fix</Button>}
        {output && <pre className="output">{output}</pre>}
      </section>

      <section className="panel">
        <Title3 as="h1">Test in a real report</Title3>
        <p className="hint">Opens a report with your visual, a Power BI chart and a slicer on the sample data. Click and drag in your visual and watch the others.</p>
        <div className="row">
          <Button icon={<DesktopRegular />} disabled={!!busy || invalid || !project.desktop} onClick={() => runTest('desktop')}>Open in Power BI Desktop</Button>
        </div>
        {!project.desktop && <p className="hint">Power BI Desktop was not found on this computer. You can still test in a workspace.</p>}
        {test?.path === 'desktop' && <p role="status">{test.note ?? 'Desktop is opening. Press "Refresh now" when it says the tables have no data.'}</p>}
        <div className="row bottom">
          <Labelled label="Workspace id" hint="The GUID after /groups/ in the workspace address." className="grow">
            <Input value={workspace} onChange={(_, d) => setWorkspace(d.value)} placeholder="00000000-0000-0000-0000-000000000000" />
          </Labelled>
          <Button icon={<CloudRegular />} disabled={!!busy || invalid || !workspace.trim()} onClick={() => runTest('service')}>Publish and test there</Button>
        </div>
        <p className="hint">This creates or updates a report and a semantic model named "Visual Forge test - {project.forge.displayName}" in that workspace.</p>
        {test?.path === 'service' && <Embedded published={test.published} />}
      </section>
    </div>
  );
}

function Embedded({ published }: { published: Published }) {
  const host = useRef<HTMLDivElement>(null);
  const [problem, setProblem] = useState<string>();
  useEffect(() => {
    const { embedToken, embedUrl, reportId } = published;
    if (!embedToken || !host.current) return;
    const el = host.current;
    let stop = () => {};
    void import('powerbi-client').then(({ factories, models, service }) => {
      const pbi = new service.Service(factories.hpmFactory, factories.wpmpFactory, factories.routerFactory);
      const report = pbi.embed(el, {
        type: 'report', id: reportId, embedUrl, accessToken: embedToken, tokenType: models.TokenType.Aad,
        settings: { panes: { filters: { visible: false }, pageNavigation: { visible: false } } },
      });
      report.on('error', e => setProblem((e.detail as { message?: string })?.message ?? 'The report could not be shown here.'));
      stop = () => pbi.reset(el);
    });
    return () => stop();
  }, [published]);
  return (
    <>
      <p role="status">Published. <Link href={published.webUrl} target="_blank" rel="noreferrer">Open the report in Power BI</Link></p>
      {problem && <p className="problem">{problem}. Use the link instead.</p>}
      {published.embedToken && !problem && <div ref={host} className="embed" />}
    </>
  );
}
