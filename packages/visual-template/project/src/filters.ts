/** What this visual filters in the report: ranges from a brush and rows from clicks, saved with the report. */
import powerbi from "powerbi-visuals-api";
import type { KernelRow } from "./../vendor/kernel";

import IVisualHost = powerbi.extensibility.visual.IVisualHost;

type Scalar = string | number | boolean | Date | null;
export type Range = [Date | number, Date | number];
export interface FilterTarget { table: string; column: string }
interface SavedFilter {
    target?: FilterTarget | FilterTarget[];
    conditions?: { operator: string; value: Scalar }[];
    operator?: string;
    values?: (Scalar | { value: Scalar }[])[];
}

export class ReportFilters {
    public readonly ranges: Record<string, Range> = {};
    /** One list of category values per picked row, in the order of `fields`. */
    private picked: Scalar[][] = [];
    private readonly fields: string[];

    constructor(private readonly host: IVisualHost, private readonly targets: Map<string, FilterTarget>, saved: powerbi.IFilter[] | undefined) {
        this.fields = [...targets.keys()];
        for (const filter of (saved ?? []) as unknown as SavedFilter[]) {
            if (filter.conditions) this.readRange(filter);
            else if (filter.values) this.readPicked(filter);
        }
    }

    public setRange(fieldId: string, range?: Range): void {
        if (range) this.ranges[fieldId] = range; else delete this.ranges[fieldId];
        this.apply();
    }

    public select(rows: KernelRow[], multi: boolean): void {
        const next = rows.map(r => this.fields.map(f => r[f] as Scalar));
        if (!multi) this.picked = next;
        else {
            const had = new Set(this.picked.map(key));
            const all = next.every(p => had.has(key(p)));
            const touched = new Set(next.map(key));
            this.picked = all ? this.picked.filter(p => !touched.has(key(p))) : [...this.picked, ...next.filter(p => !had.has(key(p)))];
        }
        this.apply();
    }

    public selectedRows(rows: KernelRow[]): number[] {
        if (!this.picked.length) return [];
        const keys = new Set(this.picked.map(key));
        return rows.filter(r => keys.has(key(this.fields.map(f => r[f] as Scalar)))).map(r => r.__row);
    }

    private apply(): void {
        const filters: object[] = Object.entries(this.ranges).map(([id, [min, max]]) => ({
            $schema: schema("advanced"), target: this.targets.get(id), filterType: 0, logicalOperator: "And",
            conditions: [{ operator: "GreaterThanOrEqual", value: min }, { operator: "LessThanOrEqual", value: max }],
        }));
        if (this.picked.length && this.fields.length === 1) {
            filters.push({ $schema: schema("basic"), target: this.targets.get(this.fields[0]), filterType: 1, operator: "In", values: this.picked.map(p => p[0]), requireSingleSelection: false });
        } else if (this.picked.length) {
            filters.push({ $schema: schema("tuple"), target: this.fields.map(f => this.targets.get(f)), filterType: 6, operator: "In", values: this.picked.map(p => p.map(value => ({ value }))) });
        }
        this.host.applyJsonFilter(filters.length ? (filters as powerbi.IFilter[]) : null, "general", "filter", filters.length ? powerbi.FilterAction.merge : powerbi.FilterAction.remove);
    }

    private idOf(target: FilterTarget | undefined): string | undefined {
        return this.fields.find(f => this.targets.get(f).table === target?.table && this.targets.get(f).column === target?.column);
    }

    private readRange(filter: SavedFilter): void {
        const id = this.idOf(filter.target as FilterTarget);
        const value = (operator: string) => filter.conditions.find(c => c.operator === operator)?.value;
        const read = (v: Scalar) => (typeof v === "string" ? new Date(v) : v) as Date | number;
        const min = value("GreaterThanOrEqual");
        const max = value("LessThanOrEqual");
        if (id && min != null && max != null) this.ranges[id] = [read(min), read(max)];
    }

    private readPicked(filter: SavedFilter): void {
        const ids = (Array.isArray(filter.target) ? filter.target : [filter.target]).map(t => this.idOf(t));
        // A field was swapped since the filter was saved, so the picked rows mean nothing now.
        if (ids.length !== this.fields.length || ids.some(id => !id)) return;
        this.picked = filter.values.map(v => {
            const cells = Array.isArray(v) ? v.map(c => c.value) : [v];
            return this.fields.map(f => cells[ids.indexOf(f)]);
        });
    }
}

// eslint-disable-next-line powerbi-visuals/no-http-string -- an identifier Power BI expects, not an address
const schema = (kind: string) => "http://powerbi.com/product/schema#" + kind;

/** Dates come back from a saved filter as text. */
const key = (cells: Scalar[]): string => JSON.stringify(cells.map(c => {
    if (c instanceof Date) return c.getTime();
    return typeof c === "string" && /^\d{4}-\d\d-\d\dT/.test(c) ? new Date(c).getTime() : c;
}));

export function targetOf(column: powerbi.DataViewMetadataColumn): FilterTarget {
    const expr = column.expr as unknown as { source?: { entity?: string }; ref?: string } | undefined;
    const name = column.queryName ?? "";
    const dot = name.indexOf(".");
    return { table: expr?.source?.entity ?? name.slice(0, dot), column: expr?.ref ?? name.slice(dot + 1) };
}
