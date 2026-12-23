/** Types of the bundled kernel. The bundle is made from packages/kernel at build time. */
export interface KernelField { id: string; displayName: string; kind: "category" | "measure"; type: "date" | "text" | "number"; optional?: boolean; format?: string; /** The well a field sits in, when the well takes several. */ well?: string }
export type KernelRow = Record<string, any> & { __row: number };
export interface Theme { palette: string[]; foreground: string; background: string; muted: string; good: string; bad: string; font: string; highContrast: boolean }
export interface KernelContext {
    rows: KernelRow[];
    fields: KernelField[];
    viewport: { width: number; height: number };
    theme: Theme;
    settings: Record<string, unknown>;
    ranges?: Record<string, [Date | number, Date | number] | undefined>;
    selected?: number[];
    select(rowIndexes: number[], multi: boolean): void;
    clearSelection(): void;
    applyRangeFilter(fieldId: string, min: Date | number, max: Date | number): void;
    clearFilter(fieldId: string): void;
    showTooltip(rowIndex: number, x: number, y: number, items?: { name: string; value: string; color?: string }[]): void;
    hideTooltip(): void;
    showContextMenu(rowIndex: number | null, x: number, y: number): void;
    signalRendered(): void;
}
export function render(container: HTMLElement, spec: unknown, ctx: KernelContext, modules?: Record<string, unknown>): void;
export function resetSelection(container: HTMLElement): void;
export function destroy(container: HTMLElement): void;
