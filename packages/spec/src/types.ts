/** The layout spec (version 1): the contract between person, agent, preview and build. */

export type FieldType = 'date' | 'text' | 'number';

/** A field the preview and the test report put in a well. Power BI never shows it. */
export interface SampleField {
  displayName: string;
  /** Defaults to the well's type. */
  type?: FieldType;
  format?: string;
}

/** One well of the visual: a place in Power BI where fields are dropped. */
export interface Field {
  id: string;
  /** The well's name in Power BI, for example "Category" or "Measures". Never the name of a sample field. */
  displayName: string;
  kind: 'category' | 'measure';
  type: FieldType;
  optional?: boolean;
  /** Power BI style format string, for example "0.0%" or "$#,0". */
  format?: string;
  /**
   * How many fields the well takes. "one" is the default. "many" is fields side by side.
   * "hierarchy" is levels to drill through, for a category well only.
   */
  accepts?: 'one' | 'many' | 'hierarchy';
  /** Most fields a "many" or "hierarchy" well takes. Default 8 measures or 5 categories. */
  max?: number;
  /** The fields the preview and the test report put in the well. Without it, one field named after the well. */
  sample?: SampleField[];
}

/** One field in a well, as the visual receives it. `id` is the key of its values in a row. */
export interface Column extends Field {
  /** The id of the well it sits in. */
  well: string;
}

/** Fractions of the canvas, 0 to 1. */
export interface Box { x: number; y: number; w: number; h: number }

export type ThemeColor =
  | 'accent1' | 'accent2' | 'accent3' | 'accent4' | 'accent5' | 'accent6' | 'accent7' | 'accent8'
  | 'foreground' | 'background' | 'muted' | 'good' | 'bad';

export interface SettingRef { setting: string }
export type Color = string | { theme: ThemeColor } | SettingRef;
export type Size = number | SettingRef;

export interface Style {
  role?: 'title' | 'subtitle' | 'body' | 'caption';
  align?: 'left' | 'center' | 'right';
  bold?: boolean;
  color?: Color;
  background?: Color;
  fontSize?: Size;
}

export type Aggregate = 'sum' | 'avg' | 'min' | 'max' | 'first' | 'last';

interface RegionBase { id: string; box: Box; style?: Style }

export interface TextRegion extends RegionBase {
  type: 'text';
  /** May contain {{field:id}} (display name) and {{setting:id}}. */
  text: string;
}

export interface KpiRegion extends RegionBase {
  type: 'kpi';
  value: { field: string; aggregate: Aggregate };
  /** May contain the same tokens as a text region. */
  label?: string;
}

export interface ShapeRegion extends RegionBase {
  type: 'shape';
  shape: 'rect' | 'line' | 'ellipse';
  fill?: Color;
  stroke?: Color;
  strokeWidth?: number;
  /** Lines only. "down" runs top-left to bottom-right, "up" bottom-left to top-right. */
  direction?: 'horizontal' | 'vertical' | 'down' | 'up';
}

/** A lollipop is a bar drawn as a thin stem with a dot at the value. It lies down or stands up with its measure. */
export type Mark = 'bar' | 'column' | 'lollipop' | 'line' | 'area' | 'point' | 'arc';

export interface Channel {
  field: string;
  aggregate?: 'sum' | 'avg' | 'min' | 'max' | 'none';
  title?: string;
  /** "value" and "-value" sort a category axis by the measure on the other axis. */
  sort?: 'ascending' | 'descending' | 'value' | '-value';
  format?: string;
}

export interface Encoding {
  x?: Channel;
  y?: Channel;
  color?: Channel;
  size?: Channel;
  label?: Channel;
  tooltip?: Channel | Channel[];
}

export interface Interactions {
  select?: 'point' | 'none';
  /** Filters the report unless `asFilter` is false. */
  brush?: { axis: 'x' | 'y'; asFilter?: boolean };
}

export interface Chart {
  mark: Mark;
  encoding: Encoding;
  color?: Color;
  axes?: boolean;
  legend?: boolean;
  stack?: boolean;
  interactions?: Interactions;
}

export interface ChartRegion extends RegionBase {
  type: 'chart';
  chart?: Chart;
  /** A full Vega-Lite spec, used as-is after data, size and theme are injected. */
  vegaLite?: Record<string, unknown>;
  /** Only with vegaLite. A chart object carries its own interactions. */
  interactions?: Pick<Interactions, 'select'>;
}

export interface CustomRegion extends RegionBase {
  type: 'custom';
  /** Path of the module inside the project, for example "regions/gauge.ts". */
  module: string;
  /** Field ids the module reads. */
  fields?: string[];
  options?: Record<string, unknown>;
}

export type Region = TextRegion | KpiRegion | ShapeRegion | ChartRegion | CustomRegion;
export type RegionType = Region['type'];

interface SettingBase { id: string; label: string; appliesTo?: string | string[] }
export type Setting =
  | (SettingBase & { type: 'toggle'; default: boolean })
  | (SettingBase & { type: 'color'; default: string | { theme: ThemeColor } })
  | (SettingBase & { type: 'fontSize' | 'number'; default: number; min?: number; max?: number })
  | (SettingBase & { type: 'text'; default: string })
  | (SettingBase & { type: 'choice'; default: string; choices: { value: string; label: string }[] });

export interface LayoutSpec {
  $schema?: string;
  specVersion: 1;
  name: string;
  description?: string;
  /** One line from the agent on why it proposed this layout. */
  rationale?: string;
  canvas: { width: number; height: number };
  /** The wells. */
  fields: Field[];
  /** How Power BI hands over the data. Default "categorical" with a hierarchy well, or else "table". */
  dataMapping?: 'table' | 'categorical';
  regions: Region[];
  settings?: Setting[];
}

export type Gate = 'schema' | 'bindings' | 'layout' | 'settings' | 'lint';
export interface Issue { gate: Gate; path: string; message: string }

export type Value = string | number | boolean | Date | null;
export type Row = Record<string, Value>;
