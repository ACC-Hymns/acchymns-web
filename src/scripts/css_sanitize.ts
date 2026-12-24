export const MAX_CSS_LENGTH = 8192;

export type SanitizeCssResult = {
    css: string;
    cleaned: string;
    stripped: boolean;
    error: string;
};

const DANGEROUS_PATTERNS: Array<{ pattern: RegExp; label: string }> = [
    { pattern: /@import\b[^;{]*;?/gi, label: "@import" },
    { pattern: /@charset\b[^;{]*;?/gi, label: "@charset" },
    { pattern: /expression\s*\(/gi, label: "expression(" },
    { pattern: /javascript\s*:/gi, label: "javascript:" },
    { pattern: /url\s*\([^)]*\)/gi, label: "url(" },
    { pattern: /behavior\s*:/gi, label: "behavior" },
    { pattern: /-moz-binding\s*:/gi, label: "-moz-binding" },
    { pattern: /<\/?style\b[^>]*>/gi, label: "style tags" },
    { pattern: /<\/?[a-z][^>]*>/gi, label: "HTML" },
];

function strip_comments(css: string) {
    return css.replace(/\/\*[\s\S]*?\*\//g, "");
}

function find_matching_brace(css: string, open_index: number) {
    let depth = 0;
    for (let i = open_index; i < css.length; i++) {
        if (css[i] == "{") depth++;
        if (css[i] == "}") {
            depth--;
            if (depth == 0) return i;
        }
    }
    return -1;
}

function prefix_selector(selector: string) {
    return selector
        .split(",")
        .map(part => {
            const trimmed = part.trim();
            if (!trimmed) return "";
            if (trimmed.startsWith(".broadcast-root")) return trimmed;
            if (trimmed == "html" || trimmed == "body" || trimmed == ":root") return ".broadcast-root";
            return `.broadcast-root ${trimmed}`;
        })
        .filter(Boolean)
        .join(", ");
}

function scope_rules(css: string, stripped: { value: boolean }): string {
    let output = "";
    let index = 0;

    while (index < css.length) {
        while (index < css.length && /\s/.test(css[index])) {
            output += css[index];
            index++;
        }
        if (index >= css.length) break;

        if (css[index] == "@") {
            const prelude_start = index;
            while (index < css.length && css[index] != "{" && css[index] != ";") {
                index++;
            }
            const prelude = css.slice(prelude_start, index).trim();
            const at_name = prelude.split(/\s|\(/)[0].toLowerCase();

            if (css[index] == ";") {
                stripped.value = true;
                index++;
                continue;
            }
            if (css[index] != "{") {
                stripped.value = true;
                break;
            }

            const close = find_matching_brace(css, index);
            if (close < 0) {
                stripped.value = true;
                break;
            }
            const inner = css.slice(index + 1, close);
            index = close + 1;

            if (at_name == "@media" || at_name == "@supports") {
                output += `${prelude}{${scope_rules(inner, stripped)}}`;
            } else {
                stripped.value = true;
            }
            continue;
        }

        const selector_start = index;
        while (index < css.length && css[index] != "{") {
            index++;
        }
        if (css[index] != "{") {
            stripped.value = true;
            break;
        }
        const selector = css.slice(selector_start, index).trim();
        const close = find_matching_brace(css, index);
        if (close < 0) {
            stripped.value = true;
            break;
        }
        const body = css.slice(index + 1, close);
        index = close + 1;

        if (!selector) {
            stripped.value = true;
            continue;
        }
        output += `${prefix_selector(selector)}{${body}}`;
    }

    return output;
}

export function sanitize_css(raw: string): SanitizeCssResult {
    let stripped = false;
    let css = raw ?? "";

    if (css.length > MAX_CSS_LENGTH) {
        css = css.slice(0, MAX_CSS_LENGTH);
        stripped = true;
    }

    css = strip_comments(css);
    css = css.replace(/<script[\s\S]*?<\/script>/gi, "");
    css = css.replace(/<style[\s\S]*?<\/style>/gi, "");

    for (const rule of DANGEROUS_PATTERNS) {
        rule.pattern.lastIndex = 0;
        if (rule.pattern.test(css)) {
            stripped = true;
            rule.pattern.lastIndex = 0;
            css = css.replace(rule.pattern, "");
        }
        rule.pattern.lastIndex = 0;
    }

    const cleaned = css.trim();
    const scope_state = { value: stripped };
    const scoped = scope_rules(css, scope_state).trim();

    return {
        css: scoped,
        cleaned,
        stripped: scope_state.value,
        error: scope_state.value ? "Some CSS was removed because it was unsafe or unsupported." : "",
    };
}
