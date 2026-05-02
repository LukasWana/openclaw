"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveConversationIdFromTargets = resolveConversationIdFromTargets;
const string_coerce_js_1 = require("../../shared/string-coerce.js");
function resolveExplicitConversationTargetId(target) {
    for (const prefix of ["channel:", "conversation:", "group:", "room:", "dm:"]) {
        if ((0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(target).startsWith(prefix)) {
            return (0, string_coerce_js_1.normalizeOptionalString)(target.slice(prefix.length));
        }
    }
    return undefined;
}
function resolveConversationIdFromTargets(params) {
    const threadId = params.threadId != null ? (0, string_coerce_js_1.normalizeOptionalString)(String(params.threadId)) : undefined;
    if (threadId) {
        return threadId;
    }
    for (const rawTarget of params.targets) {
        const target = (0, string_coerce_js_1.normalizeOptionalString)(rawTarget);
        if (!target) {
            continue;
        }
        const explicitConversationId = resolveExplicitConversationTargetId(target);
        if (explicitConversationId) {
            return explicitConversationId;
        }
        if (target.includes(":") && explicitConversationId === undefined) {
            continue;
        }
        const mentionMatch = target.match(/^<#(\d+)>$/);
        if (mentionMatch?.[1]) {
            return mentionMatch[1];
        }
        if (/^\d{6,}$/.test(target)) {
            return target;
        }
    }
    return undefined;
}
