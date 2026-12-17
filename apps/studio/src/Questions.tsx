import { Button, Input } from '@fluentui/react-components';
import { ArrowLeftRegular, SparkleRegular } from '@fluentui/react-icons';
import { useEffect, useRef, useState } from 'react';
import type { Question } from './api.ts';

/** Takes the user through a few questions, one at a time. Nothing is sent before the last step, so going back costs nothing. */
export function Questions({ questions, onDone }: { questions: Question[]; onDone(message: string): void }) {
  const [at, setAt] = useState(0);
  const [answers, setAnswers] = useState<(string | undefined)[]>([]);
  const [own, setOwn] = useState('');
  const q = questions[at];
  const card = useRef<HTMLDivElement>(null);
  useEffect(() => { card.current?.scrollIntoView({ block: 'end' }); }, [at]); // the last button must not hide below the edge

  const go = (to: number) => {
    setAt(to);
    // What was typed before shows up again. A button that was pressed is marked instead.
    const old = answers[to];
    setOwn(old && !questions[to]?.choices.includes(old) ? old : '');
  };
  const answer = (value: string | undefined) => {
    setAnswers(all => questions.map((_, i) => (i === at ? value?.trim() || undefined : all[i])));
    go(at + 1);
  };

  if (!q) {
    const given = questions.flatMap((x, i) => (answers[i] ? [{ question: x.question, answer: answers[i] }] : []));
    return (
      <div ref={card} className="questions" aria-label="Your answers" role="group">
        <strong>{given.length ? 'Your answers' : 'You skipped them all'}</strong>
        {given.map(g => <div key={g.question}><span className="hint">{g.question}</span><p>{g.answer}</p></div>)}
        <div className="row">
          <Button size="small" appearance="subtle" icon={<ArrowLeftRegular />} onClick={() => go(questions.length - 1)}>Back</Button>
          <Button size="small" appearance="primary" icon={<SparkleRegular />} disabled={!given.length}
            onClick={() => onDone(`Refine it with my answers:\n${given.map(g => `${g.question} ${g.answer}`).join('\n')}`)}>Refine with these answers</Button>
        </div>
      </div>
    );
  }
  return (
    <div ref={card} className="questions" aria-label={`Question ${at + 1} of ${questions.length}`} role="group">
      <span className="hint">Question {at + 1} of {questions.length}</span>
      <strong>{q.question}</strong>
      {q.choices.map(c => <Button key={c} size="small" appearance={answers[at] === c ? 'primary' : 'secondary'} onClick={() => answer(c)}>{c}</Button>)}
      <form className="row" onSubmit={e => { e.preventDefault(); if (own.trim()) answer(own); }}>
        <Input className="grow" size="small" aria-label="Another answer" placeholder="Or type your own" value={own} maxLength={300} onChange={(_, d) => setOwn(d.value)} />
        <Button size="small" type="submit" disabled={!own.trim()}>Next</Button>
      </form>
      <div className="row">
        {at > 0 && <Button size="small" appearance="subtle" icon={<ArrowLeftRegular />} onClick={() => go(at - 1)}>Back</Button>}
        <Button size="small" appearance="subtle" onClick={() => answer(undefined)}>Skip</Button>
      </div>
    </div>
  );
}
