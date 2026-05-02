"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizeMediaUnderstandingChatType = normalizeMediaUnderstandingChatType;
exports.resolveMediaUnderstandingScope = resolveMediaUnderstandingScope;
const chat_type_js_1 = require("../channels/chat-type.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
function normalizeDecision(value) {
    const normalized = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(value);
    if (normalized === "allow") {
        return "allow";
    }
    if (normalized === "deny") {
        return "deny";
    }
    return undefined;
}
function normalizeMediaUnderstandingChatType(raw) {
    return (0, chat_type_js_1.normalizeChatType)(raw ?? undefined);
}
function resolveMediaUnderstandingScope(params) {
    const scope = params.scope;
    if (!scope) {
        return "allow";
    }
    const channel = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(params.channel);
    const chatType = normalizeMediaUnderstandingChatType(params.chatType);
    const sessionKey = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(params.sessionKey) ?? "";
    for (const rule of scope.rules ?? []) {
        if (!rule) {
            continue;
        }
        const action = normalizeDecision(rule.action) ?? "allow";
        const match = rule.match ?? {};
        const matchChannel = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(match.channel);
        const matchChatType = normalizeMediaUnderstandingChatType(match.chatType);
        const matchPrefix = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(match.keyPrefix);
        if (matchChannel && matchChannel !== channel) {
            continue;
        }
        if (matchChatType && matchChatType !== chatType) {
            continue;
        }
        if (matchPrefix && !sessionKey.startsWith(matchPrefix)) {
            continue;
        }
        return action;
    }
    return normalizeDecision(scope.default) ?? "allow";
}
