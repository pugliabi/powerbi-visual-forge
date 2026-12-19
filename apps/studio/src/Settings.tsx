import {
  Button, Dialog, DialogActions, DialogBody, DialogContent, DialogSurface, DialogTitle, Field, Input, MessageBar, MessageBarBody, Radio, RadioGroup, Spinner, Switch,
} from '@fluentui/react-components';
import { useEffect, useState } from 'react';
import { api, type AgentChoice, type AgentSettings, type AgentStatus, type SignIn } from './api.ts';

const OWN = 'own-command';

function describe(a: AgentStatus): string {
  if (!a.version) return 'Not installed';
  if (a.signedIn === undefined) return 'Installed';
  return a.signedIn ? `Signed in${a.plan ? ` (${a.plan} plan)` : ''}` : 'Installed, not signed in';
}

/** Which agent does the AI steps, and whose account pays for it. Saved in the home folder, never with a key. */
export function Settings({ open, onClose }: { open: boolean; onClose(): void }) {
  // It stays mounted while closed, for the reason given in Browse.tsx.
  return (
    <Dialog open={open} onOpenChange={(_, d) => { if (!d.open) onClose(); }}>
      <DialogSurface><Body onClose={onClose} /></DialogSurface>
    </Dialog>
  );
}

function Body({ onClose }: { onClose(): void }) {
  const [saved, setSaved] = useState<AgentSettings>();
  const [choice, setChoice] = useState<AgentChoice>({ signIn: 'subscription' });
  const [working, setWorking] = useState<'check' | 'save'>();
  const [result, setResult] = useState<{ ok: boolean; text: string }>();
  const fail = (e: unknown) => setResult({ ok: false, text: (e as Error).message });

  useEffect(() => {
    api.agents().then(s => { setSaved(s); setChoice({ preset: s.preset ?? (s.command ? OWN : 'none'), signIn: s.signIn, model: s.model }); }, fail);
    // Back from signing in somewhere else.
    const refresh = () => void api.agents().then(setSaved, () => {});
    window.addEventListener('focus', refresh);
    return () => window.removeEventListener('focus', refresh);
  }, []);

  const change = (c: Partial<AgentChoice>) => { setChoice(old => ({ ...old, ...c })); setResult(undefined); };
  const toSend = { ...choice, preset: choice.preset === OWN ? undefined : choice.preset };
  const agent = saved?.agents.find(a => a.id === choice.preset);
  const check = async () => {
    setWorking('check');
    setResult(undefined);
    try {
      const { problem } = await api.checkAgent(toSend);
      setResult(problem ? { ok: false, text: problem } : { ok: true, text: 'It works.' });
    } catch (e) { fail(e); }
    setWorking(undefined);
  };
  /** Saved at once, and the app opens again so every screen agrees. Turning it off brings the usual screens back. */
  const setBeta = async (on: boolean) => {
    setWorking('save');
    try { await api.setBeta(on); location.reload(); } catch (e) { fail(e); setWorking(undefined); }
  };
  const save = async () => {
    setWorking('save');
    try { await api.saveAgent(toSend); onClose(); } catch (e) { fail(e); setWorking(undefined); }
  };

  return (
    <DialogBody>
      <DialogTitle>Settings</DialogTitle>
      <DialogContent className="settings-form">
        {!saved && !result && <Spinner label="Looking for agents" />}
        {saved && (
          <>
            <Field label="Agent for the AI steps">
              <RadioGroup value={choice.preset} onChange={(_, d) => change({ preset: d.value, model: d.value === saved.preset ? saved.model : undefined })}>
                {saved.agents.map(a => (
                  <Radio key={a.id} value={a.id} disabled={!a.version && a.id !== choice.preset}
                    label={<span className="agent-choice">{a.label}<span className="hint">{describe(a)}</span></span>} />
                ))}
                {saved.command && <Radio value={OWN} label={<span className="agent-choice">Your own command<span className="hint">{saved.command}</span></span>} />}
                <Radio value="none" label="None" />
              </RadioGroup>
            </Field>
            {agent && (
              <>
                <Field label="Sign in with">
                  <RadioGroup value={choice.signIn} onChange={(_, d) => change({ signIn: d.value as SignIn })}>
                    <Radio value="subscription" label={`Your ${agent.account}`} />
                    <Radio value="api-key" label={<span className="agent-choice">{agent.key}<span className="hint">{agent.keySet ? 'Set on this computer' : 'Not set on this computer'}</span></span>} />
                  </RadioGroup>
                </Field>
                {choice.signIn === 'subscription' && agent.version && !agent.signedIn && (
                  <div className="row"><Button onClick={() => void api.signIn(agent.id).catch(fail)}>Sign in</Button><span className="hint">Opens {agent.label}'s own sign-in.</span></div>
                )}
                <Field label="Model" hint={`Leave empty to use ${agent.label}'s default.`}>
                  <Input value={choice.model ?? ''} maxLength={80} onChange={(_, d) => change({ model: d.value })} />
                </Field>
              </>
            )}
            <Field label="Beta features" hint="Tries out what is new: the same controls for every chart, and the charts from the guides to pick from with no agent. The app opens again when you switch. Visuals made with it on work the same with it off.">
              <Switch checked={saved.beta} disabled={!!working} label={saved.beta ? 'On' : 'Off'} onChange={(_, d) => void setBeta(d.checked)} />
            </Field>
            {saved.overridden && <MessageBar intent="warning" layout="multiline"><MessageBarBody>This visual has its own forge.config.json. An agent set there is used instead.</MessageBarBody></MessageBar>}
          </>
        )}
        {working === 'check' && <Spinner size="tiny" label="Giving it a small task" />}
        {result && <MessageBar intent={result.ok ? 'success' : 'error'} layout="multiline"><MessageBarBody className="pre">{result.text}</MessageBarBody></MessageBar>}
      </DialogContent>
      <DialogActions>
        <Button disabled={!saved || !!working || choice.preset === 'none'} onClick={check}>Check it works</Button>
        <Button onClick={onClose}>Cancel</Button>
        <Button appearance="primary" disabled={!saved || !!working} onClick={save}>Save</Button>
      </DialogActions>
    </DialogBody>
  );
}
