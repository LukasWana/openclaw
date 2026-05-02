"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveAcpSessionInteractionMode = resolveAcpSessionInteractionMode;
exports.isParentOwnedBackgroundAcpSession = isParentOwnedBackgroundAcpSession;
const string_coerce_js_1 = require("../shared/string-coerce.js");
function resolveAcpSessionInteractionMode(entry) {
    // Parent-owned oneshot ACP sessions are background work delegated from another session.
    // They should report back through the parent task notifier instead of speaking directly
    // on the user-facing channel themselves.
    if (entry?.acp?.mode !== "oneshot") {
        return "interactive";
    }
    if ((0, string_coerce_js_1.normalizeOptionalString)(entry.spawnedBy) || (0, string_coerce_js_1.normalizeOptionalString)(entry.parentSessionKey)) {
        return "parent-owned-background";
    }
    return "interactive";
}
function isParentOwnedBackgroundAcpSession(entry) {
    return resolveAcpSessionInteractionMode(entry) === "parent-owned-background";
}
