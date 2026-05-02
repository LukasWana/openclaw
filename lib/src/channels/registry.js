"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizeChatChannelId = exports.listChatChannelAliases = exports.CHAT_CHANNEL_ALIASES = exports.CHAT_CHANNEL_ORDER = exports.CHANNEL_IDS = exports.listChatChannels = exports.getChatChannelMeta = void 0;
exports.normalizeChannelId = normalizeChannelId;
exports.normalizeAnyChannelId = normalizeAnyChannelId;
exports.listRegisteredChannelPluginIds = listRegisteredChannelPluginIds;
exports.listRegisteredChannelPluginAliases = listRegisteredChannelPluginAliases;
exports.getRegisteredChannelPluginMeta = getRegisteredChannelPluginMeta;
exports.formatChannelPrimerLine = formatChannelPrimerLine;
exports.formatChannelSelectionLine = formatChannelSelectionLine;
const runtime_channel_state_js_1 = require("../plugins/runtime-channel-state.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const ids_js_1 = require("./ids.js");
Object.defineProperty(exports, "CHAT_CHANNEL_ALIASES", { enumerable: true, get: function () { return ids_js_1.CHAT_CHANNEL_ALIASES; } });
Object.defineProperty(exports, "listChatChannelAliases", { enumerable: true, get: function () { return ids_js_1.listChatChannelAliases; } });
Object.defineProperty(exports, "normalizeChatChannelId", { enumerable: true, get: function () { return ids_js_1.normalizeChatChannelId; } });
var chat_meta_js_1 = require("./chat-meta.js");
Object.defineProperty(exports, "getChatChannelMeta", { enumerable: true, get: function () { return chat_meta_js_1.getChatChannelMeta; } });
Object.defineProperty(exports, "listChatChannels", { enumerable: true, get: function () { return chat_meta_js_1.listChatChannels; } });
var ids_js_2 = require("./ids.js");
Object.defineProperty(exports, "CHANNEL_IDS", { enumerable: true, get: function () { return ids_js_2.CHANNEL_IDS; } });
Object.defineProperty(exports, "CHAT_CHANNEL_ORDER", { enumerable: true, get: function () { return ids_js_2.CHAT_CHANNEL_ORDER; } });
function listRegisteredChannelPluginEntries() {
    const channelRegistry = (0, runtime_channel_state_js_1.getActivePluginChannelRegistryFromState)();
    if (channelRegistry && channelRegistry.channels && channelRegistry.channels.length > 0) {
        return channelRegistry.channels;
    }
    return [];
}
function findRegisteredChannelPluginEntry(normalizedKey) {
    return listRegisteredChannelPluginEntries().find((entry) => {
        const id = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(entry.plugin.id ?? "") ?? "";
        if (id && id === normalizedKey) {
            return true;
        }
        return (entry.plugin.meta?.aliases ?? []).some((alias) => (0, string_coerce_js_1.normalizeOptionalLowercaseString)(alias) === normalizedKey);
    });
}
function findRegisteredChannelPluginEntryById(id) {
    const normalizedId = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(id);
    if (!normalizedId) {
        return undefined;
    }
    return listRegisteredChannelPluginEntries().find((entry) => (0, string_coerce_js_1.normalizeOptionalLowercaseString)(entry.plugin.id) === normalizedId);
}
// Channel docking: prefer this helper in shared code. Importing from
// `src/channels/plugins/*` can eagerly load channel implementations.
function normalizeChannelId(raw) {
    return (0, ids_js_1.normalizeChatChannelId)(raw);
}
// Normalizes registered channel plugins (bundled or external).
//
// Keep this light: we do not import channel plugins here (those are "heavy" and can pull in
// monitors, web login, etc). The plugin registry must be initialized first.
function normalizeAnyChannelId(raw) {
    const key = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(raw);
    if (!key) {
        return null;
    }
    return findRegisteredChannelPluginEntry(key)?.plugin.id ?? null;
}
function listRegisteredChannelPluginIds() {
    return listRegisteredChannelPluginEntries().flatMap((entry) => {
        const id = (0, string_coerce_js_1.normalizeOptionalString)(entry.plugin.id);
        return id ? [id] : [];
    });
}
function listRegisteredChannelPluginAliases() {
    return listRegisteredChannelPluginEntries().flatMap((entry) => entry.plugin.meta?.aliases ?? []);
}
function getRegisteredChannelPluginMeta(id) {
    return findRegisteredChannelPluginEntryById(id)?.plugin.meta ?? null;
}
function formatChannelPrimerLine(meta) {
    return `${meta.label}: ${meta.blurb}`;
}
function formatChannelSelectionLine(meta, docsLink) {
    const docsPrefix = meta.selectionDocsPrefix ?? "Docs:";
    const docsLabel = meta.docsLabel ?? meta.id;
    const docs = meta.selectionDocsOmitLabel
        ? docsLink(meta.docsPath)
        : docsLink(meta.docsPath, docsLabel);
    const extras = (meta.selectionExtras ?? []).filter(Boolean).join(" ");
    return `${meta.label} — ${meta.blurb} ${docsPrefix ? `${docsPrefix} ` : ""}${docs}${extras ? ` ${extras}` : ""}`;
}
