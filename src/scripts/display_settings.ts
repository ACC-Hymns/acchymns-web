import type { ChurchData } from "@/scripts/broadcast";

export const DISPLAY_SETTINGS_VERSION = 2;
export const CLOCK_BASE_SIZE = 600;
export const TEXT_SIZE_MIN = 3;
export const TEXT_SIZE_MAX = 75;
export const CLOCK_SCALE_MIN = 40;
export const CLOCK_SCALE_MAX = 240;

export type TextElementId = "sn" | "vl" | "vs" | "bn" | "dc" | "bt" | "br";
export type ElementId = TextElementId | "ac";

export type TextElement = {
    size: number;
    x: number;
    y: number;
    visible: boolean;
};

export type ClockStyle = 0 | 1 | 2 | 3;

export type AnalogClockElement = {
    scale: number;
    x: number;
    y: number;
    visible: boolean;
};

export type DisplaySettings = {
    bg: string;
    font: string;
    show_clock: boolean;
    show_book: boolean;
    clock_style: ClockStyle;
    elements: Record<TextElementId, TextElement> & { ac: AnalogClockElement };
    css: string;
};

type CompactText = [number, number, number] | [number, number, number, 0];
type CompactClock = [number, number, number] | [number, number, number, 0];

type CompactDisplay = {
    v: number;
    bg?: string;
    ff?: string;
    clk?: 0 | 1;
    bk?: 0 | 1;
    el?: Partial<Record<TextElementId, CompactText> & { ac: CompactClock }>;
    css?: string;
    cs?: ClockStyle;
};

export const CLOCK_STYLE_OPTIONS: { id: ClockStyle; label: string }[] = [
    { id: 0, label: "Dark" },
    { id: 1, label: "Light" },
    { id: 2, label: "Minimal" },
    { id: 3, label: "Minimal Light" },
];

export const TEXT_ELEMENT_IDS: TextElementId[] = ["sn", "vl", "vs", "bn", "dc", "bt", "br"];

export const ELEMENT_LABELS: Record<ElementId, string> = {
    sn: "Song Number",
    vl: "Verses Label",
    vs: "Verses",
    bn: "Hymnal Name",
    dc: "Digital Clock",
    bt: "Bible Book",
    br: "Bible Reading",
    ac: "Analog Clock",
};

export const DEFAULT_BG = "#b49267";
export const DEFAULT_FONT = "Lato";

export type DisplayFont = {
    family: string;
    fallback: string;
    weights?: string;
};

export const DISPLAY_FONTS: DisplayFont[] = [
    { family: "Arial", fallback: "sans-serif" },
    { family: "Times New Roman", fallback: "Times, serif" },
    { family: "Helvetica", fallback: "Arial, sans-serif" },
    { family: "Verdana", fallback: "sans-serif" },
    { family: "Georgia", fallback: "serif" },
    { family: "Courier New", fallback: "Courier, monospace" },
    { family: "Tahoma", fallback: "sans-serif" },
    { family: "Trebuchet MS", fallback: "sans-serif" },
    { family: "Roboto", fallback: "sans-serif", weights: "400;700" },
    { family: "Open Sans", fallback: "sans-serif", weights: "400;700" },
    { family: "Lato", fallback: "sans-serif", weights: "400;700" },
    { family: "Montserrat", fallback: "sans-serif", weights: "400;700" },
    { family: "Poppins", fallback: "sans-serif", weights: "400;700" },
    { family: "Palatino Linotype", fallback: "Palatino, serif" },
    { family: "Garamond", fallback: "serif" },
    { family: "Impact", fallback: "sans-serif" },
    { family: "Noto Sans", fallback: "sans-serif", weights: "400;700" },
    { family: "Inter", fallback: "sans-serif", weights: "400;700" },
    { family: "Comic Sans MS", fallback: "cursive" },
    { family: "Raleway", fallback: "sans-serif", weights: "400;700" },
    { family: "Nunito", fallback: "sans-serif", weights: "400;700" },
    { family: "Oswald", fallback: "sans-serif", weights: "400;700" },
    { family: "PT Serif", fallback: "serif", weights: "400;700" },
    { family: "Merriweather", fallback: "serif", weights: "400;700" },
    { family: "Playfair Display", fallback: "serif", weights: "400;700" },
    { family: "Source Sans 3", fallback: "sans-serif", weights: "400;700" },
    { family: "Noto Serif", fallback: "serif", weights: "400;700" },
    { family: "Roboto Slab", fallback: "serif", weights: "400;700" },
    { family: "Libre Baskerville", fallback: "serif", weights: "400;700" },
    { family: "Crimson Text", fallback: "serif", weights: "400;700" },
    { family: "Josefin Sans", fallback: "sans-serif", weights: "400;700" },
    { family: "Cinzel", fallback: "serif", weights: "400;700" },
];

export function display_font_label(family: string) {
    return family == DEFAULT_FONT ? `${family} (Default)` : family;
}

export function normalize_display_font(value: unknown) {
    if (typeof value != "string") return DEFAULT_FONT;
    return DISPLAY_FONTS.some(font => font.family == value) ? value : DEFAULT_FONT;
}

export function default_display_settings(): DisplaySettings {
    return {
        bg: DEFAULT_BG,
        font: DEFAULT_FONT,
        show_clock: true,
        show_book: true,
        clock_style: 0,
        elements: {
            sn: { size: 52, x: 4, y: 3, visible: true },
            vl: { size: 6.5, x: 4, y: 55, visible: true },
            vs: { size: 14, x: 4, y: 60, visible: true },
            bn: { size: 8.5, x: 4, y: 88, visible: true },
            dc: { size: 12, x: 96, y: 85, visible: true },
            bt: { size: 18, x: 4, y: 8, visible: true },
            br: { size: 16, x: 4, y: 28, visible: true },
            ac: { scale: 100, x: 50, y: 50, visible: true },
        },
        css: "",
    };
}

export function small_screen_preset(base: DisplaySettings = default_display_settings()): DisplaySettings {
    const next = clone_display_settings(base);
    next.elements.sn.size = 42;
    next.elements.vl.size = 8;
    next.elements.vs.size = 18;
    next.elements.bn.size = 12;
    next.elements.bn.y = 85;
    next.elements.dc.size = 13;
    next.elements.dc.x = 96;
    next.elements.dc.y = 84;
    next.elements.bt.size = 22;
    next.elements.br.size = 20;
    next.elements.ac.scale = 148;
    return next;
}

export function clone_display_settings(settings: DisplaySettings): DisplaySettings {
    return JSON.parse(JSON.stringify(settings)) as DisplaySettings;
}

function nearly_equal(a: number, b: number) {
    return Math.abs(a - b) < 0.001;
}

function compact_text(element: TextElement, fallback: TextElement): CompactText | undefined {
    const same_box = nearly_equal(element.size, fallback.size) && nearly_equal(element.x, fallback.x) && nearly_equal(element.y, fallback.y);
    if (same_box && element.visible == fallback.visible) {
        return undefined;
    }
    if (!element.visible) {
        return [element.size, element.x, element.y, 0];
    }
    return [element.size, element.x, element.y];
}

function read_text(value: CompactText | undefined, fallback: TextElement): TextElement {
    if (!value || value.length < 3) {
        return { ...fallback };
    }
    return {
        size: Number(value[0]),
        x: Number(value[1]),
        y: Number(value[2]),
        visible: value[3] == 0 ? false : fallback.visible,
    };
}

export function encode_display_settings(settings: DisplaySettings): string {
    const defaults = default_display_settings();
    const compact: CompactDisplay = { v: DISPLAY_SETTINGS_VERSION };

    if (settings.bg && settings.bg != defaults.bg) {
        compact.bg = settings.bg;
    }
    const font = normalize_display_font(settings.font);
    if (font != defaults.font) {
        compact.ff = font;
    }
    if (settings.clock_style != defaults.clock_style) {
        compact.cs = settings.clock_style;
    }

    const elements: CompactDisplay["el"] = {};
    for (const id of TEXT_ELEMENT_IDS) {
        const packed = compact_text(settings.elements[id], defaults.elements[id]);
        if (packed) {
            elements[id] = packed;
        }
    }
    const clock = settings.elements.ac;
    const default_clock = defaults.elements.ac;
    const same_clock =
        nearly_equal(clock.scale, default_clock.scale) &&
        nearly_equal(clock.x, default_clock.x) &&
        nearly_equal(clock.y, default_clock.y) &&
        clock.visible == default_clock.visible;
    if (!same_clock) {
        elements.ac = clock.visible ? [clock.scale, clock.x, clock.y] : [clock.scale, clock.x, clock.y, 0];
    }
    if (Object.keys(elements).length > 0) {
        compact.el = elements;
    }
    if (settings.css.trim()) {
        compact.css = settings.css;
    }

    return JSON.stringify(compact);
}

export function decode_display_settings(raw: string | undefined, church?: ChurchData | null): DisplaySettings {
    const settings = default_display_settings();

    if (church?.BG_COLOR?.S) {
        settings.bg = church.BG_COLOR.S;
    }
    if (church) {
        settings.show_clock = church.SHOW_CLOCK?.BOOL ?? false;
        settings.show_book = church.SHOW_BOOK?.BOOL ?? false;
    }

    if (!raw) {
        migrate_legacy_visibility(settings);
        return settings;
    }

    try {
        const compact = JSON.parse(raw) as CompactDisplay;
        if (compact.bg) {
            settings.bg = compact.bg;
        }
        settings.font = normalize_display_font(compact.ff);
        if (compact.cs == 0 || compact.cs == 1 || compact.cs == 2 || compact.cs == 3) {
            settings.clock_style = compact.cs;
        }
        if (compact.el) {
            for (const id of TEXT_ELEMENT_IDS) {
                settings.elements[id] = read_text(compact.el[id], settings.elements[id]);
            }
            migrate_legacy_clock_position(settings.elements.dc);
            if (compact.el.ac && compact.el.ac.length >= 3) {
                settings.elements.ac = {
                    scale: Number(compact.el.ac[0]),
                    x: Number(compact.el.ac[1]),
                    y: Number(compact.el.ac[2]),
                    visible: compact.el.ac[3] == 0 ? false : settings.elements.ac.visible,
                };
            }
        }
        if (typeof compact.css == "string") {
            settings.css = compact.css;
        }
        if ((compact.v || 1) < 2) {
            if (compact.clk != undefined) {
                settings.show_clock = compact.clk == 1;
            }
            if (compact.bk != undefined) {
                settings.show_book = compact.bk == 1;
            }
            migrate_legacy_visibility(settings);
        } else {
            sync_legacy_visibility(settings);
        }
    } catch {
        migrate_legacy_visibility(settings);
        return settings;
    }

    return settings;
}

function migrate_legacy_visibility(settings: DisplaySettings) {
    if (!settings.show_clock) {
        settings.elements.dc.visible = false;
        settings.elements.ac.visible = false;
    }
    if (!settings.show_book) {
        settings.elements.bn.visible = false;
    }
    sync_legacy_visibility(settings);
}

function sync_legacy_visibility(settings: DisplaySettings) {
    settings.show_clock = settings.elements.dc.visible || settings.elements.ac.visible;
    settings.show_book = settings.elements.bn.visible;
}

function migrate_legacy_clock_position(clock: TextElement) {
    // Older defaults stored the digital clock by its left edge at x=58, y=88.
    if (nearly_equal(clock.x, 58) && nearly_equal(clock.y, 88)) {
        clock.x = 96;
        clock.y = Math.max(0, 97 - clock.size);
    }
}

export function settings_from_church(church: ChurchData | null | undefined): DisplaySettings {
    return decode_display_settings(church?.DISPLAY?.S, church);
}

export function clamp(value: number, min: number, max: number) {
    return Math.min(max, Math.max(min, value));
}
