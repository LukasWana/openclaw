"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildOutboundSessionContext = buildOutboundSessionContext;
const agent_scope_js_1 = require("../../agents/agent-scope.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
function buildOutboundSessionContext(params) {
    const key = (0, string_coerce_js_1.normalizeOptionalString)(params.sessionKey);
    const explicitAgentId = (0, string_coerce_js_1.normalizeOptionalString)(params.agentId);
    const requesterAccountId = (0, string_coerce_js_1.normalizeOptionalString)(params.requesterAccountId);
    const requesterSenderId = (0, string_coerce_js_1.normalizeOptionalString)(params.requesterSenderId);
    const requesterSenderName = (0, string_coerce_js_1.normalizeOptionalString)(params.requesterSenderName);
    const requesterSenderUsername = (0, string_coerce_js_1.normalizeOptionalString)(params.requesterSenderUsername);
    const requesterSenderE164 = (0, string_coerce_js_1.normalizeOptionalString)(params.requesterSenderE164);
    const derivedAgentId = key
        ? (0, agent_scope_js_1.resolveSessionAgentId)({ sessionKey: key, config: params.cfg })
        : undefined;
    const agentId = explicitAgentId ?? derivedAgentId;
    if (!key &&
        !agentId &&
        !requesterAccountId &&
        !requesterSenderId &&
        !requesterSenderName &&
        !requesterSenderUsername &&
        !requesterSenderE164) {
        return undefined;
    }
    return {
        ...(key ? { key } : {}),
        ...(agentId ? { agentId } : {}),
        ...(requesterAccountId ? { requesterAccountId } : {}),
        ...(requesterSenderId ? { requesterSenderId } : {}),
        ...(requesterSenderName ? { requesterSenderName } : {}),
        ...(requesterSenderUsername ? { requesterSenderUsername } : {}),
        ...(requesterSenderE164 ? { requesterSenderE164 } : {}),
    };
}
