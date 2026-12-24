import { DISPLAY_FONTS, DEFAULT_FONT, normalize_display_font } from "@/scripts/display_settings";

const loaded_fonts = new Set<string>([DEFAULT_FONT]);

function font_href(family: string, weights: string) {
    const name = encodeURIComponent(family).replace(/%20/g, "+");
    return `https://fonts.googleapis.com/css2?family=${name}:wght@${weights}&display=swap`;
}

export function load_google_font(family: string) {
    const normalized = normalize_display_font(family);
    if (loaded_fonts.has(normalized)) return;
    const option = DISPLAY_FONTS.find(font => font.family == normalized);
    if (!option?.weights) return;
    loaded_fonts.add(normalized);
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = font_href(option.family, option.weights);
    link.setAttribute("data-display-font", normalized);
    document.head.appendChild(link);
}

export function load_display_fonts() {
    for (const font of DISPLAY_FONTS) {
        if (font.weights) load_google_font(font.family);
    }
}

export function display_font_stack(family: string) {
    const normalized = normalize_display_font(family);
    const option = DISPLAY_FONTS.find(font => font.family == normalized);
    return `'${normalized}', ${option?.fallback ?? "sans-serif"}`;
}
