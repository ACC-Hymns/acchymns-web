<script setup lang="ts">
import { onMounted, onUnmounted, ref } from "vue";
import BroadcastStage, { type BroadcastContent } from "@/components/BroadcastStage.vue";
import { useBroadcastAPI } from "@/composables/broadcast";
import type { ChurchData } from "@/scripts/broadcast";
import { default_display_settings, settings_from_church, small_screen_preset, type DisplaySettings } from "@/scripts/display_settings";

const settings = ref<DisplaySettings>(default_display_settings());
const content = ref<BroadcastContent>({
    mode: "clear",
    song_number: "",
    verses: "",
    verses_label: false,
    book_name: "",
    bible_book: "",
    bible_reading: "",
});

const preview_params = new URLSearchParams(window.location.search);
const is_preview = import.meta.env.DEV && preview_params.get("preview") != null;
const broadcast_api = useBroadcastAPI();
let poll_timer = 0;

function apply_preview() {
    const mode = preview_params.get("preview") || "song";
    const next = preview_params.get("small") == "1" ? small_screen_preset() : default_display_settings();
    if (preview_params.get("clock") == "0") {
        next.elements.dc.visible = false;
        next.elements.ac.visible = false;
        next.show_clock = false;
    }
    if (preview_params.get("hymnal") == "0") {
        next.elements.bn.visible = false;
        next.show_book = false;
    }
    if (preview_params.get("fill") == "1") {
        next.elements.ac.scale = 176;
    }
    if (preview_params.get("bg")) {
        next.bg = preview_params.get("bg") as string;
    }
    if (preview_params.get("css")) {
        next.css = preview_params.get("css") as string;
    }
    settings.value = next;

    if (mode == "bible") {
        content.value = {
            mode: "bible",
            song_number: "",
            verses: "",
            verses_label: false,
            book_name: "",
            bible_book: preview_params.get("book") || "1 Thessalonians",
            bible_reading: preview_params.get("reading") || "5:16-18",
        };
        return;
    }

    if (mode == "clear") {
        content.value = {
            mode: "clear",
            song_number: "",
            verses: "",
            verses_label: false,
            book_name: "",
            bible_book: "",
            bible_reading: "",
        };
        return;
    }

    const preview_verses = preview_params.get("verses");
    let verses = preview_verses || "1, 2, 3";
    let verses_label = true;
    if (preview_verses == "all") {
        verses = "All Verses";
        verses_label = false;
    } else if (preview_verses == "") {
        verses = "";
        verses_label = false;
    }

    content.value = {
        mode: "song",
        song_number: preview_params.get("song") || "247",
        verses,
        verses_label,
        book_name: preview_params.get("hymnal_name") || "Zion's Harp",
        bible_book: "",
        bible_reading: "",
    };
}

function apply_church_data(data: ChurchData) {
    settings.value = settings_from_church(data);
    const is_bible_reading = data.BOOK_ID.S == "BIBLE";

    if (is_bible_reading) {
        content.value = {
            mode: "bible",
            song_number: "",
            verses: "",
            verses_label: false,
            book_name: "",
            bible_book: data.SONG_NUMBER.S,
            bible_reading: data.BOOK_COLOR.S,
        };
        return;
    }

    if (!data.SONG_NUMBER.S) {
        content.value = {
            mode: "clear",
            song_number: "",
            verses: "",
            verses_label: false,
            book_name: "",
            bible_book: "",
            bible_reading: "",
        };
        return;
    }

    let verses = "";
    let verses_label = false;
    if (data.VERSES.NS[0] == -2) {
        verses = "All Verses";
    } else if (data.VERSES.NS[0] != -1) {
        data.VERSES.NS.sort((a, b) => a - b);
        verses = data.VERSES.NS.join(", ");
        verses_label = true;
    }

    content.value = {
        mode: "song",
        song_number: data.SONG_NUMBER.S,
        verses,
        verses_label,
        book_name: data.BOOK_ID.S,
        bible_book: "",
        bible_reading: "",
    };
}

async function set_data() {
    if (is_preview) {
        apply_preview();
        return;
    }
    if (!broadcast_api.is_ready) {
        return;
    }
    const data = (await broadcast_api.getCurrentBroadcast()) as ChurchData | null;
    if (!data) return;
    apply_church_data(data);
}

onMounted(() => {
    if (is_preview) {
        apply_preview();
    }
    poll_timer = window.setInterval(set_data, 1000);
});

onUnmounted(() => {
    window.clearInterval(poll_timer);
});
</script>

<template>
    <div class="broadcast-page">
        <BroadcastStage :settings="settings" :content="content" />
    </div>
</template>

<style scoped>
.broadcast-page {
    position: fixed;
    inset: 0;
}
</style>
