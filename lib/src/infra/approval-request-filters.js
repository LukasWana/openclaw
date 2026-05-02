"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.matchesApprovalRequestSessionFilter = matchesApprovalRequestSessionFilter;
exports.matchesApprovalRequestFilters = matchesApprovalRequestFilters;
const session_key_js_1 = require("../routing/session-key.js");
const safe_regex_js_1 = require("../security/safe-regex.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
function matchesApprovalRequestSessionFilter(sessionKey, patterns) {
    return patterns.some((pattern) => {
        if (sessionKey.includes(pattern)) {
            return true;
        }
        const regex = (0, safe_regex_js_1.compileSafeRegex)(pattern);
        return regex ? (0, safe_regex_js_1.testRegexWithBoundedInput)(regex, sessionKey) : false;
    });
}
function matchesApprovalRequestFilters(params) {
    if (params.agentFilter?.length) {
        const explicitAgentId = (0, string_coerce_js_1.normalizeOptionalString)(params.request.agentId);
        const sessionAgentId = params.fallbackAgentIdFromSessionKey
            ? ((0, session_key_js_1.parseAgentSessionKey)(params.request.sessionKey)?.agentId ?? undefined)
            : undefined;
        const agentId = explicitAgentId ?? sessionAgentId;
        if (!agentId || !params.agentFilter.includes(agentId)) {
            return false;
        }
    }
    if (params.sessionFilter?.length) {
        const sessionKey = (0, string_coerce_js_1.normalizeOptionalString)(params.request.sessionKey);
        if (!sessionKey || !matchesApprovalRequestSessionFilter(sessionKey, params.sessionFilter)) {
            return false;
        }
    }
    return true;
}
