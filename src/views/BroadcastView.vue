<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from "vue";
import { useBroadcastAPI } from "@/composables/broadcast";
import type { ChurchData } from "@/scripts/broadcast";
import { readable_text_color } from "@/scripts/hex";

// Thanks to Vasko Petrov for supplying the clock
// https://codepen.io/vaskopetrov/pen/yVEXjz
const CLOCK_SIZE = 600;
const hours = ref<string>("");
const minutes = ref<string>("");
const seconds = ref<string>("");
const digital_time = ref<string>("");
function clock() {
    const d = new Date();
    const h = d.getHours();
    const m = d.getMinutes();
    const s = d.getSeconds();

    const hDeg = h * 30 + m * (360 / 720);
    const mDeg = m * 6 + s * (360 / 3600);
    const sDeg = s * 6;

    hours.value = `rotate(${hDeg}deg)`;
    minutes.value = `rotate(${mDeg}deg)`;
    seconds.value = `rotate(${sDeg}deg)`;

    // 12-hour format. 12 % 12 is 0, so noon and midnight must display as 12.
    const am_pm = h >= 12 ? "PM" : "AM";
    const hrs = h % 12 || 12;
    digital_time.value = `${hrs}:${m < 10 ? "0" + m : m} ${am_pm}`;
}

function clockNumberPosition(index: number) {
    const radius = 225;
    const angle = (index - 3) * 30 * (Math.PI / 180); // Offset for correct placement
    const x = radius * Math.cos(angle);
    const y = radius * Math.sin(angle);

    return {
        transform: `translate(${x}px, ${y}px)`,
    };
}

clock();
setInterval(clock, 100);

const show_clock = ref<boolean>(false);
const show_hymnal = ref<boolean>(false);
const small_screen = ref<boolean>(false);
const fill_clock = ref<boolean>(false);
const song_number = ref<string>("");
const verses = ref<string>("");
const color = ref<string>("");
const bg_color = ref<string>("#b49267");
const text_color = computed(() => readable_text_color(bg_color.value));
const book_name = ref<string>("Unauthorized");
const verses_visible = ref<boolean>(false);
const is_bible_reading = ref<boolean>(false);
const top_text = ref<string>("");
const bottom_text = ref<string>("");
const viewport_width = ref<number>(window.innerWidth);
const viewport_height = ref<number>(window.innerHeight);

const preview_params = new URLSearchParams(window.location.search);
const is_preview = import.meta.env.DEV && preview_params.get("preview") != null;

const verses_compact = computed(() => verses.value.length > 30);
const show_clear_clock = computed(() => song_number.value.length == 0 && !is_bible_reading.value && show_clock.value);
const clock_scale = computed(() => {
    const available = Math.min(viewport_width.value, viewport_height.value);
    if (fill_clock.value) {
        return (available * 0.98) / CLOCK_SIZE;
    }
    if (small_screen.value) {
        return (available * 0.82) / CLOCK_SIZE;
    }
    return 1;
});
const clock_scale_css = computed(() => String(clock_scale.value));

const broadcast_api = useBroadcastAPI();

function on_resize() {
    viewport_width.value = window.innerWidth;
    viewport_height.value = window.innerHeight;
}

function apply_preview() {
    const mode = preview_params.get("preview") || "song";
    small_screen.value = preview_params.get("small") == "1";
    fill_clock.value = preview_params.get("fill") == "1";
    show_clock.value = preview_params.get("clock") != "0";
    show_hymnal.value = preview_params.get("hymnal") != "0";
    if (preview_params.get("bg")) {
        bg_color.value = preview_params.get("bg") as string;
    }

    is_bible_reading.value = mode == "bible";
    if (mode == "bible") {
        song_number.value = "";
        top_text.value = preview_params.get("book") || "1 Thessalonians";
        bottom_text.value = preview_params.get("reading") || "5:16-18";
        return;
    }

    if (mode == "clear") {
        song_number.value = "";
        verses.value = "";
        verses_visible.value = false;
        book_name.value = "";
        return;
    }

    song_number.value = preview_params.get("song") || "247";
    const preview_verses = preview_params.get("verses");
    if (preview_verses == "all") {
        verses.value = "All Verses";
        verses_visible.value = false;
    } else if (preview_verses == "") {
        verses.value = "";
        verses_visible.value = false;
    } else {
        verses.value = preview_verses || "1, 2, 3";
        verses_visible.value = true;
    }
    book_name.value = preview_params.get("hymnal_name") || "Zion's Harp";
    color.value = "#000000";
}

async function set_data() {
    if (is_preview) {
        apply_preview();
        return;
    }

    if (!broadcast_api.is_ready) {
        return;
    }

    const data: ChurchData = (await broadcast_api.getCurrentBroadcast()) as ChurchData;
    is_bible_reading.value = data.BOOK_ID.S == "BIBLE";
    show_clock.value = data.SHOW_CLOCK?.BOOL ?? false;
    show_hymnal.value = data.SHOW_BOOK?.BOOL ?? false;
    small_screen.value = data.SMALL_SCREEN?.BOOL ?? false;
    fill_clock.value = data.FILL_CLOCK?.BOOL ?? false;
    if (data.BG_COLOR?.S) {
        bg_color.value = data.BG_COLOR.S;
    }

    if (is_bible_reading.value) {
        top_text.value = data.SONG_NUMBER.S;
        bottom_text.value = data.BOOK_COLOR.S;
        song_number.value = "";
    } else {
        song_number.value = data.SONG_NUMBER.S;

        verses_visible.value = false;
        if (data.VERSES.NS[0] == -1) {
            verses.value = "";
        } else if (data.VERSES.NS[0] == -2) {
            verses.value = "All Verses";
        } else {
            data.VERSES.NS.sort((a, b) => a - b);
            verses.value = data.VERSES.NS.join(", ");
            verses_visible.value = true;
        }
        color.value = data.BOOK_COLOR.S;
        book_name.value = data.BOOK_ID.S;
    }
}

onMounted(() => {
    window.addEventListener("resize", on_resize);
    if (is_preview) {
        apply_preview();
    }
});
onUnmounted(() => {
    window.removeEventListener("resize", on_resize);
});
setInterval(set_data, 1000);
</script>

<template>
    <div
        class="broadcast-root"
        :class="{
            'profile-small': small_screen,
            'no-hymnal': !show_hymnal,
            'fill-clock': fill_clock,
            'has-clock': show_clock,
            'verses-compact': verses_compact,
        }"
    >
        <div class="background-cover"></div>
        <div v-if="is_bible_reading" class="bible-info">
            <h2 class="top-text broadcast-text">{{ top_text }}</h2>
            <h2 class="bottom-text broadcast-text">{{ bottom_text }}</h2>
            <h2 v-if="show_clock" class="digital-clock broadcast-text">{{ digital_time }}</h2>
        </div>
        <div v-else-if="song_number.length > 0" class="song-info">
            <h1 class="song-number broadcast-text">{{ song_number }}</h1>
            <div class="verses-block">
                <h3 class="verses-label broadcast-text" v-if="verses_visible">Verses:</h3>
                <h2 class="verses broadcast-text">{{ verses }}</h2>
            </div>
            <div class="song-footer">
                <h2 v-if="show_hymnal" class="book-name broadcast-text">{{ book_name }}</h2>
                <h2 v-if="show_clock" class="digital-clock broadcast-text">{{ digital_time }}</h2>
            </div>
        </div>

        <div v-if="show_clear_clock" class="clock">
            <div class="dot"></div>
            <div>
                <div class="hour-hand" :style="{ transform: hours }"></div>
                <div class="minute-hand" :style="{ transform: minutes }"></div>
                <div class="second-hand" :style="{ transform: seconds }"></div>
            </div>
            <span v-for="i in 12" :key="i" :style="clockNumberPosition(i)">{{ i }}</span>
            <div class="diallines" v-for="i in 60" :key="i" :style="{ transform: 'rotate(' + 6 * i + 'deg)' }"></div>
        </div>
    </div>
</template>

<style scoped>
.broadcast-root {
    position: fixed;
    inset: 0;
    overflow: hidden;
}

.background-cover {
    background-color: v-bind(bg_color);
    width: 100%;
    height: 100%;
    position: fixed;
    z-index: -1;
}

.broadcast-text {
    color: v-bind(text_color);
    margin: 0;
}

.song-info,
.bible-info {
    display: flex;
    flex-direction: column;
    width: 100%;
    height: 100%;
    padding: 3vh 4vw 3vh 4vw;
    box-sizing: border-box;
}

.song-number {
    font-size: 52vh;
    line-height: 0.85;
    font-weight: 700;
}

.verses-block {
    flex: 1;
    display: flex;
    flex-direction: column;
    justify-content: center;
    min-height: 0;
}

.verses-label {
    font-size: 6.5vh;
    line-height: 1;
    font-weight: 700;
}

.verses {
    font-size: 14vh;
    line-height: 1.05;
    font-weight: 700;
    max-width: 92vw;
}

.verses-compact .verses {
    font-size: 9vh;
}

.song-footer {
    display: flex;
    justify-content: space-between;
    align-items: flex-end;
    gap: 3vw;
    min-height: 12vh;
}

.book-name {
    font-size: 8.5vh;
    line-height: 1;
    font-weight: 700;
}

.digital-clock {
    font-size: 12vh;
    line-height: 1;
    font-weight: 700;
    margin-left: auto;
    text-align: right;
}

.top-text {
    font-size: 18vh;
    line-height: 0.95;
    font-weight: 700;
    max-width: 92vw;
}

.bottom-text {
    font-size: 16vh;
    line-height: 1;
    font-weight: 700;
    margin-top: 3vh;
}

.bible-info .digital-clock {
    margin-top: auto;
}

.profile-small .song-number {
    font-size: 42vh;
}

.profile-small .verses-label {
    font-size: 8vh;
}

.profile-small .verses {
    font-size: 18vh;
}

.profile-small.verses-compact .verses {
    font-size: 11vh;
}

.profile-small .book-name {
    font-size: 12vh;
}

.profile-small .digital-clock {
    font-size: 13vh;
}

.profile-small .top-text {
    font-size: 22vh;
}

.profile-small .bottom-text {
    font-size: 20vh;
}

.profile-small.no-hymnal .verses-label {
    font-size: 9vh;
}

.profile-small.no-hymnal .verses {
    font-size: 22vh;
}

.profile-small.no-hymnal.verses-compact .verses {
    font-size: 13vh;
}

.no-hymnal .song-footer {
    justify-content: flex-end;
}

/* Clock CSS */
.clock {
    background: rgb(20, 20, 20);
    width: 600px;
    height: 600px;
    border-radius: 50%;
    border: 14px solid #333;
    position: fixed;
    left: 50%;
    top: 50%;
    box-shadow: 0 2vw 4vw -1vw rgba(0, 0, 0, 0.8);
    transform: translate(-50%, -50%) scale(v-bind(clock_scale_css));
    transform-origin: center center;
}

.fill-clock .clock {
    box-shadow: none;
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
    font-family: sans-serif;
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
</style>
