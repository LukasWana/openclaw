"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.emitPreAgentMessageHooks = emitPreAgentMessageHooks;
const fire_and_forget_js_1 = require("../../hooks/fire-and-forget.js");
const internal_hooks_js_1 = require("../../hooks/internal-hooks.js");
const message_hook_mappers_js_1 = require("../../hooks/message-hook-mappers.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
function emitPreAgentMessageHooks(params) {
    if (params.isFastTestEnv) {
        return;
    }
    const sessionKey = (0, string_coerce_js_1.normalizeOptionalString)(params.ctx.SessionKey);
    if (!sessionKey) {
        return;
    }
    const canonical = (0, message_hook_mappers_js_1.deriveInboundMessageHookContext)(params.ctx);
    if (canonical.transcript) {
        (0, fire_and_forget_js_1.fireAndForgetHook)((0, internal_hooks_js_1.triggerInternalHook)((0, internal_hooks_js_1.createInternalHookEvent)("message", "transcribed", sessionKey, (0, message_hook_mappers_js_1.toInternalMessageTranscribedContext)(canonical, params.cfg))), "get-reply: message:transcribed internal hook failed");
    }
    (0, fire_and_forget_js_1.fireAndForgetHook)((0, internal_hooks_js_1.triggerInternalHook)((0, internal_hooks_js_1.createInternalHookEvent)("message", "preprocessed", sessionKey, (0, message_hook_mappers_js_1.toInternalMessagePreprocessedContext)(canonical, params.cfg))), "get-reply: message:preprocessed internal hook failed");
}
