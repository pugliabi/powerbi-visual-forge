import { Button, Checkbox, Field as Labelled, Input, Menu, MenuItem, MenuList, MenuPopover, MenuTrigger, Select, Subtitle2, Textarea, Tooltip } from '@fluentui/react-components';
import { AddRegular, ArrowLeftRegular, DeleteRegular, PositionBackwardRegular, PositionForwardRegular } from '@fluentui/react-icons';
import {
  fieldListProblem, isChartKind, isSettingRef, listOf, moveRegion, tidy, toId, updateRegion, type Aggregate, type Channel, type Chart, type ChartRegion, type ChartTemplate, type Color, type CustomRegion,
  type Field, type KpiRegion, type LayoutSpec, type Mark, type Region, type Setting, type ShapeRegion, type Style, type TextRegion, type ThemeColor,
} from '@visual-forge/spec';
import { useState, type ReactNode } from 'react';
import { BetaVegaProps, ChartPicker, templateOf } from './BetaChart.tsx';
import { regionLabel, settingsFor } from './Refine.tsx';
import { FieldList, TOOLS } from './Start.tsx';

/** `wait` holds the save back while someone types. */
type Commit = (spec: LayoutSpec, wait?: number) => void;
const TYPING = 600;

// ---- The whole visual ---------------------------------------------------------------------------

export function VisualProperties({ spec, commit, onSelect }: { spec: LayoutSpec; commit: Commit; onSelect(id: string): void }) {
  const [fields, setFields] = useState(spec.fields);
  const problem = fieldListProblem(fields);
  const editFields = (next: Field[]) => {
    setFields(next);
    const used = JSON.stringify(spec.regions);
    const gone = spec.fields.some(f => !next.some(n => n.id === f.id) && (used.includes(`"field":"${f.id}"`) || used.includes(`{{field:${f.id}}}`)));
    if (!fieldListProblem(next) && !gone) commit(tidy({ ...spec, fields: next }), TYPING);
  };
  const removedInUse = spec.fields.filter(f => !fields.some(n => n.id === f.id)).map(f => f.displayName);
  const size = (key: 'width' | 'height') => (
    <Labelled label={key === 'width' ? 'Width' : 'Height'}>
      <Input type="number" min={50} max={4000} value={String(spec.canvas[key])} onChange={(_, d) => {
        const n = Number(d.value);
        if (n >= 50 && n <= 4000) commit({ ...spec, canvas: { ...spec.canvas, [key]: n } }, TYPING);
      }} />
    </Labelled>
  );
  return (
    <>
      <Subtitle2 as="h2">This visual</Subtitle2>
      <p className="hint">Select a region on the canvas to change it.</p>
      <div className="region-list">
        {spec.regions.map(r => <Button key={r.id} size="small" appearance="subtle" onClick={() => onSelect(r.id)}>{regionLabel(r)}</Button>)}
      </div>
      <div className="pair">{size('width')}{size('height')}</div>
      <Subtitle2 as="h3">Fields</Subtitle2>
      <FieldList fields={fields} onChange={editFields} />
      {(problem || removedInUse.length > 0) && <p className="problem" role="alert">{problem ?? `${removedInUse.join(', ')} is still used on the canvas. Change those regions first.`}</p>}
      <Subtitle2 as="h3">Format pane</Subtitle2>
      <p className="hint">What report authors can change in Power BI.</p>
      <SettingList spec={spec} commit={commit} />
    </>
  );
}

const SETTING_KINDS: { type: Setting['type']; label: string; make(id: string): Setting }[] = [
  { type: 'toggle', label: 'Show or hide', make: id => ({ id, type: 'toggle', label: 'Show', default: true }) },
  { type: 'color', label: 'Color', make: id => ({ id, type: 'color', label: 'Color', default: { theme: 'accent1' } }) },
  { type: 'fontSize', label: 'Font size', make: id => ({ id, type: 'fontSize', label: 'Font size', default: 11, min: 6, max: 60 }) },
  { type: 'text', label: 'Text', make: id => ({ id, type: 'text', label: 'Text', default: '' }) },
  { type: 'number', label: 'Number', make: id => ({ id, type: 'number', label: 'Number', default: 0 }) },
];

function SettingList({ spec, commit, only }: { spec: LayoutSpec; commit: Commit; only?: string }) {
  const settings = only ? settingsFor(spec, only) : spec.settings ?? [];
  const set = (id: string, change: Partial<Setting>, wait = 0) => commit({ ...spec, settings: spec.settings!.map(s => (s.id === id ? ({ ...s, ...change } as Setting) : s)) }, wait);
  const used = (id: string) => JSON.stringify(spec.regions).includes(`"setting":"${id}"`) || JSON.stringify(spec.regions).includes(`{{setting:${id}}}`);
  return (
    <div className="settings">
      {settings.map(s => (
        <div className="setting" key={s.id}>
          <div className="row">
            <Input className="grow" size="small" aria-label="Setting label" value={s.label} onChange={(_, d) => d.value && set(s.id, { label: d.value }, TYPING)} />
            <Tooltip content={used(s.id) ? 'A region uses this setting' : `Remove ${s.label}`} relationship="label">
              <Button size="small" appearance="subtle" icon={<DeleteRegular />} disabled={used(s.id)} onClick={() => commit({ ...spec, settings: spec.settings!.filter(o => o.id !== s.id) })} />
            </Tooltip>
          </div>
          <div className="row">
            {s.type === 'toggle' && <Checkbox label="On by default" checked={s.default} onChange={(_, d) => set(s.id, { default: !!d.checked })} />}
            {s.type === 'color' && <ColorPick label={`Default of ${s.label}`} value={s.default} onChange={c => set(s.id, { default: c as string })} />}
            {(s.type === 'number' || s.type === 'fontSize') && (
              <Input className="grow" size="small" type="number" aria-label={`Default of ${s.label}`} value={String(s.default)}
                onChange={(_, d) => { const n = Number(d.value); if (d.value && (s.type === 'number' || (n >= 4 && n <= 200))) set(s.id, { default: n }, TYPING); }} />
            )}
            {s.type === 'text' && <Input className="grow" size="small" aria-label={`Default of ${s.label}`} value={s.default} onChange={(_, d) => set(s.id, { default: d.value }, TYPING)} />}
            {s.type === 'choice' && (
              <Select className="grow" size="small" aria-label={`Default of ${s.label}`} value={s.default} onChange={(_, d) => set(s.id, { default: d.value })}>
                {s.choices.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
              </Select>
            )}
            {!only && ['toggle', 'color', 'fontSize'].includes(s.type) && listOf(s.appliesTo).length < 2 && (
              <Select size="small" aria-label={`What ${s.label} controls`} value={listOf(s.appliesTo)[0] ?? ''} onChange={(_, d) => set(s.id, { appliesTo: d.value || undefined })}>
                <option value="">{s.type === 'toggle' ? 'Nothing yet' : 'Whole visual'}</option>
                {spec.regions.map(r => <option key={r.id} value={r.id}>{regionLabel(r)} ({r.id})</option>)}
              </Select>
            )}
          </div>
        </div>
      ))}
      <Menu>
        <MenuTrigger disableButtonEnhancement><Button size="small" appearance="subtle" icon={<AddRegular />}>Add a setting</Button></MenuTrigger>
        <MenuPopover><MenuList>
          {SETTING_KINDS.filter(k => !only || ['toggle', 'color', 'fontSize'].includes(k.type)).map(k => (
            <MenuItem key={k.type} onClick={() => {
              const made = k.make(toId(`${only ?? ''} ${k.type}`, (spec.settings ?? []).map(s => s.id)));
              commit({ ...spec, settings: [...(spec.settings ?? []), only ? { ...made, appliesTo: only } : made] });
            }}>{k.label}</MenuItem>
          ))}
        </MenuList></MenuPopover>
      </Menu>
    </div>
  );
}

// ---- One region ---------------------------------------------------------------------------------

interface RegionProps {
  spec: LayoutSpec; region: Region; agent?: boolean; commit: Commit;
  /** Beta: the chart guides as templates. Undefined with beta off. */
  templates?: ChartTemplate[];
  onRemove(): void; onDone(): void; onAsk(): void;
}

export function RegionProperties({ spec, region, agent, templates, commit, onRemove, onDone, onAsk }: RegionProps) {
  const set = (change: object, wait = 0) => commit(updateRegion(spec, region.id, r => ({ ...r, ...change }) as Region), wait);
  const replace = (next: Region) => commit(updateRegion(spec, region.id, () => next));
  return (
    <>
      <div className="row">
        <Tooltip content="Back to the whole visual" relationship="label"><Button size="small" appearance="subtle" icon={<ArrowLeftRegular />} onClick={onDone} /></Tooltip>
        <Subtitle2 as="h2" className="grow">{(templates && region.type === 'chart' && !region.chart && (templateOf(region, spec.fields, templates)?.title ?? 'Chart')) || regionLabel(region)}</Subtitle2>
        <Tooltip content="Move back" relationship="label"><Button size="small" appearance="subtle" icon={<PositionBackwardRegular />} onClick={() => commit(moveRegion(spec, region.id, -1))} /></Tooltip>
        <Tooltip content="Move forward" relationship="label"><Button size="small" appearance="subtle" icon={<PositionForwardRegular />} onClick={() => commit(moveRegion(spec, region.id, 1))} /></Tooltip>
        <Tooltip content={spec.regions.length > 1 ? 'Delete' : 'A visual needs at least one region'} relationship="label">
          <Button size="small" appearance="subtle" icon={<DeleteRegular />} disabled={spec.regions.length < 2} onClick={onRemove} />
        </Tooltip>
      </div>
      {region.type === 'text' && <TextProps region={region} set={set} fields={spec.fields} />}
      {region.type === 'kpi' && <KpiProps region={region} set={set} fields={spec.fields} />}
      {region.type === 'shape' && <ShapeProps region={region} set={set} />}
      {region.type === 'chart' && region.chart && (
        <ChartProps chart={region.chart} set={set} fields={spec.fields}
          picker={templates && (setMark => <ChartPicker spec={spec} region={region} templates={templates} onMark={setMark} replace={replace} />)} />
      )}
      {region.type === 'chart' && !region.chart && (templates
        ? <BetaVegaProps spec={spec} region={region} templates={templates} set={set} replace={replace} />
        : <VegaProps region={region} set={set} />)}
      {region.type === 'custom' && <CustomProps region={region} />}
      <Subtitle2 as="h3">Format pane</Subtitle2>
      <SettingList spec={spec} commit={commit} only={region.id} />
      {agent && (region.type === 'custom' || region.type === 'chart') && (
        <>
          <p className="hint">The assistant can draw what the chart types cannot, such as a gauge.</p>
          <Button onClick={onAsk}>{region.type === 'custom' ? 'Ask for a change' : 'Ask for something else here'}</Button>
        </>
      )}
    </>
  );
}

type Set = (change: object, wait?: number) => void;
const withStyle = (style: Style | undefined, change: Partial<Style>): { style: Style } => ({ style: { ...style, ...change } });

function TextProps({ region: r, set, fields }: { region: TextRegion; set: Set; fields: Field[] }) {
  return (
    <>
      <Labelled label="Text"><Textarea value={r.text} onChange={(_, d) => set({ text: d.value }, TYPING)} /></Labelled>
      <Menu>
        <MenuTrigger disableButtonEnhancement><Button size="small" appearance="subtle" icon={<AddRegular />}>Insert a field name</Button></MenuTrigger>
        <MenuPopover><MenuList>{fields.map(f => <MenuItem key={f.id} onClick={() => set({ text: `${r.text}{{field:${f.id}}}` })}>{f.displayName}</MenuItem>)}</MenuList></MenuPopover>
      </Menu>
      <div className="pair">
        <Pick label="Style" value={r.style?.role ?? 'body'} options={{ title: 'Title', subtitle: 'Subtitle', body: 'Body', caption: 'Caption' }} onChange={role => set(withStyle(r.style, { role: role as Style['role'] }))} />
        <AlignPick style={r.style} set={set} fallback="left" />
      </div>
      <Labelled label="Color"><ColorPick label="Color" value={r.style?.color} onChange={color => set(withStyle(r.style, { color }))} auto /></Labelled>
    </>
  );
}

function KpiProps({ region: r, set, fields }: { region: KpiRegion; set: Set; fields: Field[] }) {
  const measures = Object.fromEntries(fields.filter(f => f.kind === 'measure').map(f => [f.id, f.displayName]));
  return (
    <>
      <div className="pair">
        <Pick label="Measure" value={r.value.field} options={measures} onChange={field => set({ value: { ...r.value, field } })} />
        <Pick label="Show the" value={r.value.aggregate} options={{ sum: 'Sum', avg: 'Average', min: 'Lowest', max: 'Highest', first: 'First', last: 'Last' }}
          onChange={a => set({ value: { ...r.value, aggregate: a as Aggregate } })} />
      </div>
      <p className="hint">This adds up the rows the visual receives. It is wrong for ratios, distinct counts and other measures that cannot be added.</p>
      <Labelled label="Label"><Input value={r.label ?? ''} onChange={(_, d) => set({ label: d.value }, TYPING)} /></Labelled>
      <div className="pair">
        <AlignPick style={r.style} set={set} fallback="center" />
        <Labelled label="Color"><ColorPick label="Color" value={r.style?.color} onChange={color => set(withStyle(r.style, { color }))} auto /></Labelled>
      </div>
    </>
  );
}

function ShapeProps({ region: r, set }: { region: ShapeRegion; set: Set }) {
  return (
    <>
      <Pick label="Shape" value={r.shape} options={{ rect: 'Rectangle', ellipse: 'Ellipse', line: 'Line' }} onChange={shape => set({ shape })} />
      {r.shape === 'line' && <Pick label="Direction" value={r.direction ?? 'horizontal'} options={{ horizontal: 'Horizontal', vertical: 'Vertical', down: 'Falling', up: 'Rising' }} onChange={direction => set({ direction })} />}
      <Labelled label="Outline"><ColorPick label="Outline" value={r.stroke} onChange={stroke => set({ stroke })} auto /></Labelled>
      {r.shape !== 'line' && <Labelled label="Fill"><ColorPick label="Fill" value={r.fill} onChange={fill => set({ fill })} auto /></Labelled>}
      <Labelled label="Thickness"><Input type="number" min={0} max={40} value={String(r.strokeWidth ?? 1)} onChange={(_, d) => { const n = Number(d.value); if (d.value && n >= 0 && n <= 40) set({ strokeWidth: n }, TYPING); }} /></Labelled>
    </>
  );
}

const CHANNELS = { x: 'Horizontal axis', y: 'Vertical axis', color: 'Color by', size: 'Size', label: 'Labels' } as const;
type ChannelName = keyof typeof CHANNELS;

function ChartProps({ chart, set, fields, picker }: { chart: Chart; set: Set; fields: Field[]; picker?: false | ((setMark: (mark: Mark) => void) => ReactNode) }) {
  const put = (change: Partial<Chart>) => set({ chart: { ...chart, ...change } });
  const enc = chart.encoding;
  const isMeasure = (c?: Channel) => fields.find(f => f.id === c?.field)?.kind === 'measure';

  /** Bars lie down and columns stand up, so switching to or from bars swaps the axes. */
  const setMark = (mark: Mark) => {
    const categories = fields.filter(f => f.kind === 'category'), measure = fields.find(f => f.kind === 'measure')!;
    let { x, y, color, size, ...rest } = enc;
    if (mark === 'arc') return put({ mark, encoding: { ...rest, size: size ?? (isMeasure(x) ? x : y), color: color ?? (isMeasure(x) ? y : x) }, interactions: { select: chart.interactions?.select } });
    if (chart.mark === 'arc') { x = color ?? { field: categories[0]!.id }; y = size ?? { field: measure.id }; color = undefined; size = undefined; }
    const sideways = isMeasure(x) && !isMeasure(y);
    // A lollipop works both ways, so it stays as it is.
    if ((mark === 'bar') !== sideways && mark !== 'point' && mark !== 'lollipop' && !(isMeasure(x) && isMeasure(y))) [x, y] = [y, x];
    const brush = chart.interactions?.brush;
    put({ mark, encoding: { ...rest, x, y, ...(color ? { color } : {}), ...(size ? { size } : {}) }, interactions: { ...chart.interactions, ...(brush ? { brush: { ...brush, axis: isMeasure(x) ? 'y' : 'x' } } : {}) } });
  };
  const setChannel = (name: ChannelName, field: string) => {
    const { [name]: old, ...rest } = enc;
    put({ encoding: field ? { ...rest, [name]: { ...(old?.field === field ? old : {}), field } } : rest });
  };
  const names: ChannelName[] = chart.mark === 'arc' ? ['size', 'color', 'label'] : chart.mark === 'point' ? ['x', 'y', 'color', 'size', 'label'] : ['x', 'y', 'color', 'label'];
  const required = chart.mark === 'arc' ? ['size', 'color'] : ['x', 'y'];
  const axis = isMeasure(enc.x) ? 'y' : 'x';
  const along = fields.find(f => f.id === enc[axis]?.field);
  const canBrush = chart.mark !== 'arc' && along?.kind === 'category' && along.type !== 'text';
  const canSort = along?.type === 'text' && ['bar', 'column', 'lollipop'].includes(chart.mark);
  return (
    <>
      {picker ? picker(setMark) : <Pick label="Chart" value={chart.mark} options={Object.fromEntries(TOOLS.filter(t => isChartKind(t.kind)).map(t => [t.kind, t.label]))} onChange={m => setMark(m as Mark)} />}
      {names.map(n => (
        <Pick key={n} label={CHANNELS[n]} value={enc[n]?.field ?? ''} options={{ ...(required.includes(n) ? {} : { '': 'None' }), ...Object.fromEntries(fields.filter(f => (n === 'size' ? f.kind === 'measure' : true)).map(f => [f.id, f.displayName])) }}
          onChange={f => setChannel(n, f)} />
      ))}
      {canSort && (
        <Pick label="Order" value={enc[axis]!.sort ?? 'ascending'} options={{ '-value': 'Largest first', value: 'Smallest first', ascending: 'A to Z', descending: 'Z to A' }}
          onChange={sort => put({ encoding: { ...enc, [axis]: { ...enc[axis]!, sort: sort as Channel['sort'] } } })} />
      )}
      <Labelled label="Color"><ColorPick label="Color" value={chart.color} onChange={color => put({ color })} auto /></Labelled>
      <div className="checks">
        {chart.mark !== 'arc' && <Checkbox label="Axes" checked={chart.axes !== false} onChange={(_, d) => put({ axes: d.checked ? undefined : false })} />}
        {enc.color && <Checkbox label="Legend" checked={chart.legend ?? chart.axes !== false} onChange={(_, d) => put({ legend: !!d.checked })} />}
        <Checkbox label="Click filters the report" checked={chart.interactions?.select === 'point'} onChange={(_, d) => put({ interactions: { ...chart.interactions, select: d.checked ? 'point' : 'none' } })} />
        {canBrush && (
          <Checkbox label="Drag to filter a range" checked={!!chart.interactions?.brush} onChange={(_, d) => {
            const { brush: _b, ...rest } = chart.interactions ?? {};
            put({ interactions: d.checked ? { ...rest, brush: { axis, asFilter: true } } : rest });
          }} />
        )}
      </div>
    </>
  );
}

function VegaProps({ region: r, set }: { region: ChartRegion; set: Set }) {
  const [text, setText] = useState(() => JSON.stringify(r.vegaLite, null, 2));
  const [problem, setProblem] = useState<string>();
  return (
    <>
      <Labelled label="Vega-Lite" hint="Leave out data and size. Use field ids as field names." validationMessage={problem} validationState={problem ? 'error' : 'none'}>
        <Textarea className="code" rows={16} value={text} spellCheck={false} onChange={(_, d) => {
          setText(d.value);
          try {
            const vegaLite = JSON.parse(d.value) as unknown;
            if (!vegaLite || typeof vegaLite !== 'object' || Array.isArray(vegaLite)) throw new Error('This must be a JSON object.');
            setProblem(undefined);
            set({ vegaLite }, TYPING * 2);
          } catch (e) { setProblem((e as Error).message); }
        }} />
      </Labelled>
      <Checkbox label="Click filters the report" checked={r.interactions?.select === 'point'} onChange={(_, d) => set({ interactions: { select: d.checked ? 'point' : 'none' } })} />
    </>
  );
}

function CustomProps({ region: r }: { region: CustomRegion }) {
  return <p className="hint">Drawn by <code>{r.module}</code> in the project folder. You can edit that file by hand. It reads {r.fields?.join(', ') || 'no fields'}.</p>;
}

// ---- Small controls -----------------------------------------------------------------------------

function Pick({ label, value, options, onChange }: { label: string; value: string; options: Record<string, string>; onChange(v: string): void }) {
  return (
    <Labelled label={label}>
      <Select value={value} onChange={(_, d) => onChange(d.value)}>{Object.entries(options).map(([v, text]) => <option key={v} value={v}>{text}</option>)}</Select>
    </Labelled>
  );
}

const AlignPick = ({ style, set, fallback }: { style?: Style; set: Set; fallback: string }) => (
  <Pick label="Align" value={style?.align ?? fallback} options={{ left: 'Left', center: 'Center', right: 'Right' }} onChange={align => set(withStyle(style, { align: align as Style['align'] }))} />
);

const THEME_COLORS: Record<ThemeColor, string> = {
  accent1: 'Theme 1', accent2: 'Theme 2', accent3: 'Theme 3', accent4: 'Theme 4', accent5: 'Theme 5', accent6: 'Theme 6', accent7: 'Theme 7', accent8: 'Theme 8',
  foreground: 'Text', background: 'Background', muted: 'Muted', good: 'Good', bad: 'Bad',
};

/** Theme colors first. A fixed color is there, but it will not follow the report theme. */
function ColorPick({ label, value, onChange, auto }: { label: string; value?: Color; onChange(c: Color | undefined): void; auto?: boolean }) {
  const key = value === undefined ? '' : typeof value === 'string' ? '#' : isSettingRef(value) ? `=${value.setting}` : value.theme;
  return (
    <div className="row">
      <Select className="grow" aria-label={label} value={key} onChange={(_, d) => onChange(d.value === '' ? undefined : d.value === '#' ? '#118DFF' : d.value.startsWith('=') ? value : { theme: d.value as ThemeColor })}>
        {auto && <option value="">Automatic</option>}
        {isSettingRef(value) && <option value={key}>From setting "{value.setting}"</option>}
        {Object.entries(THEME_COLORS).map(([k, text]) => <option key={k} value={k}>{text}</option>)}
        <option value="#">Fixed color</option>
      </Select>
      {typeof value === 'string' && <input type="color" aria-label={`${label}, fixed color`} value={value.length === 4 ? value.replace(/[^#]/g, '$&$&') : value} onChange={e => onChange(e.target.value)} />}
    </div>
  );
}
