type RGB = {
    r: number;
    g: number;
    b: number;
};

function hexToRgb(hex: string): RGB | null {
    const trimmed = hex.trim();
    const short = /^#?([a-f\d])([a-f\d])([a-f\d])$/i.exec(trimmed);
    if (short) {
        return {
            r: parseInt(short[1] + short[1], 16),
            g: parseInt(short[2] + short[2], 16),
            b: parseInt(short[3] + short[3], 16),
        };
    }

    const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(trimmed);
    return result
        ? {
              r: parseInt(result[1], 16),
              g: parseInt(result[2], 16),
              b: parseInt(result[3], 16),
          }
        : null;
}

function channel_luminance(channel: number) {
    const srgb = channel / 255;
    return srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
}

// Black or white, whichever has the higher contrast against the background.
// The crossover is a relative luminance of about 0.179.
function readable_text_color(background: string) {
    const color = hexToRgb(background);
    if (!color) return "#000000";

    const luminance = 0.2126 * channel_luminance(color.r) + 0.7152 * channel_luminance(color.g) + 0.0722 * channel_luminance(color.b);
    return luminance > 0.179 ? "#000000" : "#ffffff";
}

function componentToHex(c: number) {
    const hex = Math.round(c).toString(16);
    return hex.length == 1 ? "0" + hex : hex;
}

function rgbToHex(rgb: RGB) {
    return "#" + componentToHex(rgb.r) + componentToHex(rgb.g) + componentToHex(rgb.b);
}

function darken(input: string) {
    const color = hexToRgb(input);
    if (!color) return input;
    color.r *= 0.5;
    color.g *= 0.5;
    color.b *= 0.5;
    return rgbToHex(color);
}

export { hexToRgb, componentToHex, rgbToHex, darken, readable_text_color };
export type { RGB };
