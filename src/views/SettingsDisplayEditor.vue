<script setup lang="ts">
import BroadcastStage, { type BroadcastContent } from "@/components/BroadcastStage.vue";
import { useNavigator } from "@/router/navigator";
import { get, request_client, set_display, validate_token, type ChurchData, type TokenAuthResponse } from "@/scripts/broadcast";
import { sanitize_css } from "@/scripts/css_sanitize";
import { load_display_fonts } from "@/scripts/google_fonts";
import {
    CLOCK_SCALE_MAX,
    CLOCK_SCALE_MIN,
    ELEMENT_LABELS,
    TEXT_SIZE_MAX,
    TEXT_SIZE_MIN,
    clamp,
    CLOCK_STYLE_OPTIONS,
    DISPLAY_FONTS,
    display_font_label,
    clone_display_settings,
    default_display_settings,
    encode_display_settings,
    settings_from_church,
    small_screen_preset,
    type ClockStyle,
    type DisplaySettings,
    type ElementId,
} from "@/scripts/display_settings";
import { Preferences } from "@capacitor/preferences";
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from "vue";

const { back } = useNavigator();

const authorized = ref(false);
const loading = ref(true);
const saving = ref(false);
const church_id = ref("");
const preview_mode = ref<"song" | "bible" | "clear">("clear");
const selected = ref<ElementId | "">("");
const settings = ref<DisplaySettings>(default_display_settings());
const saved_snapshot = ref("");
const css_draft = ref("");
const preview_frame = ref<HTMLElement>();
const box = ref({ w: 0, h: 0 });
const css_docs_open = ref(false);
const reset_confirm_open = ref(false);
const undo_stack = ref<string[]>([]);
const redo_stack = ref<string[]>([]);
let history_lock = false;
let history_timer = 0;
let history_base = "";

const CSS_STYLE_DOCS: { name: string; touches: string }[] = [
    { name: ".broadcast-root", touches: "The whole display stage, including size and overflow." },
    { name: ".background-cover", touches: "The full-screen background behind every view." },
    { name: ".broadcast-text", touches: "Shared text color for hymn, Bible, and digital clock text." },
    { name: ".song-number", touches: "The hymn number on the Hymn view." },
    { name: ".verses-label", touches: "The Verses: label on the Hymn view." },
    { name: ".verses", touches: "The verse list on the Hymn view." },
    { name: ".book-name", touches: "The hymnal name on the Hymn view." },
    { name: ".digital-clock", touches: "The digital clock on the Hymn and Bible views." },
    { name: ".top-text", touches: "The Bible book name on the Bible view." },
    { name: ".bottom-text", touches: "The Bible reading on the Bible view." },
    { name: ".clock-anchor", touches: "The analog clock position box on the Default view." },
    { name: ".clock", touches: "The analog clock face." },
    { name: ".clock-style-0", touches: "Dark clock style." },
    { name: ".clock-style-1", touches: "Light clock style." },
    { name: ".clock-style-2", touches: "Minimal clock style." },
    { name: ".clock-style-3", touches: "Minimal Light clock style." },
    { name: ".hour-hand", touches: "The analog clock hour hand." },
    { name: ".minute-hand", touches: "The analog clock minute hand." },
    { name: ".second-hand", touches: "The analog clock second hand." },
    { name: ".dot", touches: "The analog clock center dot." },
    { name: ".diallines", touches: "The analog clock tick marks." },
    { name: ".verses-compact", touches: "Applied to the stage when a long verse list uses the compact size." },
    { name: "--broadcast-text", touches: "CSS variable for the automatic light or dark text color." },
];

const preview_params = new URLSearchParams(window.location.search);
const is_preview = import.meta.env.DEV && preview_params.get("preview") != null;

const dirty = computed(() => encode_display_settings(settings.value) + settings.value.css != saved_snapshot.value);
const preview_settings = computed(() => ({ ...settings.value, css: css_draft.value }));
const css_result = computed(() => sanitize_css(css_draft.value));
const selected_is_clock = computed(() => selected.value == "ac" || selected.value == "dc");
const selected_visible = computed(() => (selected.value ? settings.value.elements[selected.value].visible : true));

const content = computed<BroadcastContent>(() => {
    if (preview_mode.value == "bible") {
        return {
            mode: "bible",
            song_number: "",
            verses: "",
            verses_label: false,
            book_name: "",
            bible_book: "1 Thessalonians",
            bible_reading: "5:16-18",
        };
    }
    if (preview_mode.value == "clear") {
        return {
            mode: "clear",
            song_number: "",
            verses: "",
            verses_label: false,
            book_name: "",
            bible_book: "",
            bible_reading: "",
        };
    }
    return {
        mode: "song",
        song_number: "247",
        verses: "1, 2, 3",
        verses_label: true,
        book_name: "Zion's Harp",
        bible_book: "",
        bible_reading: "",
    };
});

function snapshot_of(value: DisplaySettings) {
    return encode_display_settings(value) + value.css;
}

function editor_snapshot() {
    return JSON.stringify({ settings: settings.value, css_draft: css_draft.value });
}

function restore_editor_snapshot(raw: string) {
    const parsed = JSON.parse(raw) as { settings: DisplaySettings; css_draft: string };
    history_lock = true;
    settings.value = parsed.settings;
    css_draft.value = parsed.css_draft;
    void nextTick(() => {
        history_lock = false;
    });
}

function commit_history() {
    const snap = editor_snapshot();
    if (snap == history_base) return;
    undo_stack.value.push(history_base);
    history_base = snap;
    redo_stack.value = [];
}

function schedule_history() {
    if (history_lock || !history_base) return;
    window.clearTimeout(history_timer);
    history_timer = window.setTimeout(commit_history, 200);
}

function undo_settings() {
    window.clearTimeout(history_timer);
    const current = editor_snapshot();
    if (current != history_base) {
        redo_stack.value.push(current);
        restore_editor_snapshot(history_base);
        return;
    }
    const previous = undo_stack.value.pop();
    if (!previous) return;
    redo_stack.value.push(history_base);
    history_base = previous;
    restore_editor_snapshot(previous);
}

function redo_settings() {
    window.clearTimeout(history_timer);
    const next = redo_stack.value.pop();
    if (!next) return;
    undo_stack.value.push(history_base);
    history_base = next;
    restore_editor_snapshot(next);
}

function apply_settings(next: DisplaySettings) {
    settings.value = next;
    css_draft.value = next.css;
}

function select_mode(mode: "song" | "bible" | "clear") {
    preview_mode.value = mode;
    selected.value = "";
}

function update_settings(next: DisplaySettings) {
    settings.value = next;
}

function update_selected_number(field: "size" | "x" | "y" | "scale", value: number) {
    if (!selected.value) return;
    const next = clone_display_settings(settings.value);
    if (selected.value == "ac") {
        if (field == "scale") next.elements.ac.scale = clamp(value, CLOCK_SCALE_MIN, CLOCK_SCALE_MAX);
        if (field == "x") next.elements.ac.x = clamp(value, 0, 100);
        if (field == "y") next.elements.ac.y = clamp(value, 0, 100);
    } else if (field != "scale") {
        if (field == "size") next.elements[selected.value].size = clamp(value, TEXT_SIZE_MIN, TEXT_SIZE_MAX);
        if (field == "x") next.elements[selected.value].x = clamp(value, 0, 100);
        if (field == "y") next.elements[selected.value].y = clamp(value, 0, 100);
    }
    settings.value = next;
}

function selected_position() {
    if (!selected.value) return { x: 0, y: 0 };
    return selected.value == "ac" ? settings.value.elements.ac : settings.value.elements[selected.value];
}

async function measure_box() {
    const stage = preview_frame.value?.querySelector(".broadcast-root");
    if (!stage || !selected.value) {
        box.value = { w: 0, h: 0 };
        return;
    }
    let target = stage.querySelector(".bounds-outline.is-selected");
    for (let attempt = 0; attempt < 4; attempt++) {
        await nextTick();
        await new Promise(resolve => requestAnimationFrame(resolve));
        target = stage.querySelector(".bounds-outline.is-selected");
        if (target) break;
    }
    if (!target) {
        box.value = { w: 0, h: 0 };
        return;
    }
    await nextTick();
    await new Promise(resolve => requestAnimationFrame(resolve));
    target = stage.querySelector(".bounds-outline.is-selected") ?? target;
    const stage_rect = stage.getBoundingClientRect();
    const target_rect = target.getBoundingClientRect();
    box.value = {
        w: stage_rect.width ? (target_rect.width / stage_rect.width) * 100 : 0,
        h: stage_rect.height ? (target_rect.height / stage_rect.height) * 100 : 0,
    };
}

function format_box(value: number) {
    return (Math.round(value * 10) / 10).toString();
}

function update_box(field: "x" | "y" | "w" | "h", raw: string) {
    const value = Number(raw);
    if (!Number.isFinite(value) || !selected.value) return;
    if (field == "x" || field == "y") {
        update_selected_number(field, value);
        return;
    }
    const current = field == "w" ? box.value.w : box.value.h;
    if (current <= 0) return;
    const factor = value / current;
    if (selected.value == "ac") {
        update_selected_number("scale", settings.value.elements.ac.scale * factor);
    } else {
        update_selected_number("size", settings.value.elements[selected.value].size * factor);
    }
}

function toggle_selected_visible() {
    if (!selected.value) return;
    const next = clone_display_settings(settings.value);
    next.elements[selected.value].visible = !next.elements[selected.value].visible;
    next.show_clock = next.elements.dc.visible || next.elements.ac.visible;
    next.show_book = next.elements.bn.visible;
    settings.value = next;
}

function apply_preset(kind: "standard" | "small") {
    const next = clone_display_settings(settings.value);
    const layout = kind == "small" ? small_screen_preset() : default_display_settings();
    next.elements = layout.elements;
    apply_settings(next);
}

function apply_clock_style(style: ClockStyle) {
    const next = clone_display_settings(settings.value);
    next.clock_style = style;
    settings.value = next;
}

function apply_font(family: string) {
    const next = clone_display_settings(settings.value);
    next.font = family;
    settings.value = next;
}

function apply_css() {
    const next = clone_display_settings(settings.value);
    next.css = css_draft.value;
    settings.value = next;
}

function open_css_docs() {
    css_docs_open.value = true;
}

function close_css_docs() {
    css_docs_open.value = false;
}

function open_reset_confirm() {
    reset_confirm_open.value = true;
}

function close_reset_confirm() {
    reset_confirm_open.value = false;
}

function on_editor_keydown(event: KeyboardEvent) {
    if (event.key == "Escape") {
        close_css_docs();
        close_reset_confirm();
    }
    const modifier = event.ctrlKey || event.metaKey;
    if (!modifier || event.key.toLowerCase() != "z") return;
    const target = event.target as HTMLElement | null;
    if (target && (target.tagName == "INPUT" || target.tagName == "TEXTAREA")) return;
    event.preventDefault();
    if (event.shiftKey) redo_settings();
    else undo_settings();
}

function reset_settings() {
    apply_settings(default_display_settings());
    selected.value = "";
    close_reset_confirm();
}

async function save_settings() {
    if (saving.value || !dirty.value) return;
    if (is_preview) {
        saved_snapshot.value = snapshot_of(settings.value);
        return;
    }
    saving.value = true;
    try {
        apply_css();
        const sanitized = sanitize_css(css_draft.value);
        const next = clone_display_settings(settings.value);
        next.css = sanitized.cleaned;
        if (sanitized.stripped) {
            css_draft.value = sanitized.cleaned;
            next.css = sanitized.cleaned;
        }
        settings.value = next;
        next.show_clock = next.elements.dc.visible || next.elements.ac.visible;
        next.show_book = next.elements.bn.visible;
        await set_display(request_client(), church_id.value, encode_display_settings(next), next.bg, next.show_clock, next.show_book);
        saved_snapshot.value = snapshot_of(next);
    } catch (error) {
        console.log(error);
    } finally {
        saving.value = false;
    }
}

onMounted(async () => {
    load_display_fonts();
    if (is_preview) {
        authorized.value = true;
        loading.value = false;
        apply_settings(preview_params.get("small") == "1" ? small_screen_preset() : default_display_settings());
        saved_snapshot.value = snapshot_of(settings.value);
        history_base = editor_snapshot();
        await nextTick();
        await measure_box();
        return;
    }

    const token = await Preferences.get({ key: "broadcasting_auth_token" });
    const response = await validate_token(token.value || "");
    if (response.status != 200) {
        loading.value = false;
        return;
    }

    authorized.value = true;
    church_id.value = (response.data as TokenAuthResponse).church_id;
    const church = (await get(request_client(), church_id.value)).Item as unknown as ChurchData;
    apply_settings(settings_from_church(church));
    saved_snapshot.value = snapshot_of(settings.value);
    history_base = editor_snapshot();
    loading.value = false;
    await nextTick();
    await measure_box();
});

watch(
    [settings, selected, preview_mode, content],
    async () => {
        await nextTick();
        await measure_box();
    },
    { deep: true },
);

watch(
    [settings, css_draft],
    () => {
        schedule_history();
    },
    { deep: true },
);

onMounted(() => {
    window.addEventListener("keydown", on_editor_keydown);
});

onUnmounted(() => {
    window.removeEventListener("keydown", on_editor_keydown);
    window.clearTimeout(history_timer);
});
</script>

<template>
    <div class="editor-page">
        <div class="menu">
            <div class="title">
                <img @click="back()" class="ionicon title--left" src="/assets/chevron-back-outline.svg" />
                <div class="title--center">
                    <h1>Customize Display</h1>
                </div>
            </div>
        </div>

        <div v-if="loading" class="editor-status">Loading display settings...</div>
        <div v-else-if="!authorized" class="editor-status">
            <p>Sign in from Broadcast settings to customize the sanctuary display.</p>
            <button class="editor-button" @click="back()">Back</button>
        </div>
        <div v-else class="editor-shell">
            <div class="editor-layout">
                <aside class="left-sidebar">
                    <section class="panel-section">
                        <h2>Views</h2>
                        <button class="mode-button" :class="{ active: preview_mode == 'clear' }" @click="select_mode('clear')">Default</button>
                        <button class="mode-button" :class="{ active: preview_mode == 'song' }" @click="select_mode('song')">Hymn</button>
                        <button class="mode-button" :class="{ active: preview_mode == 'bible' }" @click="select_mode('bible')">Bible</button>
                    </section>
                    <section class="panel-section">
                        <h2>Presets</h2>
                        <button class="preset-button" @click="apply_preset('standard')">Standard</button>
                        <button class="preset-button" @click="apply_preset('small')">Small Screen</button>
                    </section>
                </aside>

                <div class="preview-column">
                    <div ref="preview_frame" class="preview-frame">
                        <BroadcastStage
                            :settings="preview_settings"
                            :content="content"
                            :editable="true"
                            :selected="selected"
                            @select="selected = $event"
                            @update:settings="update_settings"
                        />
                    </div>
                </div>

                <aside class="inspector">
                    <div class="inspector-actions">
                        <button class="editor-button secondary wide" @click="open_reset_confirm">Reset</button>
                        <button class="editor-button wide" :class="{ saved: !dirty && !saving }" :disabled="saving || !dirty" @click="save_settings">
                            Save
                        </button>
                    </div>

                    <section class="panel-section">
                        <h2>Display</h2>
                        <label class="color-row">
                            <span>Background</span>
                            <span class="color-controls">
                                <input v-model="settings.bg" class="color-swatch" type="color" />
                                <input v-model="settings.bg" class="hex-input" type="text" />
                            </span>
                        </label>
                        <label class="color-row">
                            <span>Font</span>
                            <select class="font-select" :value="settings.font" @change="apply_font(($event.target as HTMLSelectElement).value)">
                                <option
                                    v-for="font in DISPLAY_FONTS"
                                    :key="font.family"
                                    :value="font.family"
                                    :style="{ fontFamily: `'${font.family}', ${font.fallback}` }"
                                >
                                    {{ display_font_label(font.family) }}
                                </option>
                            </select>
                        </label>
                    </section>

                    <section v-if="selected_is_clock" class="panel-section">
                        <h2>Clock Style</h2>
                        <div class="clock-style-grid">
                            <button
                                v-for="option in CLOCK_STYLE_OPTIONS"
                                :key="option.id"
                                class="clock-style-card"
                                :class="{ active: settings.clock_style == option.id }"
                                @click="apply_clock_style(option.id)"
                            >
                                <span class="clock-preview" :class="'style-' + option.id">
                                    <span class="clock-preview-face">
                                        <span class="clock-preview-hand hour"></span>
                                        <span class="clock-preview-hand minute"></span>
                                        <span v-if="option.id == 0 || option.id == 1" class="clock-preview-hand second"></span>
                                    </span>
                                </span>
                                <span>{{ option.label }}</span>
                            </button>
                        </div>
                    </section>

                    <section v-if="selected" class="panel-section">
                        <h2>{{ ELEMENT_LABELS[selected] }}</h2>
                        <div v-if="selected" class="box-grid">
                            <label class="box-field">
                                <span>X</span>
                                <input
                                    type="number"
                                    min="0"
                                    max="100"
                                    step="0.1"
                                    :value="format_box(selected_position().x)"
                                    @change="update_box('x', ($event.target as HTMLInputElement).value)"
                                />
                            </label>
                            <label class="box-field">
                                <span>Y</span>
                                <input
                                    type="number"
                                    min="0"
                                    max="100"
                                    step="0.1"
                                    :value="format_box(selected_position().y)"
                                    @change="update_box('y', ($event.target as HTMLInputElement).value)"
                                />
                            </label>
                            <label class="box-field">
                                <span>W</span>
                                <input
                                    type="number"
                                    min="1"
                                    step="0.1"
                                    :value="format_box(box.w)"
                                    @change="update_box('w', ($event.target as HTMLInputElement).value)"
                                />
                            </label>
                            <label class="box-field">
                                <span>H</span>
                                <input
                                    type="number"
                                    min="1"
                                    step="0.1"
                                    :value="format_box(box.h)"
                                    @change="update_box('h', ($event.target as HTMLInputElement).value)"
                                />
                            </label>
                        </div>
                        <div class="toggle-row">
                            <span>Visible</span>
                            <label class="switch">
                                <input type="checkbox" :checked="selected_visible" @change="toggle_selected_visible" />
                                <span class="slider round"></span>
                            </label>
                        </div>
                    </section>

                    <section class="panel-section">
                        <div class="css-header">
                            <h2>Custom CSS</h2>
                            <button class="docs-button" type="button" @click="open_css_docs">View docs</button>
                        </div>
                        <textarea
                            v-model="css_draft"
                            class="css-input"
                            rows="2"
                            placeholder=".song-number { letter-spacing: 0.02em; }"
                            @input="apply_css"
                            @change="apply_css"
                        ></textarea>
                        <p v-if="css_result.error" class="css-error">{{ css_result.error }}</p>
                    </section>
                </aside>
            </div>
        </div>

        <div v-if="css_docs_open" class="docs-overlay" @click.self="close_css_docs">
            <div class="docs-modal" role="dialog" aria-modal="true" aria-labelledby="css-docs-title">
                <div class="docs-modal-header">
                    <h2 id="css-docs-title">Custom CSS</h2>
                    <button class="docs-close" type="button" @click="close_css_docs">Close</button>
                </div>
                <div class="docs-modal-body">
                    <p>Selectors are applied only to the sanctuary display. Use these class names to style each part of the broadcast.</p>
                    <table class="docs-table">
                        <thead>
                            <tr>
                                <th>Style name</th>
                                <th>What it touches</th>
                            </tr>
                        </thead>
                        <tbody>
                            <tr v-for="item in CSS_STYLE_DOCS" :key="item.name">
                                <td>
                                    <code>{{ item.name }}</code>
                                </td>
                                <td>{{ item.touches }}</td>
                            </tr>
                        </tbody>
                    </table>
                    <p>
                        Sizes can use <code>cqw</code> and <code>cqh</code> so they scale with the display. Unsafe CSS such as <code>url()</code>,
                        <code>@import</code>, and HTML is removed when applied.
                    </p>
                </div>
            </div>
        </div>

        <div v-if="reset_confirm_open" class="docs-overlay" @click.self="close_reset_confirm">
            <div class="docs-modal reset-modal" role="dialog" aria-modal="true" aria-labelledby="reset-confirm-title">
                <div class="docs-modal-header">
                    <h2 id="reset-confirm-title">Reset</h2>
                </div>
                <div class="docs-modal-body">
                    <p>Reset the display to the standard layout? Unsaved changes will be lost.</p>
                    <div class="reset-modal-actions">
                        <button class="editor-button reset-cancel" type="button" @click="close_reset_confirm">Cancel</button>
                        <button class="editor-button" type="button" @click="reset_settings">Reset</button>
                    </div>
                </div>
            </div>
        </div>
    </div>
</template>

<style>
@import "@/assets/css/settings.css";
</style>

<style scoped>
.editor-page {
    height: 100vh;
    overflow: hidden;
    background: var(--background);
    color: var(--color);
    font-size: 14px;
}

.editor-status {
    padding: 96px 24px 24px;
    text-align: center;
    font-size: 16px;
}

.editor-shell {
    height: 100%;
    box-sizing: border-box;
    padding: 73px 12px 12px;
    display: flex;
    flex-direction: column;
    min-height: 0;
}

.left-sidebar h2,
.inspector h2 {
    margin: 0;
    font-size: 16px;
    font-weight: 700;
}

.left-sidebar h2 {
    margin-bottom: 4px;
}

.editor-layout {
    display: grid;
    grid-template-columns: 148px minmax(0, 1fr) 240px;
    gap: 12px;
    align-items: stretch;
    flex: 1;
    min-height: 0;
}

.preview-column,
.inspector,
.left-sidebar {
    min-width: 0;
}

.left-sidebar,
.inspector {
    display: flex;
    flex-direction: column;
    gap: 8px;
    height: 100%;
    box-sizing: border-box;
    padding: 0;
    background: var(--background);
    overflow: auto;
}

.preview-column {
    min-height: 0;
    height: 100%;
    display: flex;
    align-items: flex-start;
    justify-content: center;
    container-type: size;
    padding: 0;
    box-sizing: border-box;
}

.inspector-actions {
    display: flex;
    align-items: center;
    justify-content: stretch;
    gap: 8px;
    flex: 0 0 auto;
}

.inspector-actions .editor-button.wide {
    flex: 1;
    min-width: 0;
}

.preview-frame {
    width: min(100cqw, calc(100cqh * 16 / 9));
    height: min(100cqh, calc(100cqw * 9 / 16));
    aspect-ratio: 16 / 9;
    border-radius: 12px;
    overflow: hidden;
    box-shadow: var(--box-shadow);
    background: #000;
}

.mode-button,
.preset-button,
.editor-button,
.clock-style-card {
    box-sizing: border-box;
    border: none;
    border-radius: 10px;
    padding: 8px 12px;
    background: var(--search-color);
    color: var(--color);
    cursor: pointer;
    text-align: center;
    font-size: 14px;
    height: auto;
}

.left-sidebar .mode-button,
.left-sidebar .preset-button {
    width: 100%;
}

.editor-button.wide {
    min-width: 112px;
    padding-left: 22px;
    padding-right: 22px;
}

.mode-button.active,
.editor-button {
    background: var(--blue);
    color: white;
}

.editor-button.secondary {
    background: var(--search-color);
    color: var(--color);
}

.mode-button {
    background: var(--background);
    color: var(--color);
}

.mode-button.active {
    background: var(--blue);
    color: white;
}

.preset-button {
    background: var(--button-active-color);
    color: var(--color);
}

.preset-button:hover,
.mode-button:hover {
    filter: brightness(1.12);
}

.mode-button.active:hover {
    filter: none;
}

.editor-button.saved {
    background: var(--button-active-color);
    color: var(--color);
}

.editor-button:disabled {
    opacity: 0.7;
    cursor: default;
}

.editor-button.saved:disabled {
    opacity: 1;
}

.panel-section {
    background: var(--div-color);
    border-radius: 12px;
    box-shadow: var(--box-shadow);
    padding: 10px;
    overflow: hidden;
    flex-shrink: 0;
}

.left-sidebar .panel-section {
    display: flex;
    flex-direction: column;
    gap: 8px;
}

.clock-style-grid {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 6px;
}

.clock-style-card {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
    padding: 4px 2px 6px;
    border: 1px solid var(--slider-base);
    border-radius: 8px;
    background: var(--background);
    color: var(--color);
}

.clock-style-card.active {
    border-color: var(--blue);
    box-shadow: inset 0 0 0 1px var(--blue);
}

.clock-preview {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 28px;
    height: 28px;
    border-radius: 6px;
    background: #2a241c;
}

.clock-preview.style-1,
.clock-preview.style-3 {
    background: #000;
}

.clock-preview.style-2 {
    background: #1a1a1a;
}

.clock-preview-face {
    position: relative;
    width: 72%;
    height: 72%;
    border-radius: 50%;
    background: #141414;
    border: 2px solid #333;
    box-sizing: border-box;
}

.clock-preview.style-1 .clock-preview-face,
.clock-preview.style-3 .clock-preview-face {
    background: #f3efe6;
    border-color: #c8c0b0;
}

.clock-preview.style-2 .clock-preview-face {
    background: #1b1b1b;
    border-color: #555;
}

.clock-preview-hand {
    position: absolute;
    left: 50%;
    bottom: 50%;
    transform-origin: 50% 100%;
    border-radius: 2px;
}

.clock-preview-hand.hour {
    width: 3px;
    height: 28%;
    margin-left: -1.5px;
    background: #fff;
    transform: rotate(40deg);
}

.clock-preview-hand.minute {
    width: 2px;
    height: 38%;
    margin-left: -1px;
    background: #fff;
    transform: rotate(140deg);
}

.clock-preview-hand.second {
    width: 1px;
    height: 42%;
    margin-left: -0.5px;
    background: #e74c3c;
    transform: rotate(210deg);
}

.clock-preview.style-1 .clock-preview-hand.hour,
.clock-preview.style-1 .clock-preview-hand.minute,
.clock-preview.style-3 .clock-preview-hand.hour,
.clock-preview.style-3 .clock-preview-hand.minute {
    background: #222;
}

.clock-preview.style-1 .clock-preview-hand.second {
    background: #e74c3c;
}

.css-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    margin-bottom: 6px;
}

.css-header h2 {
    margin: 0;
}

.docs-button {
    box-sizing: border-box;
    border: 1px solid var(--slider-base);
    border-radius: 8px;
    background: var(--background);
    color: var(--color);
    cursor: pointer;
    font-size: 14px;
    padding: 4px 8px;
    height: auto;
    white-space: nowrap;
}

.docs-button:hover {
    filter: brightness(1.12);
}

.docs-overlay {
    position: fixed;
    inset: 0;
    z-index: 20;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 24px;
    background: var(--overlay-color);
}

.docs-modal {
    width: min(860px, 100%);
    max-height: min(720px, calc(100vh - 48px));
    display: flex;
    flex-direction: column;
    background: var(--div-color);
    color: var(--color);
    border-radius: 12px;
    box-shadow: var(--box-shadow);
    overflow: hidden;
}

.docs-modal-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 16px 20px;
}

.docs-modal-header h2 {
    margin: 0;
    font-size: 16px;
}

.docs-close {
    box-sizing: border-box;
    border: none;
    border-radius: 10px;
    padding: 8px 12px;
    background: var(--background);
    color: var(--color);
    cursor: pointer;
    font-size: 14px;
    height: auto;
}

.docs-close:hover {
    filter: brightness(1.12);
}

.docs-modal-body {
    padding: 0 20px 20px;
    overflow: auto;
    font-size: 14px;
}

.docs-modal-body p {
    margin: 0 0 12px;
}

.reset-modal {
    width: min(420px, 100%);
}

.reset-modal-actions {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
}

.reset-cancel {
    background: var(--background);
    color: var(--color);
}

.docs-table {
    width: 100%;
    border-collapse: collapse;
    margin-bottom: 12px;
}

.docs-table th,
.docs-table td {
    text-align: left;
    vertical-align: top;
    padding: 8px 10px;
    border-bottom: 1px solid var(--slider-base);
    font-size: 14px;
}

.docs-table th {
    font-size: 16px;
}

.docs-table code,
.docs-modal-body code {
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 14px;
}

.inspector h2 {
    margin: 0 0 6px;
}

.inspector .panel-section:has(.clock-style-grid) h2 {
    margin-bottom: 4px;
}

.toggle-row,
.color-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    margin: 8px 0 0;
    font-size: 14px;
}

.color-controls {
    display: flex;
    align-items: center;
    gap: 8px;
}

.color-swatch {
    appearance: none;
    -webkit-appearance: none;
    width: 28px;
    height: 28px;
    padding: 0;
    border: 1px solid var(--slider-base);
    border-radius: 8px;
    background: transparent;
    cursor: pointer;
    overflow: hidden;
    flex: 0 0 28px;
}

.color-swatch::-webkit-color-swatch-wrapper {
    padding: 0;
}

.color-swatch::-webkit-color-swatch {
    border: none;
    border-radius: 8px;
}

.color-swatch::-moz-color-swatch {
    border: none;
    border-radius: 8px;
}

.hex-input,
.font-select,
.box-field input,
.css-input {
    box-sizing: border-box;
    background: var(--background);
    color: var(--color);
    border: 1px solid var(--slider-base);
    border-radius: 6px;
    font-size: 14px;
}

.hex-input {
    width: 84px;
    min-width: 0;
    height: 28px;
    padding: 0 8px;
}

.font-select {
    width: 148px;
    min-width: 0;
    height: 28px;
    padding: 0 8px;
}

.box-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 8px;
}

.box-field {
    display: flex;
    align-items: center;
    gap: 8px;
    height: 30px;
    padding: 0 8px;
    background: var(--background);
    border: 1px solid var(--slider-base);
    border-radius: 6px;
}

.box-field span {
    color: var(--subtext-color);
    font-size: 14px;
    font-weight: 700;
    width: 14px;
}

.box-field input {
    flex: 1;
    min-width: 0;
    height: 100%;
    border: none;
    background: transparent;
    padding: 0;
    font-size: 14px;
}

.box-field input::-webkit-outer-spin-button,
.box-field input::-webkit-inner-spin-button {
    -webkit-appearance: none;
    margin: 0;
}

.box-field input[type="number"] {
    appearance: textfield;
}

.css-input {
    display: block;
    width: 100%;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 14px;
    margin-bottom: 8px;
    padding: 8px 10px;
    resize: vertical;
}

.css-error {
    margin: 8px 0 0;
    color: #c0392b;
    font-size: 14px;
}

@media (max-width: 900px) {
    .editor-layout {
        grid-template-columns: 1fr;
    }

    .left-sidebar {
        height: auto;
        flex-direction: row;
        flex-wrap: wrap;
    }

    .left-sidebar .panel-section {
        flex: 1;
    }

    .left-sidebar .mode-button,
    .left-sidebar .preset-button {
        width: auto;
        flex: 1;
    }
}
</style>
