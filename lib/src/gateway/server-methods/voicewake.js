"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.voicewakeHandlers = void 0;
const voicewake_js_1 = require("../../infra/voicewake.js");
const index_js_1 = require("../protocol/index.js");
const server_utils_js_1 = require("../server-utils.js");
const ws_log_js_1 = require("../ws-log.js");
exports.voicewakeHandlers = {
    "voicewake.get": async ({ respond }) => {
        try {
            const cfg = await (0, voicewake_js_1.loadVoiceWakeConfig)();
            respond(true, { triggers: cfg.triggers });
        }
        catch (err) {
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.UNAVAILABLE, (0, ws_log_js_1.formatForLog)(err)));
        }
    },
    "voicewake.set": async ({ params, respond, context }) => {
        if (!Array.isArray(params.triggers)) {
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, "voicewake.set requires triggers: string[]"));
            return;
        }
        try {
            const triggers = (0, server_utils_js_1.normalizeVoiceWakeTriggers)(params.triggers);
            const cfg = await (0, voicewake_js_1.setVoiceWakeTriggers)(triggers);
            context.broadcastVoiceWakeChanged(cfg.triggers);
            respond(true, { triggers: cfg.triggers });
        }
        catch (err) {
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.UNAVAILABLE, (0, ws_log_js_1.formatForLog)(err)));
        }
    },
};
