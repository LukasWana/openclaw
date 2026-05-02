"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CHAT_CHANNEL_ALIASES = exports.CHANNEL_IDS = exports.CHAT_CHANNEL_ORDER = void 0;
exports.listChatChannelAliases = listChatChannelAliases;
exports.normalizeChatChannelId = normalizeChatChannelId;
const string_coerce_js_1 = require("../shared/string-coerce.js");
const bundled_channel_catalog_read_js_1 = require("./bundled-channel-catalog-read.js");
function listBundledChatChannelEntries() {
    return (0, bundled_channel_catalog_read_js_1.listBundledChannelCatalogEntries)()
        .map((entry) => ({
        id: (0, string_coerce_js_1.normalizeOptionalLowercaseString)(entry.id) ?? entry.id,
        aliases: entry.aliases,
        order: entry.order,
    }))
        .toSorted((left, right) => left.order - right.order || left.id.localeCompare(right.id, "en", { sensitivity: "base" }));
}
const BUNDLED_CHAT_CHANNEL_ENTRIES = Object.freeze(listBundledChatChannelEntries());
const CHAT_CHANNEL_ID_SET = new Set(BUNDLED_CHAT_CHANNEL_ENTRIES.map((entry) => entry.id));
exports.CHAT_CHANNEL_ORDER = Object.freeze(BUNDLED_CHAT_CHANNEL_ENTRIES.map((entry) => entry.id));
exports.CHANNEL_IDS = exports.CHAT_CHANNEL_ORDER;
exports.CHAT_CHANNEL_ALIASES = Object.freeze(Object.fromEntries(BUNDLED_CHAT_CHANNEL_ENTRIES.flatMap((entry) => entry.aliases.map((alias) => [alias, entry.id]))));
function listChatChannelAliases() {
    return Object.keys(exports.CHAT_CHANNEL_ALIASES);
}
function normalizeChatChannelId(raw) {
    const normalized = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(raw);
    if (!normalized) {
        return null;
    }
    const resolved = exports.CHAT_CHANNEL_ALIASES[normalized] ?? normalized;
    return CHAT_CHANNEL_ID_SET.has(resolved) ? resolved : null;
}
