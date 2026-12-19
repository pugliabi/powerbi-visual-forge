/**
 * Beta: the same controls for every chart, however it is drawn. A chart from a guide is used as a template: it is copied
 * and its fields are swapped for yours. Nothing here changes what a layout may hold, so it all works with beta off.
 */
import { Checkbox, Field as Labelled, Select, Textarea } from '@fluentui/react-components';
import {
  applyTemplate, brushAxis, fieldsUsed, fit, isChartKind, makeRegion, rebind, type ChartRegion, type ChartTemplate, type Field, type LayoutSpec, type Mark, type Region,
} from '@visual-forge/spec';
import { useEffect, useRef, useState } from 'react';
import { TOOLS } from './Start.tsx';

type Set = (change: object, wait?: number) => void;
const TYPING = 600;

/** A chart with its own fields taken out, so two charts drawn the same way look the same whatever they show. */
const shapeOf = (region: ChartRegion, fields: Field[]) =>
  JSON.stringify(rebind(region.chart ?? region.vegaLite, new Map(fieldsUsed(region, fields).map((f, i) => [f.id, `#${i}:${f.kind}:${f.type}`]))));
export const templateOf = (region: ChartRegion, fields: Field[], templates: ChartTemplate[]) => {
  const shape = shapeOf(region, fields);
  return templates.find(t => shapeOf(t.region, t.fields) === shape);
};

/** The fields in the order to hand them out: what the chart shows now comes first, so a new chart keeps showing it. */
const inUseFirst = (region: ChartRegion, fields: Field[]) => {
  const used = fieldsUsed(region, fields);
  return [...used, ...fields.filter(f => !used.includes(f))];
};

export function ChartPicker({ spec, region, templates, onMark, replace }: { spec: LayoutSpec; region: ChartRegion; templates: ChartTemplate[]; onMark?(mark: Mark): void; replace(next: Region): void }) {
  const known = region.chart ? undefined : templateOf(region, spec.fields, templates);
  const value = region.chart ? `mark:${region.chart.mark}` : known ? `guide:${known.name}` : 'own';
  const fields = inUseFirst(region, spec.fields);
  const pick = (next: string) => {
    const [from, name] = next.split(':') as [string, string];
    if (from === 'mark') {
      if (onMark) onMark(name as Mark);
      else replace({ ...makeRegion({ kind: name as Mark, box: region.box }, fields, []), id: region.id });
    } else if (from === 'guide') {
      const made = applyTemplate(templates.find(t => t.name === name)!, fields, region);
      if (made) replace(made);
    }
  };
  return (
    <Labelled label="Chart">
      <Select value={value} onChange={(_, d) => pick(d.value)}>
        {value === 'own' && <option value="own">Your own chart</option>}
        <optgroup label="Basic">
          {TOOLS.filter(t => isChartKind(t.kind)).map(t => <option key={t.kind} value={`mark:${t.kind}`}>{t.label}</option>)}
        </optgroup>
        <optgroup label="From the chart guides">
          {templates.map(t => {
            const fitted = fit(t, fields);
            const missing = 'missing' in fitted ? fitted.missing : undefined;
            return <option key={t.name} value={`guide:${t.name}`} disabled={!!missing} title={t.about}>{t.title}{missing ? ` (needs ${missing})` : ''}</option>;
          })}
        </optgroup>
      </Select>
    </Labelled>
  );
}

/** One list per field the chart shows. Choosing a field the chart shows elsewhere makes the two change places. */
function FieldSwaps({ spec, region, roles, set }: { spec: LayoutSpec; region: ChartRegion; roles?: Field[]; set: Set }) {
  const used = fieldsUsed(region, spec.fields);
  const swap = (from: Field, to: string) => {
    const swaps = new Map([[from.id, to]]);
    if (used.some(f => f.id === to)) swaps.set(to, from.id);
    set(region.chart ? { chart: rebind(region.chart, swaps) } : { vegaLite: rebind(region.vegaLite, swaps) });
  };
  const sort = (f: Field) => (f.kind === 'measure' ? 'Measure' : f.type === 'date' ? 'Date' : f.type === 'text' ? 'Text field' : 'Number to group by');
  return (
    <>
      {used.map((f, i) => (
        <Labelled key={f.id} label={roles?.[i] ? `In place of ${roles[i]!.displayName}` : sort(f)}>
          <Select value={f.id} onChange={(_, d) => swap(f, d.value)}>
            {spec.fields.filter(o => o.kind === f.kind && o.type === f.type).map(o => <option key={o.id} value={o.id}>{o.displayName}</option>)}
          </Select>
        </Labelled>
      ))}
    </>
  );
}

export function BetaVegaProps({ spec, region, templates, set, replace }: { spec: LayoutSpec; region: ChartRegion; templates: ChartTemplate[]; set: Set; replace(next: Region): void }) {
  const known = templateOf(region, spec.fields, templates);
  const axis = brushAxis(region, spec.fields);
  return (
    <>
      <ChartPicker spec={spec} region={region} templates={templates} replace={replace} />
      {known && <p className="hint">{known.about}</p>}
      <FieldSwaps spec={spec} region={region} roles={known?.fields} set={set} />
      <div className="checks">
        <Checkbox label="Click filters the report" checked={region.interactions?.select === 'point'} onChange={(_, d) => set({ interactions: { ...region.interactions, select: d.checked ? 'point' : 'none' } })} />
        {axis && (
          <Checkbox label="Drag to filter a range" checked={!!region.interactions?.brush} onChange={(_, d) => {
            const { brush: _b, ...rest } = region.interactions ?? {};
            set({ interactions: d.checked ? { ...rest, brush: { axis, asFilter: true } } : rest });
          }} />
        )}
      </div>
      <details className="advanced">
        <summary>Advanced: edit the Vega-Lite</summary>
        <VegaText region={region} set={set} />
      </details>
    </>
  );
}

/** The chart as text. It follows changes made with the controls above, and keeps what is being typed otherwise. */
function VegaText({ region, set }: { region: ChartRegion; set: Set }) {
  const saved = JSON.stringify(region.vegaLite);
  const typed = useRef(saved);
  const [text, setText] = useState(() => JSON.stringify(region.vegaLite, null, 2));
  const [problem, setProblem] = useState<string>();
  useEffect(() => {
    if (saved === typed.current) return;
    typed.current = saved;
    setText(JSON.stringify(JSON.parse(saved), null, 2));
    setProblem(undefined);
  }, [saved]);
  return (
    <Labelled label="Vega-Lite" hint="Leave out data and size. Use field ids as field names." validationMessage={problem} validationState={problem ? 'error' : 'none'}>
      <Textarea className="code" rows={14} value={text} spellCheck={false} onChange={(_, d) => {
        setText(d.value);
        try {
          const vegaLite = JSON.parse(d.value) as unknown;
          if (!vegaLite || typeof vegaLite !== 'object' || Array.isArray(vegaLite)) throw new Error('This must be a JSON object.');
          setProblem(undefined);
          typed.current = JSON.stringify(vegaLite);
          set({ vegaLite }, TYPING * 2);
        } catch (e) { setProblem((e as Error).message); }
      }} />
    </Labelled>
  );
}
