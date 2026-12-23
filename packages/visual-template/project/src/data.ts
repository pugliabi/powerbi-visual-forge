/** Reads what Power BI hands over, from either mapping, into the flat rows the kernel takes. */
import powerbi from "powerbi-visuals-api";
import type { KernelField, KernelRow } from "./../vendor/kernel";
import { mapping, spec } from "./generated";

import ISelectionIdBuilder = powerbi.visuals.ISelectionIdBuilder;

/** One field dropped in a well. */
export interface Bound { field: KernelField; column: powerbi.DataViewMetadataColumn }
export interface Data {
    bound: Bound[];
    rows: KernelRow[];
    /** Says which data point a row is, for selections, tooltips and drilling. */
    identify(builder: ISelectionIdBuilder, row: number): ISelectionIdBuilder;
}
interface Source { column: powerbi.DataViewMetadataColumn; value(row: number): unknown }

export function readData(dataView: powerbi.DataView | undefined): Data {
    return mapping === "categorical" ? fromCategorical(dataView?.categorical) : fromTable(dataView?.table);
}

function fromTable(table: powerbi.DataViewTable | undefined): Data {
    const sources = (table?.columns ?? []).map((column, at): Source => ({ column, value: row => table.rows[row][at] }));
    return { ...flat(sources, table?.rows?.length ?? 0), identify: (builder, row) => builder.withTable(table, row) };
}

/** A hierarchy needs this mapping: only here does a click on a data point drill into it. */
function fromCategorical(categorical: powerbi.DataViewCategorical | undefined): Data {
    const categories = categorical?.categories ?? [];
    const values = categorical?.values ?? [];
    const sources = [...categories, ...values].map((c): Source => ({ column: c.source, value: row => c.values[row] }));
    const count = (categories[0] ?? values[0])?.values.length ?? 0;
    return { ...flat(sources, count), identify: (builder, row) => categories.reduce((b, c) => b.withCategory(c, row), builder) };
}

/**
 * Each well is a data role of the same name. A well with no field is left out.
 * A well that takes several fields gives "measures_1", "measures_2", in the order they sit in the well.
 */
function flat(sources: Source[], count: number): { bound: Bound[]; rows: KernelRow[] } {
    const read: (Bound & Source & { text: boolean })[] = spec.fields.flatMap(well => {
        const several = well.accepts === "many" || well.accepts === "hierarchy";
        const place = (s: Source) => (s.column as { rolesIndex?: Record<string, number[]> }).rolesIndex?.[well.id]?.[0] ?? 0;
        const mine = sources.filter(s => s.column.roles?.[well.id]).sort((a, b) => place(a) - place(b));
        return (several ? mine : mine.slice(0, 1)).map((s, n) => {
            // The levels of a hierarchy are whatever the user drops there: a year is a number, and still a name.
            const type = !several ? well.type : well.kind === "measure" ? "number" : s.column.type?.dateTime ? "date" : "text";
            const field: KernelField = { ...well, id: several ? `${well.id}_${n + 1}` : well.id, well: well.id, type, displayName: s.column.displayName, format: s.column.format ?? well.format };
            return { ...s, field, text: several && type === "text" };
        });
    });
    const rows: KernelRow[] = [];
    for (let i = 0; i < count; i++) {
        const row: KernelRow = { __row: i };
        for (const { field, value, text } of read) {
            const v = value(i);
            row[field.id] = v == null ? null : field.type === "date" && !(v instanceof Date) ? new Date(v as string) : text && typeof v !== "string" ? String(v) : v;
        }
        rows.push(row);
    }
    return { bound: read.map(({ field, column }) => ({ field, column })), rows };
}

/** The hierarchy well, which Power BI's menu needs to offer "Drill down". */
export const drillRole: string | undefined = spec.fields.find(f => f.accepts === "hierarchy")?.id;
