import { ref, computed } from "vue";
import { Preferences } from "@capacitor/preferences";
import { validate_token, type TokenAuthResponse, request_client, get } from "@/scripts/broadcast";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import type { ChurchData } from "@/scripts/broadcast";
import { settings_from_church } from "@/scripts/display_settings";

export function useBroadcastAPI() {
    const is_authorized = ref<boolean>(false);
    const church_id = ref<string>("");
    const show_clock = ref<boolean>(false);
    const show_book = ref<boolean>(false);
    const client = ref<DynamoDBClient | null>(null);
    const is_ready = computed(() => is_authorized.value && church_id.value != "" && client.value != null);

    async function execute() {
        const token = await Preferences.get({ key: "broadcasting_auth_token" });
        const response = await validate_token(token.value || "");
        is_authorized.value = response.status == 200;
        church_id.value = (response.data as TokenAuthResponse).church_id;
        client.value = request_client();

        const data = await getCurrentBroadcast();
        if (!data) return;
        const settings = settings_from_church(data);
        show_clock.value = settings.show_clock;
        show_book.value = settings.show_book;
    }

    execute();

    async function getCurrentBroadcast() {
        if (client.value != null) {
            return (await get(client.value as DynamoDBClient, church_id.value)).Item as unknown as ChurchData;
        }
        return null;
    }

    return { is_authorized, church_id, client, is_ready, show_clock, show_book, getCurrentBroadcast };
}
