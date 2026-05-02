"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.shouldInjectHeartbeatPromptForTrigger = shouldInjectHeartbeatPromptForTrigger;
const DEFAULT_EMBEDDED_RUN_TRIGGER_POLICY = {
    injectHeartbeatPrompt: true,
};
const EMBEDDED_RUN_TRIGGER_POLICY = {
    cron: {
        injectHeartbeatPrompt: false,
    },
};
function shouldInjectHeartbeatPromptForTrigger(trigger) {
    return ((trigger ? EMBEDDED_RUN_TRIGGER_POLICY[trigger] : undefined)?.injectHeartbeatPrompt ??
        DEFAULT_EMBEDDED_RUN_TRIGGER_POLICY.injectHeartbeatPrompt);
}
