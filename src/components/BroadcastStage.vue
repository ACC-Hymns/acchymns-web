<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from "vue";
import { readable_text_color } from "@/scripts/hex";
import { sanitize_css } from "@/scripts/css_sanitize";
import { display_font_stack, load_google_font } from "@/scripts/google_fonts";
import {
    CLOCK_BASE_SIZE,
    CLOCK_SCALE_MAX,
    CLOCK_SCALE_MIN,
    TEXT_SIZE_MAX,
    TEXT_SIZE_MIN,
    clamp,
    clone_display_settings,
    type DisplaySettings,
    type ElementId,
    type TextElementId,
} from "@/scripts/display_settings";

export type BroadcastContent = {
    mode: "song" | "bible" | "clear";
    song_number: string;
    verses: string;
    verses_label: boolean;
    book_name: string;
    bible_book: string;
    bible_reading: string;
};

const props = withDefaults(
    defineProps<{
        settings: DisplaySettings;
        content: BroadcastContent;
        editable?: boolean;
        selected?: ElementId | "";
    }>(),
    {
        editable: false,
        selected: "",
    },
);

const emit = defineEmits<{
    select: [id: ElementId | ""];
    "update:settings": [settings: DisplaySettings];
}>();

const hours = ref<string>("");
const minutes = ref<string>("");
const seconds = ref<string>("");
const digital_time = ref<string>("");
const stage = ref<HTMLElement>();
const stage_width = ref<number>(1);
const stage_height = ref<number>(1);
type ResizeCorner = "nw" | "ne" | "sw" | "se";

const drag_id = ref<ElementId | "">("");
const drag_start = ref({ x: 0, y: 0, origin_x: 0, origin_y: 0 });
const drag_box = ref<BoxPct | null>(null);
const drag_targets = ref<{ xs: number[]; ys: number[] }>({
    xs: [0, 50, 100],
    ys: [0, 50, 100],
});
const guides = ref<{ x: number[]; y: number[] }>({ x: [], y: [] });
const SNAP_PX = 8;
const CLOCK_BORDER = 14;
const hover_id = ref<ElementId | "">("");
const hover_outline = ref<Record<string, string> | null>(null);
const selected_outline = ref<Record<string, string> | null>(null);
const handle_styles = ref<Record<ResizeCorner, Record<string, string>> | null>(null);

type BoxPct = {
    left: number;
    right: number;
    top: number;
    bottom: number;
    cx: number;
    cy: number;
};
const resize_id = ref<ElementId | "">("");
const resize_corner = ref<ResizeCorner>("se");
const resize_start = ref({
    pointer_x: 0,
    pointer_y: 0,
    size: 0,
    scale: 0,
    x: 0,
    y: 0,
    width: 1,
    height: 1,
    opposite_x: 0,
    opposite_y: 0,
    start_distance: 1,
    center_x: 0,
    center_y: 0,
});
const resize_corners: ResizeCorner[] = ["nw", "ne", "sw", "se"];

function clock() {
    const d = new Date();
    const h = d.getHours();
    const m = d.getMinutes();
    const s = d.getSeconds();

    hours.value = `rotate(${h * 30 + m * (360 / 720)}deg)`;
    minutes.value = `rotate(${m * 6 + s * (360 / 3600)}deg)`;
    seconds.value = `rotate(${s * 6}deg)`;

    const am_pm = h >= 12 ? "PM" : "AM";
    const hrs = h % 12 || 12;
    digital_time.value = `${hrs}:${m < 10 ? "0" + m : m} ${am_pm}`;
}

function clockNumberPosition(index: number) {
    const radius = 225;
    const angle = (index - 3) * 30 * (Math.PI / 180);
    const x = radius * Math.cos(angle);
    const y = radius * Math.sin(angle);
    return { transform: `translate(${x}px, ${y}px)` };
}

clock();
const clock_timer = window.setInterval(() => {
    clock();
    if (props.editable) update_outlines();
}, 100);

const text_color = computed(() => readable_text_color(props.settings.bg));
const text_color_css = computed(() => text_color.value);
const display_font_css = computed(() => display_font_stack(props.settings.font));
const sanitized = computed(() => sanitize_css(props.settings.css));
const verses_compact = computed(() => props.content.verses.length > 30 && props.settings.elements.vs.size == 14);
const show_song = computed(() => props.content.mode == "song" && props.content.song_number.length > 0);
const show_bible = computed(() => props.content.mode == "bible");
const show_clear_clock = computed(() => props.content.mode == "clear" && (props.editable || props.settings.elements.ac.visible));
const clock_scale = computed(() => {
    const reference_height = 1080;
    const stage_base = Math.min(stage_width.value, stage_height.value) * (CLOCK_BASE_SIZE / reference_height);
    return String((stage_base * (props.settings.elements.ac.scale / 100)) / CLOCK_BASE_SIZE);
});
const clock_anchor_style = computed(() => {
    const reference_height = 1080;
    const stage_base = Math.min(stage_width.value, stage_height.value) * (CLOCK_BASE_SIZE / reference_height);
    const face = stage_base * (props.settings.elements.ac.scale / 100);
    const size = face * ((CLOCK_BASE_SIZE + CLOCK_BORDER * 2) / CLOCK_BASE_SIZE);
    return {
        left: `${props.settings.elements.ac.x}%`,
        top: `${props.settings.elements.ac.y}%`,
        width: `${size}px`,
        height: `${size}px`,
    };
});

function text_style(id: TextElementId) {
    const element = props.settings.elements[id];
    const size = id == "vs" && verses_compact.value ? 9 : element.size;
    if (id == "dc") {
        return {
            fontSize: `${size}cqh`,
            left: `${element.x}cqw`,
            top: `${element.y}cqh`,
            transform: "translateX(-100%)",
            textAlign: "right" as const,
        };
    }
    return {
        fontSize: `${size}cqh`,
        left: `${element.x}cqw`,
        top: `${element.y}cqh`,
    };
}

function is_visible(id: TextElementId) {
    if (!props.settings.elements[id].visible && !props.editable) return false;
    if (id == "vl") return props.content.verses_label;
    if (id == "vs") return props.content.verses.length > 0;
    return true;
}

function is_hidden(id: ElementId) {
    return props.editable && !props.settings.elements[id].visible;
}

function measure() {
    if (!stage.value) return;
    stage_width.value = stage.value.clientWidth || 1;
    stage_height.value = stage.value.clientHeight || 1;
}

function editable_ids(): ElementId[] {
    const ids: ElementId[] = [];
    if (show_song.value) {
        for (const id of ["sn", "vl", "vs", "bn", "dc"] as TextElementId[]) {
            if (is_visible(id)) ids.push(id);
        }
    } else if (show_bible.value) {
        for (const id of ["bt", "br", "dc"] as TextElementId[]) {
            if (is_visible(id)) ids.push(id);
        }
    } else if (show_clear_clock.value) {
        ids.push("ac");
    }
    return ids;
}

function element_node(id: ElementId) {
    return stage.value?.querySelector(`[data-element-id="${id}"]`) ?? null;
}

function text_ink_rect(node: Element) {
    const text = node.textContent?.trim() ?? "";
    const fallback = node.getBoundingClientRect();
    if (!text) return fallback;
    const style = getComputedStyle(node);
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");
    if (!context) return fallback;
    context.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    if ("letterSpacing" in context) {
        context.letterSpacing = style.letterSpacing;
    }
    const metrics = context.measureText(text);
    const range = document.createRange();
    range.selectNodeContents(node);
    const box = range.getBoundingClientRect();
    const baseline = box.top + metrics.fontBoundingBoxAscent;
    const left = box.left - metrics.actualBoundingBoxLeft;
    const right = box.left + metrics.actualBoundingBoxRight;
    const top = baseline - metrics.actualBoundingBoxAscent;
    const bottom = baseline + metrics.actualBoundingBoxDescent;
    return new DOMRect(left, top, Math.max(right - left, 1), Math.max(bottom - top, 1));
}

function visual_rect(id: ElementId) {
    const node = element_node(id);
    if (!node) return null;
    if (id == "ac") {
        return (node.querySelector(".clock") ?? node).getBoundingClientRect();
    }
    return text_ink_rect(node);
}

function outline_style(id: ElementId) {
    if (!stage.value) return null;
    const rect = visual_rect(id);
    if (!rect) return null;
    const stage_rect = stage.value.getBoundingClientRect();
    return {
        left: `${rect.left - stage_rect.left}px`,
        top: `${rect.top - stage_rect.top}px`,
        width: `${rect.width}px`,
        height: `${rect.height}px`,
    };
}

function handle_style(id: ElementId, corner: ResizeCorner) {
    if (!stage.value) return null;
    const rect = visual_rect(id);
    if (!rect) return null;
    const stage_rect = stage.value.getBoundingClientRect();
    const x = corner.includes("w") ? rect.left : rect.right;
    const y = corner.includes("n") ? rect.top : rect.bottom;
    return {
        left: `${x - stage_rect.left}px`,
        top: `${y - stage_rect.top}px`,
    };
}

function update_outlines() {
    hover_outline.value = hover_id.value ? outline_style(hover_id.value) : null;
    selected_outline.value = props.selected ? outline_style(props.selected) : null;
    if (!props.selected) {
        handle_styles.value = null;
        return;
    }
    const next = {} as Record<ResizeCorner, Record<string, string>>;
    for (const corner of resize_corners) {
        const style = handle_style(props.selected, corner);
        if (!style) {
            handle_styles.value = null;
            return;
        }
        next[corner] = style;
    }
    handle_styles.value = next;
}

function hit_element(client_x: number, client_y: number): ElementId | "" {
    const ids = editable_ids();
    for (let i = ids.length - 1; i >= 0; i--) {
        const rect = visual_rect(ids[i]);
        if (rect && client_x >= rect.left && client_x <= rect.right && client_y >= rect.top && client_y <= rect.bottom) {
            return ids[i];
        }
    }
    return "";
}

function on_stage_pointer_down(event: PointerEvent) {
    if (!props.editable) return;
    const target = event.target as HTMLElement;
    if (target.classList.contains("resize-handle")) return;
    const id = hit_element(event.clientX, event.clientY);
    if (id) {
        on_pointer_down(id, event);
        return;
    }
    emit("select", "");
}

function on_stage_pointer_move(event: PointerEvent) {
    if (!props.editable || drag_id.value || resize_id.value) return;
    hover_id.value = hit_element(event.clientX, event.clientY);
    update_outlines();
}

function on_stage_pointer_leave() {
    hover_id.value = "";
    update_outlines();
}

function on_pointer_down(id: ElementId, event: PointerEvent) {
    if (!props.editable) return;
    event.preventDefault();
    emit("select", id);
    drag_id.value = id;
    resize_id.value = "";
    const element = id == "ac" ? props.settings.elements.ac : props.settings.elements[id];
    drag_start.value = {
        x: event.clientX,
        y: event.clientY,
        origin_x: element.x,
        origin_y: element.y,
    };
    drag_box.value = element_box(id);
    drag_targets.value = snap_targets(id);
    capture_pointer(event);
    window.addEventListener("pointermove", on_pointer_move);
    window.addEventListener("pointerup", on_pointer_up);
    window.addEventListener("pointercancel", on_pointer_up);
}

function capture_pointer(event: PointerEvent) {
    try {
        (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    } catch {
        // Window listeners still track the gesture if capture is unavailable.
    }
}

function on_resize_down(id: ElementId, corner: ResizeCorner, event: PointerEvent) {
    if (!props.editable) return;
    event.preventDefault();
    event.stopPropagation();
    emit("select", id);
    drag_id.value = "";
    resize_id.value = id;
    resize_corner.value = corner;
    const rect = visual_rect(id);
    if (!rect) return;
    const element = id == "ac" ? props.settings.elements.ac : props.settings.elements[id];
    const opposite_x = corner.includes("w") ? rect.right : rect.left;
    const opposite_y = corner.includes("n") ? rect.bottom : rect.top;
    const center_x = rect.left + rect.width / 2;
    const center_y = rect.top + rect.height / 2;
    const anchor_x = id == "ac" ? center_x : opposite_x;
    const anchor_y = id == "ac" ? center_y : opposite_y;
    resize_start.value = {
        pointer_x: event.clientX,
        pointer_y: event.clientY,
        size: id == "ac" ? 0 : props.settings.elements[id].size,
        scale: id == "ac" ? props.settings.elements.ac.scale : 0,
        x: element.x,
        y: element.y,
        width: Math.max(rect.width, 1),
        height: Math.max(rect.height, 1),
        opposite_x,
        opposite_y,
        start_distance: Math.max(Math.hypot(event.clientX - anchor_x, event.clientY - anchor_y), 1),
        center_x,
        center_y,
    };
    capture_pointer(event);
    window.addEventListener("pointermove", on_pointer_move);
    window.addEventListener("pointerup", on_pointer_up);
    window.addEventListener("pointercancel", on_pointer_up);
}

function on_pointer_move(event: PointerEvent) {
    if (!props.editable) return;
    if (resize_id.value) {
        resize_selected(event);
        return;
    }
    if (!drag_id.value) return;
    const next = clone_display_settings(props.settings);
    const dx = ((event.clientX - drag_start.value.x) / stage_width.value) * 100;
    const dy = ((event.clientY - drag_start.value.y) / stage_height.value) * 100;
    let next_x = clamp(drag_start.value.origin_x + dx, 0, 100);
    let next_y = clamp(drag_start.value.origin_y + dy, 0, 100);
    const snapped = snap_drag_position(drag_id.value, next_x, next_y);
    next_x = snapped.x;
    next_y = snapped.y;
    guides.value = snapped.guides;
    if (drag_id.value == "ac") {
        next.elements.ac.x = next_x;
        next.elements.ac.y = next_y;
    } else {
        next.elements[drag_id.value].x = next_x;
        next.elements[drag_id.value].y = next_y;
    }
    emit("update:settings", next);
}

function element_box(id: ElementId): BoxPct | null {
    if (!stage.value) return null;
    const rect = visual_rect(id);
    if (!rect) return null;
    const stage_rect = stage.value.getBoundingClientRect();
    const left = ((rect.left - stage_rect.left) / stage_rect.width) * 100;
    const top = ((rect.top - stage_rect.top) / stage_rect.height) * 100;
    const right = ((rect.right - stage_rect.left) / stage_rect.width) * 100;
    const bottom = ((rect.bottom - stage_rect.top) / stage_rect.height) * 100;
    return {
        left,
        right,
        top,
        bottom,
        cx: (left + right) / 2,
        cy: (top + bottom) / 2,
    };
}

function snap_targets(exclude: ElementId) {
    const xs = [0, 50, 100];
    const ys = [0, 50, 100];
    if (!stage.value) return { xs, ys };
    for (const node of Array.from(stage.value.querySelectorAll("[data-element-id]"))) {
        const id = node.getAttribute("data-element-id") as ElementId | null;
        if (!id || id == exclude) continue;
        const box = element_box(id);
        if (!box) continue;
        xs.push(box.left, box.cx, box.right);
        ys.push(box.top, box.cy, box.bottom);
    }
    return { xs, ys };
}

function best_snap(values: number[], targets: number[], threshold: number) {
    let best: { delta: number; guide: number } | null = null;
    for (const value of values) {
        for (const target of targets) {
            const delta = target - value;
            if (Math.abs(delta) <= threshold && (!best || Math.abs(delta) < Math.abs(best.delta))) {
                best = { delta, guide: target };
            }
        }
    }
    return best;
}

function snap_drag_position(id: ElementId, next_x: number, next_y: number) {
    const box = drag_box.value;
    if (!box) {
        return { x: next_x, y: next_y, guides: { x: [], y: [] } };
    }
    const shift_x = next_x - drag_start.value.origin_x;
    const shift_y = next_y - drag_start.value.origin_y;
    const proposed = {
        left: box.left + shift_x,
        right: box.right + shift_x,
        cx: box.cx + shift_x,
        top: box.top + shift_y,
        bottom: box.bottom + shift_y,
        cy: box.cy + shift_y,
    };
    const targets = drag_targets.value;
    const snap_x = best_snap([proposed.left, proposed.cx, proposed.right], targets.xs, (SNAP_PX / stage_width.value) * 100);
    const snap_y = best_snap([proposed.top, proposed.cy, proposed.bottom], targets.ys, (SNAP_PX / stage_height.value) * 100);
    return {
        x: clamp(next_x + (snap_x?.delta || 0), 0, 100),
        y: clamp(next_y + (snap_y?.delta || 0), 0, 100),
        guides: {
            x: snap_x ? [snap_x.guide] : [],
            y: snap_y ? [snap_y.guide] : [],
        },
    };
}

function resize_selected(event: PointerEvent) {
    const next = clone_display_settings(props.settings);
    if (resize_id.value == "ac") {
        const distance = Math.hypot(event.clientX - resize_start.value.center_x, event.clientY - resize_start.value.center_y);
        const factor = distance / resize_start.value.start_distance;
        next.elements.ac.scale = clamp(resize_start.value.scale * factor, CLOCK_SCALE_MIN, CLOCK_SCALE_MAX);
        emit("update:settings", next);
        return;
    }
    if (!resize_id.value) return;

    const distance = Math.hypot(event.clientX - resize_start.value.opposite_x, event.clientY - resize_start.value.opposite_y);
    const factor = distance / resize_start.value.start_distance;
    const next_size = clamp(resize_start.value.size * factor, TEXT_SIZE_MIN, TEXT_SIZE_MAX);
    const applied = next_size / resize_start.value.size;
    const width_pct = (resize_start.value.width / stage_width.value) * 100;
    const height_pct = (resize_start.value.height / stage_height.value) * 100;
    const next_width_pct = width_pct * applied;
    const next_height_pct = height_pct * applied;

    next.elements[resize_id.value].size = next_size;
    if (resize_id.value == "dc") {
        if (resize_corner.value.includes("e")) {
            next.elements.dc.x = clamp(resize_start.value.x + (next_width_pct - width_pct), 0, 100);
        }
    } else if (resize_corner.value.includes("w")) {
        next.elements[resize_id.value].x = clamp(resize_start.value.x - (next_width_pct - width_pct), 0, 100);
    }
    if (resize_corner.value.includes("n")) {
        next.elements[resize_id.value].y = clamp(resize_start.value.y - (next_height_pct - height_pct), 0, 100);
    }
    emit("update:settings", next);
}

function on_pointer_up() {
    drag_id.value = "";
    resize_id.value = "";
    drag_box.value = null;
    guides.value = { x: [], y: [] };
    window.removeEventListener("pointermove", on_pointer_move);
    window.removeEventListener("pointerup", on_pointer_up);
    window.removeEventListener("pointercancel", on_pointer_up);
}

let resize_observer: ResizeObserver | undefined;
const style_el = document.createElement("style");
style_el.setAttribute("data-broadcast-css", "");

watch(
    sanitized,
    value => {
        style_el.textContent = value.css;
    },
    { immediate: true },
);

watch(
    () => props.settings.font,
    font => {
        load_google_font(font);
    },
    { immediate: true },
);

watch(
    [() => props.settings, () => props.selected, () => props.content, hover_id, stage_width, stage_height],
    async () => {
        await nextTick();
        update_outlines();
    },
    { deep: true },
);

onMounted(() => {
    document.head.appendChild(style_el);
    measure();
    resize_observer = new ResizeObserver(measure);
    if (stage.value) resize_observer.observe(stage.value);
    update_outlines();
});

onUnmounted(() => {
    window.clearInterval(clock_timer);
    resize_observer?.disconnect();
    style_el.remove();
    on_pointer_up();
});
</script>

<template>
    <div
        ref="stage"
        class="broadcast-root"
        :class="{ editable, 'verses-compact': verses_compact }"
        :style="{ '--broadcast-text': text_color_css, fontFamily: display_font_css }"
        :data-clock-style="settings.clock_style"
        @pointerdown="on_stage_pointer_down"
        @pointermove="on_stage_pointer_move"
        @pointerleave="on_stage_pointer_leave"
    >
        <div class="background-cover" :style="{ backgroundColor: settings.bg }"></div>
        <span v-for="x in guides.x" :key="'gx-' + x" class="align-guide vertical" :style="{ left: x + '%' }"></span>
        <span v-for="y in guides.y" :key="'gy-' + y" class="align-guide horizontal" :style="{ top: y + '%' }"></span>
        <span v-if="editable && selected_outline" class="bounds-outline is-selected" :style="selected_outline"></span>
        <span v-if="editable && hover_outline && hover_id != selected" class="bounds-outline" :style="hover_outline"></span>
        <span
            v-for="corner in editable && selected && handle_styles ? resize_corners : []"
            :key="corner"
            class="resize-handle"
            :class="corner"
            :style="handle_styles?.[corner]"
            :aria-label="'Resize ' + selected + ' ' + corner"
            @pointerdown="selected && on_resize_down(selected, corner, $event)"
        ></span>

        <template v-if="show_song">
            <h1
                v-if="is_visible('sn')"
                class="stage-item song-number broadcast-text"
                data-element-id="sn"
                :class="{ 'is-selected': selected == 'sn', 'is-hidden': is_hidden('sn') }"
                :style="text_style('sn')"
            >
                {{ content.song_number }}
            </h1>
            <h3
                v-if="is_visible('vl')"
                class="stage-item verses-label broadcast-text"
                data-element-id="vl"
                :class="{ 'is-selected': selected == 'vl', 'is-hidden': is_hidden('vl') }"
                :style="text_style('vl')"
            >
                Verses:
            </h3>
            <h2
                v-if="is_visible('vs')"
                class="stage-item verses broadcast-text"
                data-element-id="vs"
                :class="{ 'is-selected': selected == 'vs', 'is-hidden': is_hidden('vs') }"
                :style="text_style('vs')"
            >
                {{ content.verses }}
            </h2>
            <h2
                v-if="is_visible('bn')"
                class="stage-item book-name broadcast-text"
                data-element-id="bn"
                :class="{ 'is-selected': selected == 'bn', 'is-hidden': is_hidden('bn') }"
                :style="text_style('bn')"
            >
                {{ content.book_name }}
            </h2>
            <h2
                v-if="is_visible('dc')"
                class="stage-item digital-clock broadcast-text"
                data-element-id="dc"
                :class="{ 'is-selected': selected == 'dc', 'is-hidden': is_hidden('dc') }"
                :style="text_style('dc')"
            >
                {{ digital_time }}
            </h2>
        </template>

        <template v-else-if="show_bible">
            <h2
                v-if="is_visible('bt')"
                class="stage-item top-text broadcast-text"
                data-element-id="bt"
                :class="{ 'is-selected': selected == 'bt', 'is-hidden': is_hidden('bt') }"
                :style="text_style('bt')"
            >
                {{ content.bible_book }}
            </h2>
            <h2
                v-if="is_visible('br')"
                class="stage-item bottom-text broadcast-text"
                data-element-id="br"
                :class="{ 'is-selected': selected == 'br', 'is-hidden': is_hidden('br') }"
                :style="text_style('br')"
            >
                {{ content.bible_reading }}
            </h2>
            <h2
                v-if="is_visible('dc')"
                class="stage-item digital-clock broadcast-text"
                data-element-id="dc"
                :class="{ 'is-selected': selected == 'dc', 'is-hidden': is_hidden('dc') }"
                :style="text_style('dc')"
            >
                {{ digital_time }}
            </h2>
        </template>

        <div
            v-if="show_clear_clock"
            class="clock-anchor"
            data-element-id="ac"
            :class="{ 'is-selected': selected == 'ac', 'is-hidden': is_hidden('ac') }"
            :style="clock_anchor_style"
        >
            <div class="clock" :class="'clock-style-' + settings.clock_style">
                <div class="dot"></div>
                <div>
                    <div class="hour-hand" :style="{ transform: hours }"></div>
                    <div class="minute-hand" :style="{ transform: minutes }"></div>
                    <div class="second-hand" :style="{ transform: seconds }"></div>
                </div>
                <span v-for="i in 12" :key="i" :style="clockNumberPosition(i)">{{ i }}</span>
                <div class="diallines" v-for="i in 60" :key="'dial-' + i" :style="{ transform: 'rotate(' + 6 * i + 'deg)' }"></div>
            </div>
        </div>
    </div>
</template>

<style scoped>
.broadcast-root {
    container-type: size;
    position: relative;
    width: 100%;
    height: 100%;
    overflow: hidden;
}

.broadcast-root.editable {
    overflow: visible;
}

.background-cover {
    position: absolute;
    inset: 0;
    z-index: 0;
}

.align-guide {
    position: absolute;
    background: #ff3b8d;
    z-index: 6;
    pointer-events: none;
}

.align-guide.vertical {
    top: 0;
    bottom: 0;
    width: 2px;
    margin-left: -1px;
}

.align-guide.horizontal {
    left: 0;
    right: 0;
    height: 2px;
    margin-top: -1px;
}

.stage-item {
    position: absolute;
    margin: 0;
    line-height: 1;
    font-weight: 700;
    z-index: 1;
    max-width: 92cqw;
    overflow: visible;
}

.broadcast-text {
    color: var(--broadcast-text);
}

.song-number {
    line-height: 0.85;
}

.verses {
    line-height: 1.05;
}

.digital-clock {
    text-align: right;
}

.editable,
.editable * {
    cursor: default;
}

.editable .stage-item,
.editable .clock-anchor {
    touch-action: none;
}

.bounds-outline {
    position: absolute;
    box-sizing: border-box;
    border: 2px solid #2196f3;
    pointer-events: none;
    z-index: 3;
}

.bounds-outline.is-selected {
    border-width: 0.4cqh;
}

.editable .stage-item.is-hidden,
.editable .clock-anchor.is-hidden {
    opacity: 0.35;
}

.resize-handle {
    position: absolute;
    width: 12px;
    height: 12px;
    background: #2196f3;
    border: 2px solid #fff;
    border-radius: 2px;
    box-sizing: border-box;
    z-index: 4;
    touch-action: none;
    transform: translate(-50%, -50%);
}

.resize-handle.nw,
.resize-handle.se {
    cursor: nwse-resize;
}

.resize-handle.ne,
.resize-handle.sw {
    cursor: nesw-resize;
}

.clock-anchor {
    position: absolute;
    transform: translate(-50%, -50%);
    z-index: 1;
}

.clock {
    background: rgb(20, 20, 20);
    width: 600px;
    height: 600px;
    border-radius: 50%;
    border: 14px solid #333;
    position: absolute;
    left: 50%;
    top: 50%;
    box-shadow: 0 2cqw 4cqw -1cqw rgba(0, 0, 0, 0.8);
    transform: translate(-50%, -50%) scale(v-bind(clock_scale));
    transform-origin: center center;
    z-index: 1;
    pointer-events: none;
}

.clock * {
    pointer-events: none;
}

.dot {
    width: 28px;
    height: 28px;
    border-radius: 100%;
    background: #ccc;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    margin: auto;
    position: absolute;
    z-index: 10;
    box-shadow: 0 2px 4px -1px black;
}

.hour-hand {
    position: absolute;
    z-index: 5;
    width: 12px;
    height: 132px;
    background: white;
    box-shadow: 0 2px 4px -1px black;
    top: 158px;
    transform-origin: 50% 144px;
    left: 50%;
    margin-left: -6px;
    border-top-left-radius: 50%;
    border-top-right-radius: 50%;
}

.minute-hand {
    position: absolute;
    z-index: 6;
    width: 12px;
    height: 200px;
    background: white;
    box-shadow: 0 2px 4px -1px black;
    top: 92px;
    left: 50%;
    margin-left: -6px;
    border-top-left-radius: 50%;
    border-top-right-radius: 50%;
    transform-origin: 50% 210px;
}

.second-hand {
    position: absolute;
    z-index: 7;
    width: 6px;
    height: 240px;
    background: red;
    box-shadow: 0 2px 4px -1px black;
    top: 52px;
    left: 50%;
    margin-left: -3px;
    border-top-left-radius: 50%;
    border-top-right-radius: 50%;
    transform-origin: 50% 250px;
}

.clock span {
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    margin: auto;
    display: inline-flex;
    justify-content: center;
    align-items: center;
    text-align: center;
    color: white;
    font-size: 72px;
    font-family: inherit;
    font-weight: 700;
    z-index: 4;
    transform-origin: center;
}

.diallines {
    position: absolute;
    z-index: 2;
    width: 4px;
    height: 10px;
    background: white;
    left: 50%;
    margin-left: -2px;
    transform-origin: 50% 300px;
    border-radius: 5px;
}
.diallines:nth-of-type(5n + 2) {
    position: absolute;
    z-index: 2;
    width: 8px;
    height: 30px;
    background: white;
    left: 50%;
    margin-left: -4px;
    transform-origin: 50% 300px;
}

.clock-style-1,
.clock-style-3 {
    background: #ffffff;
    border-color: #d0d0d0;
    box-shadow: 0 2cqw 4cqw -1cqw rgba(0, 0, 0, 0.25);
}

.clock-style-1 span,
.clock-style-3 span {
    color: #222;
}

.clock-style-1 .diallines,
.clock-style-1 .diallines:nth-of-type(5n + 2),
.clock-style-3 .diallines,
.clock-style-3 .diallines:nth-of-type(5n + 2) {
    background: #222;
}

.clock-style-1 .hour-hand,
.clock-style-1 .minute-hand,
.clock-style-3 .hour-hand,
.clock-style-3 .minute-hand {
    background: #222;
}

.clock-style-1 .dot,
.clock-style-3 .dot {
    background: #222;
}

.clock-style-2,
.clock-style-3 {
    box-shadow: none;
}

.clock-style-2 {
    background: #1b1b1b;
    border-color: #4a4a4a;
}

.clock-style-2 span,
.clock-style-3 span,
.clock-style-2 .second-hand,
.clock-style-3 .second-hand {
    display: none;
}

.clock-style-2 .hour-hand,
.clock-style-2 .minute-hand,
.clock-style-3 .hour-hand,
.clock-style-3 .minute-hand {
    width: 8px;
    margin-left: -4px;
}
</style>
