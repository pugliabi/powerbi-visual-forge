/** PreviewAdapter: a fake Power BI host that builds the same KernelContext the real adapter builds. */
import { darkTheme, highContrastTheme, lightTheme, type KernelContext, type Theme } from '@visual-forge/kernel';
import type { ThemeName } from './messages.ts';
import type { PretendReport } from './report.ts';

export const themes: Record<ThemeName, Theme> = { light: lightTheme, dark: darkTheme, contrast: highContrastTheme };

export interface AdapterOptions {
  report: PretendReport;
  viewport: { width: number; height: number };
  theme: ThemeName;
  settings: Record<string, unknown>;
  empty: boolean;
  /** Something changed that the companions, or the visual too, should react to. */
  changed(what: 'companions' | 'all', event: string, detail: string): void;
  tooltip(at: { x: number; y: number; items: { name: string; value: string }[] } | undefined): void;
  menu(at: { x: number; y: number; row: number | null }): void;
  rendered(): void;
}

export function previewContext(o: AdapterOptions): KernelContext {
  const { report } = o;
  const shown = (v: Date | number) => (v instanceof Date ? v.toLocaleDateString() : String(Math.round(v * 100) / 100));
  return {
    rows: o.empty ? [] : report.visualRows(),
    fields: o.empty ? [] : report.fields,
    viewport: o.viewport,
    theme: themes[o.theme],
    settings: o.settings,
    ranges: { ...report.ranges },
    // After a drill the rows are new ones, so nothing is picked.
    ...(report.takeReset() ? { selected: [] } : {}),
    select(rows, multi) {
      // Drill mode: Power BI takes the click on a data point as "drill into this one".
      if (report.drillMode && report.canDrillDown && rows.length) {
        report.drillInto(rows[0]!);
        o.changed('all', 'drill down', report.level);
        return;
      }
      const hadBar = report.bar !== undefined;
      report.selectInVisual(rows, multi);
      o.changed(hadBar ? 'all' : 'companions', 'select', `${rows.length} row${rows.length === 1 ? '' : 's'}${multi ? ', multi-select' : ''}`);
    },
    clearSelection() { report.clearVisual(); o.changed('companions', 'clearSelection', ''); },
    applyRangeFilter(id, min, max) { report.setRange(id, [min, max]); o.changed('companions', 'applyRangeFilter', `${id}: ${shown(min)} to ${shown(max)}`); },
    clearFilter(id) { report.setRange(id); o.changed('companions', 'clearFilter', id); },
    showTooltip(_row, x, y, items) { o.tooltip({ x, y, items: items ?? [] }); },
    hideTooltip() { o.tooltip(undefined); },
    showContextMenu(row, x, y) { o.menu({ x, y, row }); },
    signalRendered: o.rendered,
  };
}
