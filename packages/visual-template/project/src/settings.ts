/** The format pane, generated from the spec's settings. */
import powerbi from "powerbi-visuals-api";
import { Setting, spec } from "./generated";

import FormattingComponent = powerbi.visuals.FormattingComponent;
import FormattingSlice = powerbi.visuals.FormattingSlice;

const OBJECT = "settings";

/** Saved values over defaults. Colours come back as hex. */
export function settingValues(saved: powerbi.DataViewObject | undefined): Record<string, unknown> {
    const out: Record<string, unknown> = {};
    for (const s of spec.settings ?? []) {
        const raw = saved?.[s.id] as unknown;
        const value = s.type === "color" ? (raw as powerbi.Fill | undefined)?.solid?.color : raw;
        out[s.id] = value ?? s.default;
    }
    return out;
}

export function formattingModel(settings: Setting[], values: Record<string, unknown>, hex: (color: unknown) => string): powerbi.visuals.FormattingModel {
    const descriptor = (s: Setting) => ({ objectName: OBJECT, propertyName: s.id });
    const slices = settings.map(s => ({
        uid: `setting_${s.id}`, displayName: s.label, control: control(s, values[s.id], descriptor(s), hex),
    }) as FormattingSlice);
    return {
        cards: slices.length ? [{
            uid: "settings_card", displayName: spec.name,
            groups: [{ uid: "settings_group", displayName: undefined, slices }],
            revertToDefaultDescriptors: settings.map(descriptor),
        }] : [],
    };
}

function control(s: Setting, value: unknown, descriptor: powerbi.visuals.FormattingDescriptor, hex: (color: unknown) => string): object {
    const properties = { descriptor, value };
    switch (s.type) {
        case "toggle":
            return { type: FormattingComponent.ToggleSwitch, properties };
        case "color":
            return { type: FormattingComponent.ColorPicker, properties: { descriptor, value: { value: hex(value) }, defaultColor: { value: hex(s.default) } } };
        case "fontSize":
        case "number": {
            const limit = (v: number | undefined, type: number) => (v === undefined ? undefined : { type, value: v });
            return {
                type: FormattingComponent.NumUpDown,
                properties: { ...properties, options: { minValue: limit(s.min, powerbi.visuals.ValidatorType.Min), maxValue: limit(s.max, powerbi.visuals.ValidatorType.Max) } },
            };
        }
        case "choice":
            return { type: FormattingComponent.Dropdown, properties };
        default:
            return { type: FormattingComponent.TextInput, properties: { ...properties, placeholder: s.label } };
    }
}
