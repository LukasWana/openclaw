"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.migrateLegacyCronPayload = migrateLegacyCronPayload;
const string_coerce_js_1 = require("../shared/string-coerce.js");
function normalizeChannel(value) {
    return (0, string_coerce_js_1.normalizeOptionalLowercaseString)(value) ?? "";
}
function migrateLegacyCronPayload(payload) {
    let mutated = false;
    const channelValue = (0, string_coerce_js_1.readStringValue)(payload.channel);
    const providerValue = (0, string_coerce_js_1.readStringValue)(payload.provider);
    const nextChannel = typeof channelValue === "string" && channelValue.trim().length > 0
        ? normalizeChannel(channelValue)
        : typeof providerValue === "string" && providerValue.trim().length > 0
            ? normalizeChannel(providerValue)
            : "";
    if (nextChannel) {
        if (channelValue !== nextChannel) {
            payload.channel = nextChannel;
            mutated = true;
        }
    }
    if ("provider" in payload) {
        delete payload.provider;
        mutated = true;
    }
    return mutated;
}
