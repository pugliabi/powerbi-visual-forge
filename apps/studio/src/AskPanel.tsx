import { Button, Subtitle2, Textarea, Tooltip } from '@fluentui/react-components';
import { ArrowUndoRegular, ChatAddRegular, ChatHelpRegular, DismissRegular, EyeRegular, ImageAddRegular, SendRegular, SparkleRegular } from '@fluentui/react-icons';
import { useEffect, useRef, useState } from 'react';
import { api, type ChatEntry } from './api.ts';
import type { Screen, Shared } from './App.tsx';
import { Questions } from './Questions.tsx';
import { TaskLog } from './TaskLog.tsx';

/** Something another screen typed for the user. A new id means a new one. */
export interface Seed { id: number; text?: string; error?: string; action?: Action }

/** Things the assistant does at the press of a button, with what the conversation shows for them. */
const ACTIONS = {
  review: { says: 'Check how it looks', call: api.review },
  moves: { says: 'Refine the layout from what I moved.', call: api.refineMoves },
  questions: { says: 'Refine it with questions', call: api.questions },
};
export type Action = keyof typeof ACTIONS;
interface Picture { name: string; data: string; url: string }

const PICTURES = ['image/png', 'image/jpeg', 'image/gif', 'image/webp'];
const HINTS: Record<Screen, { intro: string; example: string }> = {
  start: { intro: 'Describe the visual you want, add a picture of one, or ask which chart fits your data.', example: 'A line per region that I can drag across to filter the page' },
  candidates: { intro: 'Ask how these differ, or say what you would rather see.', example: 'Like the second one, but as bars' },
  refine: { intro: 'Move things on the canvas and let the assistant finish, answer a few questions, or say what to change. You can undo every change.', example: 'Put the total under the title' },
  build: { intro: 'Ask about building, testing or sharing the visual, or about an error.', example: 'How do I add this to my own report?' },
};

/** One conversation across all screens. The assistant answers, asks back, or changes the layout. */
export function AskPanel({ project, log, busy, run, go, openSettings, context, focus, setMode, screen, seed }: Shared & { screen: Screen; seed?: Seed }) {
  const [text, setText] = useState('');
  const [error, setAbout] = useState<string>();
  const [picture, setPicture] = useState<Picture>();
  const [over, setOver] = useState(false);
  const [sent, setSent] = useState<string>();
  const file = useRef<HTMLInputElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const turns = useRef<HTMLDivElement>(null);
  const { chat, agent, history } = project;

  useEffect(() => {
    if (!seed) return;
    if (seed.action) { void act(seed.action); return; }
    setText(seed.text ?? '');
    setAbout(seed.error);
    box.current?.focus();
  }, [seed]);
  useEffect(() => { turns.current?.scrollTo(0, turns.current.scrollHeight); }, [chat.length, sent]);

  const take = (f: File | undefined) => {
    if (!f) return;
    const refuse = (why: string) => void run(async () => { throw new Error(why); }, false);
    if (!PICTURES.includes(f.type)) return refuse('Use a PNG, JPEG, GIF or WebP picture.');
    if (f.size > 15 * 1024 * 1024) return refuse('That picture is too large. The limit is 15 MB.');
    const reader = new FileReader();
    reader.onload = () => { const url = String(reader.result); setPicture({ name: f.name, url, data: url.slice(url.indexOf(',') + 1) }); };
    reader.readAsDataURL(f);
  };

  const onStart = screen === 'start';
  const canSend = !!agent.name && !busy && (!!text.trim() || !!picture);
  const send = async (message = text) => {
    const { fields, sketch, flush } = context.current;
    setSent(message.trim() || 'Make a visual like this picture.');
    const ok = await run(async () => {
      if (flush && !(await flush())) throw new Error('Your last change could not be saved, so nothing was sent.');
      if (onStart && !fields) throw new Error('Fix the list of fields first.');
      const result = await api.ask({
        message, step: screen, regionId: focus?.id, error, ...(onStart ? { fields, sketch } : {}), image: picture && { name: picture.name, data: picture.data },
      });
      if (!result.ok) throw new Error(result.error);
      if (result.candidates.length) go('candidates');
      return api.project();
    }, false);
    setSent(undefined);
    if (!ok) return;
    setText(now => (now === message ? '' : now)); // keep what was typed since
    setPicture(undefined);
    setAbout(undefined);
  };

  const act = async (action: Action) => {
    setSent(ACTIONS[action].says);
    await run(async () => {
      const { flush } = context.current;
      if (flush && !(await flush())) throw new Error('Your last change could not be saved, so nothing was sent.');
      const result = await ACTIONS[action].call();
      if (!result.ok) throw new Error(result.error);
      return api.project();
    }, false);
    setSent(undefined);
  };

  const last = chat.at(-1);
  const reply = (c: ChatEntry) => c === last && !busy && (
    <>
      {c.choices && <div className="row">{c.choices.map(choice => <Button key={choice} size="small" onClick={() => void send(choice)}>{choice}</Button>)}</div>}
      {c.questions && <Questions key={chat.length} questions={c.questions} onDone={m => void send(m)} />}
      <div className="row">
        {c.did === 'changed' && c.version === history.versions && history.canUndo && !history.canRedo && (
          <Button size="small" icon={<ArrowUndoRegular />} onClick={() => void run(api.undo)}>Undo this change</Button>
        )}
        {c.did === 'proposed' && screen !== 'candidates' && project.candidates.length > 0 && <Button size="small" onClick={() => go('candidates')}>See the layouts</Button>}
        {c.next === 'test' && <Button size="small" onClick={() => { setMode('report'); go('refine'); }}>Try it in the test report</Button>}
        {c.next === 'build' && screen !== 'build' && <Button size="small" onClick={() => go('build')}>Go to Build and test</Button>}
      </div>
    </>
  );

  return (
    <aside className="ask" aria-label="Ask">
      <div className="ask-top">
        <Subtitle2 as="h2">Ask {agent.name?.replace(/^Your/, 'your') ?? 'the assistant'}</Subtitle2>
        {chat.length > 0 && (
          <Tooltip content="New conversation" relationship="label">
            <Button size="small" appearance="subtle" icon={<ChatAddRegular />} disabled={!!busy} onClick={() => void run(api.clearChat)} />
          </Tooltip>
        )}
      </div>
      <div className="turns" ref={turns} role="log">
        {!chat.length && !sent && <p className="hint">{agent.name ? HINTS[screen].intro : 'Describe a visual, show a picture of one, or ask for help at any step. This needs a coding agent, such as Claude Code, Codex or GitHub Copilot. Everything else works without one.'}</p>}
        {!agent.name && <Button className="start-self" onClick={openSettings}>Choose an agent</Button>}
        {chat.map((c, i) => <div key={i} className={`turn ${c.role}`}><p>{c.text}</p>{reply(c)}</div>)}
        {sent && <div className="turn user"><p>{sent}</p></div>}
        {busy === 'ask' && <TaskLog label={`${agent.name} is working on it`} log={log} />}
      </div>
      {agent.name && (screen === 'refine' || screen === 'build') && (
        <div className="actions" role="group" aria-label="Refine with the assistant">
          {screen === 'refine' && (
            <>
              <Button icon={<SparkleRegular />} appearance={project.moves ? 'primary' : 'secondary'} disabled={!!busy || !project.moves} onClick={() => void act('moves')}>
                Refine from my moves{project.moves ? ` (${project.moves})` : ''}
              </Button>
              {!project.moves && <span className="hint">Move or resize something on the canvas first.</span>}
              <Button icon={<ChatHelpRegular />} disabled={!!busy} onClick={() => void act('questions')}>Refine with questions</Button>
            </>
          )}
          <Button icon={<EyeRegular />} disabled={!!busy} onClick={() => void act('review')}>{ACTIONS.review.says}</Button>
        </div>
      )}
      <form className={`composer${over ? ' over' : ''}`} onSubmit={e => { e.preventDefault(); if (canSend) void send(); }}
        onDragOver={e => { e.preventDefault(); setOver(!!agent.name); }} onDragLeave={() => setOver(false)} onDrop={e => { e.preventDefault(); setOver(false); if (agent.name) take(e.dataTransfer.files[0]); }}>
        {focus && <div className="about"><span>About: {focus.label}</span></div>}
        {error && <div className="about"><span title={error}>About the error: {error}</span><Button size="small" appearance="subtle" aria-label="Leave the error out" icon={<DismissRegular />} onClick={() => setAbout(undefined)} /></div>}
        {picture && <div className="about"><img src={picture.url} alt="" /><span>{picture.name}</span><Button size="small" appearance="subtle" aria-label="Remove picture" icon={<DismissRegular />} onClick={() => setPicture(undefined)} /></div>}
        <Textarea ref={box} aria-label="Message" rows={3} value={text} disabled={!agent.name} placeholder={HINTS[screen].example} onChange={(_, d) => setText(d.value)}
          onPaste={e => { const f = [...e.clipboardData.files].find(x => PICTURES.includes(x.type)); if (f) { e.preventDefault(); take(f); } }}
          onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); if (canSend) void send(); } }} />
        <div className="row">
          <input ref={file} type="file" accept={PICTURES.join()} hidden onChange={e => { take(e.target.files?.[0]); e.target.value = ''; }} />
          <Tooltip content="Add a picture. You can also paste or drop one" relationship="label">
            <Button appearance="subtle" icon={<ImageAddRegular />} disabled={!agent.name} onClick={() => file.current!.click()} />
          </Tooltip>
          <div className="grow" />
          <Button type="submit" appearance="primary" icon={<SendRegular />} disabled={!canSend}>Send</Button>
        </div>
      </form>
    </aside>
  );
}
