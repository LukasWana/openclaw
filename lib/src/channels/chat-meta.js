"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.listChatChannels = listChatChannels;
exports.getChatChannelMeta = getChatChannelMeta;
const chat_meta_shared_js_1 = require("./chat-meta-shared.js");
const ids_js_1 = require("./ids.js");
const CHAT_CHANNEL_META = (0, chat_meta_shared_js_1.buildChatChannelMetaById)();
function listChatChannels() {
    return ids_js_1.CHAT_CHANNEL_ORDER.map((id) => CHAT_CHANNEL_META[id]);
}
function getChatChannelMeta(id) {
    return CHAT_CHANNEL_META[id];
}
