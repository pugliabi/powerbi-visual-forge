import type { Field, LayoutSpec, Region, Row } from '@visual-forge/spec';

/** A field as the host bound it. In a well that takes several fields, `well` is the well's id and `id` is "measures_1", "measures_2". */
export type BoundField = Field & { well?: string };

export interface Theme {
  /** Data colours, in order. accent1 is palette[0]. */
  palette: string[];
  foreground: string;
  background: string;
  muted: string;
  good: string;
  bad: string;
  font: string;
  highContrast: boolean;
}

export interface TooltipItem { name: string; value: string; color?: string }

/** A row as the host delivers it: field ids as keys, plus its position in the delivered table. */
export type KernelRow = Row & { __row: number };

/** Everything the kernel knows about its surroundings. */
export interface KernelContext {
  rows: KernelRow[];
  /** The fields that are bound right now, one for each field dropped in a well. An optional well with no field is left out. */
  fields: BoundField[];
  /**
   * The same fields by well id, in the order they sit in the well. The kernel fills this in.
   * A hierarchy well holds the levels shown right now, so it changes as the user drills.
   */
  wells?: Record<string, BoundField[]>;
  viewport: { width: number; height: number };
  theme: Theme;
  settings: Record<string, unknown>;
  /** Range filters in force, so a brush survives a redraw or a saved report. Keyed by field id. */
  ranges?: Record<string, [Date | number, Date | number] | undefined>;
  /**
   * From a host: rows selected according to the host, when the selection outlives the visual. Left out when it does not say.
   * To a custom region: the rows picked in this visual, empty when nothing is.
   */
  selected?: number[];
  select(rowIndexes: number[], multi: boolean): void;
  clearSelection(): void;
  applyRangeFilter(fieldId: string, min: Date | number, max: Date | number): void;
  clearFilter(fieldId: string): void;
  /** `items` is what the mark shows. It differs from the row when a mark sums several rows. */
  showTooltip(rowIndex: number, x: number, y: number, items?: TooltipItem[]): void;
  hideTooltip(): void;
  /** `null` means the click was not on a data point. */
  showContextMenu(rowIndex: number | null, x: number, y: number): void;
  signalRendered(): void;
}

export interface RegionModule {
  render(el: HTMLElement, region: Region, ctx: KernelContext): void;
}
export type RegionModules = Record<string, RegionModule>;

/** What the region renderers share for one draw. */
export interface Env {
  spec: LayoutSpec;
  ctx: KernelContext;
  fields: Map<string, Field>;
  /** The bound fields of each well. */
  wells: Record<string, BoundField[]>;
  /** Rows the user has picked in this visual. Empty means nothing is picked. */
  picked: ReadonlySet<number>;
}

const FONT = '"Segoe UI", wf_segoe-ui_normal, helvetica, arial, sans-serif';
const PALETTE = ['#118DFF', '#12239E', '#E66C37', '#6B007B', '#E044A7', '#744EC2', '#D9B300', '#D64550'];

export const lightTheme: Theme = {
  palette: PALETTE, foreground: '#252423', background: '#FFFFFF', muted: '#8A8886', good: '#1AAB40', bad: '#D64554', font: FONT, highContrast: false,
};
export const darkTheme: Theme = {
  palette: ['#4DA8FF', '#8FA2FF', '#F2905F', '#C77BD6', '#F07CC4', '#A88CE8', '#EBCB3D', '#EF7781'],
  foreground: '#F3F2F1', background: '#1F1F1F', muted: '#A19F9D', good: '#54D47A', bad: '#F1707B', font: FONT, highContrast: false,
};
export const highContrastTheme: Theme = {
  palette: Array(8).fill('#FFFF00'), foreground: '#FFFF00', background: '#000000', muted: '#FFFF00', good: '#FFFF00', bad: '#FFFF00', font: FONT, highContrast: true,
};
