"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.applyBootstrapHookOverrides = applyBootstrapHookOverrides;
const internal_hooks_js_1 = require("../hooks/internal-hooks.js");
const session_key_js_1 = require("../routing/session-key.js");
async function applyBootstrapHookOverrides(params) {
    const sessionKey = params.sessionKey ?? params.sessionId ?? "unknown";
    const agentId = params.agentId ??
        (params.sessionKey ? (0, session_key_js_1.resolveAgentIdFromSessionKey)(params.sessionKey) : undefined);
    const context = {
        workspaceDir: params.workspaceDir,
        bootstrapFiles: params.files,
        cfg: params.config,
        sessionKey: params.sessionKey,
        sessionId: params.sessionId,
        agentId,
    };
    const event = (0, internal_hooks_js_1.createInternalHookEvent)("agent", "bootstrap", sessionKey, context);
    await (0, internal_hooks_js_1.triggerInternalHook)(event);
    const updated = event.context.bootstrapFiles;
    return Array.isArray(updated) ? updated : params.files;
}
