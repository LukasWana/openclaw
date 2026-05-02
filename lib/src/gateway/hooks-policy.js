"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveAllowedAgentIds = resolveAllowedAgentIds;
const session_key_js_1 = require("../routing/session-key.js");
function resolveAllowedAgentIds(raw) {
    if (!Array.isArray(raw)) {
        return undefined;
    }
    const allowed = new Set();
    let hasWildcard = false;
    for (const entry of raw) {
        const trimmed = entry.trim();
        if (!trimmed) {
            continue;
        }
        if (trimmed === "*") {
            hasWildcard = true;
            break;
        }
        allowed.add((0, session_key_js_1.normalizeAgentId)(trimmed));
    }
    if (hasWildcard) {
        return undefined;
    }
    return allowed;
}
