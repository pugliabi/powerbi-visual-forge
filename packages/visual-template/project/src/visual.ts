/** PowerBIAdapter: turns the Power BI visual API into a KernelContext. Drawing lives in the kernel, never here. */
import powerbi from "powerbi-visuals-api";
import "./../style/visual.less";
import { destroy, KernelContext, KernelField, KernelRow, render, resetSelection, Theme } from "./../vendor/kernel";
import regions from "./../vendor/regions";
import { ReportFilters, targetOf } from "./filters";
import { filtersReport, spec } from "./generated";
import { settingValues, formattingModel } from "./settings";

import DataView = powerbi.DataView;
import DataViewTable = powerbi.DataViewTable;
import ISelectionId = powerbi.visuals.ISelectionId;
import ISelectionManager = powerbi.extensibility.ISelectionManager;
import IVisual = powerbi.extensibility.visual.IVisual;
import IVisualHost = powerbi.extensibility.visual.IVisualHost;
import VisualConstructorOptions = powerbi.extensibility.visual.VisualConstructorOptions;
import VisualUpdateOptions = powerbi.extensibility.visual.VisualUpdateOptions;

export class Visual implements IVisual {
    private readonly host: IVisualHost;
    private readonly root: HTMLElement;
    private readonly selection: ISelectionManager;
    private settings: Record<string, unknown> = {};

    constructor(options: VisualConstructorOptions) {
        this.host = options.host;
        this.selection = this.host.createSelectionManager();
        this.root = document.createElement("div");
        options.element.appendChild(this.root);
        // Another visual took over the selection, so ours is gone.
        this.selection.registerOnSelectCallback(ids => { if (!ids.length) resetSelection(this.root); });
    }

    public update(options: VisualUpdateOptions): void {
        const events = this.host.eventService;
        events.renderingStarted(options);
        let open = true;
        try {
            const dataView: DataView | undefined = options.dataViews?.[0];
            this.settings = settingValues(dataView?.metadata?.objects?.settings);
            const context = this.context(dataView, options, () => {
                if (open) { open = false; events.renderingFinished(options); }
            });
            render(this.root, spec, context, regions);
        } catch (error) {
            open = false;
            events.renderingFailed(options, String(error));
        }
    }

    public getFormattingModel(): powerbi.visuals.FormattingModel {
        return formattingModel(spec.settings ?? [], this.settings, c => this.hex(c));
    }

    public destroy(): void {
        destroy(this.root);
    }

    private context(dataView: DataView | undefined, options: VisualUpdateOptions, rendered: () => void): KernelContext {
        const table = dataView?.table;
        const bound = boundColumns(table);
        const rows = readRows(table, bound);
        const targets = new Map(bound.filter(b => b.field.kind === "category").map(b => [b.field.id, targetOf(b.column)]));
        const filters = new ReportFilters(this.host, targets, options.jsonFilters);
        const ids = new Map<number, ISelectionId>();
        const idOf = (row: number): ISelectionId => {
            let id = ids.get(row);
            if (!id) { id = this.host.createSelectionIdBuilder().withTable(table, row).createSelectionId(); ids.set(row, id); }
            return id;
        };
        // False on a dashboard tile, where clicks must do nothing.
        const interactive = this.host.hostCapabilities?.allowInteractions !== false;
        return {
            rows,
            fields: bound.map(b => b.field),
            viewport: { width: options.viewport.width, height: options.viewport.height },
            theme: this.theme(),
            settings: this.settings,
            ranges: filters.ranges,
            selected: filtersReport ? filters.selectedRows(rows) : undefined,
            // Power BI ignores selections from a visual that can filter, so there a click is a filter too.
            select: (picked, multi) => {
                if (!interactive) return;
                if (filtersReport) filters.select(picked.map(i => rows[i]), multi);
                else this.selection.select(picked.map(idOf), multi);
            },
            clearSelection: () => {
                if (filtersReport) filters.select([], false);
                else this.selection.clear();
            },
            applyRangeFilter: (fieldId, min, max) => { if (interactive) filters.setRange(fieldId, [min, max]); },
            clearFilter: fieldId => filters.setRange(fieldId),
            showTooltip: (row, x, y, items) => this.host.tooltipService.show({
                coordinates: [x, y], isTouchEvent: false, identities: [idOf(row)],
                dataItems: (items ?? []).map(i => ({ displayName: i.name, value: i.value, color: i.color })),
            }),
            hideTooltip: () => this.host.tooltipService.hide({ isTouchEvent: false, immediately: true }),
            showContextMenu: (row, x, y) => { this.selection.showContextMenu(row === null ? ({} as ISelectionId) : idOf(row), { x, y }); },
            signalRendered: rendered,
        };
    }

    private theme(): Theme {
        const p = this.host.colorPalette;
        const foreground = p.foreground.value;
        const background = p.background.value;
        if (p.isHighContrast) {
            return { palette: Array(8).fill(foreground), foreground, background, muted: foreground, good: foreground, bad: foreground, font: FONT, highContrast: true };
        }
        return {
            palette: Array.from({ length: 8 }, (_, i) => p.getColor(String(i)).value),
            foreground, background, font: FONT, highContrast: false,
            muted: p.foregroundNeutralSecondary?.value ?? foreground,
            good: p.positive?.value ?? "#1AAB40",
            bad: p.negative?.value ?? "#D64554",
        };
    }

    /** A theme colour as hex, so the format pane can show it. */
    private hex(color: unknown): string {
        if (typeof color === "string") return color;
        const name = (color as { theme?: string })?.theme ?? "accent1";
        const theme = this.theme();
        const accent = /^accent(\d)$/.exec(name);
        return accent ? theme.palette[Number(accent[1]) - 1] : String(theme[name as keyof Theme]);
    }
}

const FONT = "\"Segoe UI\", wf_segoe-ui_normal, helvetica, arial, sans-serif";

interface Bound { field: KernelField; column: powerbi.DataViewMetadataColumn; at: number }

/** Each spec field is a data role of the same name. A role with no column is left out. */
function boundColumns(table: DataViewTable | undefined): Bound[] {
    const columns = table?.columns ?? [];
    return spec.fields.flatMap(field => {
        const at = columns.findIndex(c => c.roles?.[field.id]);
        return at < 0 ? [] : [{ at, column: columns[at], field: { ...field, displayName: columns[at].displayName, format: columns[at].format ?? field.format } }];
    });
}

function readRows(table: DataViewTable | undefined, bound: Bound[]): KernelRow[] {
    return (table?.rows ?? []).map((cells, i) => {
        const row: KernelRow = { __row: i };
        for (const { field, at } of bound) {
            const v = cells[at] as unknown;
            row[field.id] = field.type === "date" && v !== null && !(v instanceof Date) ? new Date(v as string) : v;
        }
        return row;
    });
}
