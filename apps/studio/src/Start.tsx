import { Button, Input, Select, Title3, Tooltip } from '@fluentui/react-components';
import {
  AddRegular, BoxRegular, CircleRegular, CursorRegular, DataAreaRegular, DataBarHorizontalRegular, DataBarVerticalRegular, DataLineRegular, DataPieRegular,
  DataScatterRegular, DeleteRegular, TextBulletListRegular, NumberSymbolSquareRegular, RectangleLandscapeRegular, SubtractRegular, TextFontRegular, TextTRegular, type FluentIcon,
} from '@fluentui/react-icons';
import { fieldListProblem, toId, type Field, type Sketch, type SketchKind, type SketchShape } from '@visual-forge/spec';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { api } from './api.ts';
import type { Shared } from './App.tsx';
import { BoxLayer } from './BoxLayer.tsx';

export const TOOLS: { kind: SketchKind; label: string; icon: FluentIcon }[] = [
  { kind: 'line', label: 'Line chart', icon: DataLineRegular },
  { kind: 'bar', label: 'Bar chart', icon: DataBarHorizontalRegular },
  { kind: 'column', label: 'Column chart', icon: DataBarVerticalRegular },
  { kind: 'lollipop', label: 'Lollipop chart', icon: TextBulletListRegular },
  { kind: 'area', label: 'Area chart', icon: DataAreaRegular },
  { kind: 'point', label: 'Scatter chart', icon: DataScatterRegular },
  { kind: 'arc', label: 'Donut chart', icon: DataPieRegular },
  { kind: 'title', label: 'Title', icon: TextFontRegular },
  { kind: 'text', label: 'Text', icon: TextTRegular },
  { kind: 'kpi', label: 'Big number', icon: NumberSymbolSquareRegular },
  { kind: 'rect', label: 'Rectangle', icon: RectangleLandscapeRegular },
  { kind: 'ellipse', label: 'Ellipse', icon: CircleRegular },
  { kind: 'rule', label: 'Line', icon: SubtractRegular },
  { kind: 'box', label: 'Anything (say what in a note)', icon: BoxRegular },
];
/** The canvas shape, as big as its space allows. */
export const paperStyle = (c: { width: number; height: number }) => ({ aspectRatio: `${c.width} / ${c.height}`, '--ratio': c.width / c.height }) as CSSProperties;
const labelOf = (kind: SketchKind) => TOOLS.find(t => t.kind === kind)!.label.replace(/ \(.*/, '');

export function Start({ project, busy, go, run, context, keep, openAsk }: Shared) {
  const saved = JSON.stringify(project.spec.fields);
  const { draft } = project;
  const [fields, setFields] = useState<Field[]>(draft?.fields && draft.fieldsFrom === saved ? draft.fields : project.spec.fields);
  const [shapes, setShapes] = useState<SketchShape[]>(draft?.shapes ?? []);
  const [tool, setTool] = useState<SketchKind | undefined>('line');
  const [selected, setSelected] = useState<string>();
  // New fields in the layout win. The same ones again do not, or every refresh would undo what is being typed.
  const from = useRef(saved);
  useEffect(() => { if (from.current !== saved) { from.current = saved; setFields(JSON.parse(saved) as Field[]); } }, [saved]);
  const first = useRef(true);
  useEffect(() => { if (first.current) first.current = false; else keep({ fields, fieldsFrom: from.current, shapes }); }, [fields, shapes, keep]);

  const problem = fieldListProblem(fields);
  const sketch: Sketch = { canvas: project.spec.canvas, shapes };
  const shape = shapes.find(s => s.id === selected);
  const edit = (id: string, change: Partial<SketchShape>) => setShapes(all => all.map(s => (s.id === id ? { ...s, ...change } : s)));
  const remove = (id: string) => { setShapes(all => all.filter(s => s.id !== id)); setSelected(undefined); };

  const useSketch = async () => { if (await run(() => api.useSketch(sketch, fields))) go('refine'); };
  // The Ask panel sends these along, saved or not.
  useEffect(() => { context.current.fields = problem ? undefined : fields; context.current.sketch = shapes.length ? sketch : undefined; });

  return (
    <div className="start">
      <section className="panel fields-panel">
        <Title3 as="h1">What data does it take?</Title3>
        <p className="hint">These become the field wells in Power BI. The preview uses sample numbers.</p>
        <FieldList fields={fields} onChange={setFields} />
        {problem && <p className="problem" role="alert">{problem}</p>}
      </section>

      <section className="panel sketch-panel">
        <Title3 as="h1">Sketch it</Title3>
        <p className="hint">Pick a shape, then drag on the canvas. Or say what you want in the Ask panel, which sees your sketch too.</p>
        <div className="tools" role="toolbar" aria-label="Shapes">
          <Tooltip content="Select and move" relationship="label">
            <Button appearance={tool ? 'subtle' : 'primary'} icon={<CursorRegular />} aria-pressed={!tool} onClick={() => setTool(undefined)} />
          </Tooltip>
          {TOOLS.map(({ kind, label, icon: Icon }) => (
            <Tooltip key={kind} content={label} relationship="label">
              <Button appearance={tool === kind ? 'primary' : 'subtle'} icon={<Icon />} aria-pressed={tool === kind} onClick={() => { setTool(kind); setSelected(undefined); }} />
            </Tooltip>
          ))}
        </div>
        <div className="stage">
          <div className="paper" style={paperStyle(project.spec.canvas)}>
            {!shapes.length && <p className="paper-hint">Drag here to draw your first shape</p>}
            <BoxLayer label="Sketch" items={shapes.map(s => ({ id: s.id, label: s.note || labelOf(s.kind), box: s.box, content: <Doodle shape={s} /> }))}
              selected={selected} onSelect={setSelected} onChange={(id, box) => edit(id, { box })} onDelete={remove} drawing={!!tool}
              onDraw={(box, direction) => {
                const id = crypto.randomUUID();
                setShapes(all => [...all, { id, kind: tool!, box, ...(tool === 'rule' ? { direction } : {}) }]);
                setSelected(id);
                setTool(undefined);
              }} />
          </div>
        </div>
        <div className="row">
          {shape ? (
            <>
              <Input className="grow" aria-label="Note" value={shape.note ?? ''} maxLength={200} onChange={(_, d) => edit(shape.id, { note: d.value })}
                placeholder={['title', 'text', 'kpi'].includes(shape.kind) ? 'Wording' : 'Note for the assistant, such as "target as a dashed line"'} />
              <Button icon={<DeleteRegular />} onClick={() => remove(shape.id)}>Delete</Button>
            </>
          ) : <span className="grow" />}
          {project.agent.name && <Button disabled={!shapes.length || !!problem || !!busy} onClick={() => openAsk({ text: 'Show me layouts based on my sketch.' })}>Ask for ideas</Button>}
          <Button appearance="primary" disabled={!shapes.length || !!problem || !!busy} onClick={useSketch}>Use this layout</Button>
        </div>
      </section>
    </div>
  );
}

const KINDS = { date: 'Date', text: 'Text', number: 'Number to group by', measure: 'Measure' } as const;
type Kind = keyof typeof KINDS;

export function FieldList({ fields, onChange }: { fields: Field[]; onChange(f: Field[]): void }) {
  const edit = (i: number, f: Field) => onChange(fields.map((old, n) => (n === i ? f : old)));
  const kindOf = (f: Field): Kind => (f.kind === 'measure' ? 'measure' : f.type);
  const withKind = (f: Field, k: Kind): Field => ({ ...f, kind: k === 'measure' ? 'measure' : 'category', type: k === 'measure' ? 'number' : k });
  return (
    <div className="fields">
      {fields.map((f, i) => (
        <div className="row" key={f.id}>
          <Input className="grow" aria-label="Field name" value={f.displayName} onChange={(_, d) => edit(i, { ...f, displayName: d.value })} />
          <Select aria-label={`Type of ${f.displayName}`} value={kindOf(f)} onChange={(_, d) => edit(i, withKind(f, d.value as Kind))}>
            {Object.entries(KINDS).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
          </Select>
          <Tooltip content={`Remove ${f.displayName}`} relationship="label">
            <Button appearance="subtle" icon={<DeleteRegular />} onClick={() => onChange(fields.filter((_, n) => n !== i))} />
          </Tooltip>
        </div>
      ))}
      <Button appearance="subtle" icon={<AddRegular />} disabled={fields.length >= 11} onClick={() => {
        // Ids are the data roles saved in reports, so a rename never changes them.
        const displayName = `Field ${fields.length + 1}`;
        onChange([...fields, { id: toId(displayName, fields.map(f => f.id)), displayName, kind: 'measure', type: 'number' }]);
      }}>Add a field</Button>
    </div>
  );
}

/** A hand-drawn stand-in for each shape, so a sketch reads as a sketch. */
export function Doodle({ shape }: { shape: SketchShape }) {
  const d: Partial<Record<SketchKind, string>> = {
    line: 'M4 78 L22 52 L38 60 L58 28 L74 40 L96 14', area: 'M4 96 L4 70 L26 48 L46 58 L68 26 L96 38 L96 96 Z',
    bar: 'M4 8 H86 V24 H4 Z M4 40 H62 V56 H4 Z M4 72 H38 V88 H4 Z', lollipop: 'M4 16 H82 M4 50 H58 M4 84 H34',
    column: 'M8 96 V44 H26 V96 Z M40 96 V14 H58 V96 Z M72 96 V58 H90 V96 Z',
    point: 'M18 70 h.1 M32 48 h.1 M47 58 h.1 M58 30 h.1 M74 38 h.1 M86 16 h.1', arc: 'M50 8 A42 42 0 1 1 49.900 8 M50 30 A20 20 0 1 0 50.100 30 M50 8 V30 M92 50 H70',
    rect: 'M1 1 H99 V99 H1 Z', box: 'M1 1 H99 V99 H1 Z', ellipse: 'M50 1 A49 49 0 1 1 49.900 1',
  };
  const rule = { horizontal: 'M0 50 H100', vertical: 'M50 0 V100', down: 'M0 0 L100 100', up: 'M0 100 L100 0' }[shape.direction ?? 'horizontal'];
  if (['title', 'text', 'kpi'].includes(shape.kind)) {
    return <div className={`doodle-text ${shape.kind}`}>{shape.kind === 'kpi' ? <><b>123K</b><small>{shape.note || 'Total'}</small></> : shape.note || (shape.kind === 'title' ? 'Title' : 'Text')}</div>;
  }
  return (
    <svg className={`doodle ${shape.kind}`} viewBox="0 0 100 100" preserveAspectRatio={shape.kind === 'arc' ? 'xMidYMid meet' : 'none'} aria-hidden>
      <path d={shape.kind === 'rule' ? rule : d[shape.kind]} vectorEffect="non-scaling-stroke" />
      {shape.kind === 'lollipop' && <path d="M82 16 h.1 M58 50 h.1 M34 84 h.1" vectorEffect="non-scaling-stroke" style={{ strokeWidth: 12 }} />}
    </svg>
  );
}
