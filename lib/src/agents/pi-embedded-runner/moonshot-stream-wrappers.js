"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveMoonshotThinkingType = exports.createMoonshotThinkingWrapper = void 0;
exports.shouldApplySiliconFlowThinkingOffCompat = shouldApplySiliconFlowThinkingOffCompat;
exports.shouldApplyMoonshotPayloadCompat = shouldApplyMoonshotPayloadCompat;
exports.createSiliconFlowThinkingWrapper = createSiliconFlowThinkingWrapper;
const pi_ai_1 = require("@mariozechner/pi-ai");
const provider_attribution_js_1 = require("../provider-attribution.js");
const provider_id_js_1 = require("../provider-id.js");
const stream_payload_utils_js_1 = require("./stream-payload-utils.js");
var moonshot_thinking_stream_wrappers_js_1 = require("./moonshot-thinking-stream-wrappers.js");
Object.defineProperty(exports, "createMoonshotThinkingWrapper", { enumerable: true, get: function () { return moonshot_thinking_stream_wrappers_js_1.createMoonshotThinkingWrapper; } });
Object.defineProperty(exports, "resolveMoonshotThinkingType", { enumerable: true, get: function () { return moonshot_thinking_stream_wrappers_js_1.resolveMoonshotThinkingType; } });
function shouldApplySiliconFlowThinkingOffCompat(params) {
    return (params.provider === "siliconflow" &&
        params.thinkingLevel === "off" &&
        params.modelId.startsWith("Pro/"));
}
function shouldApplyMoonshotPayloadCompat(params) {
    const normalizedProvider = (0, provider_id_js_1.normalizeProviderId)(params.provider);
    return ((0, provider_attribution_js_1.resolveProviderRequestCapabilities)({
        provider: normalizedProvider,
        modelId: params.modelId,
        capability: "llm",
        transport: "stream",
    }).compatibilityFamily === "moonshot");
}
function createSiliconFlowThinkingWrapper(baseStreamFn) {
    const underlying = baseStreamFn ?? pi_ai_1.streamSimple;
    return (model, context, options) => (0, stream_payload_utils_js_1.streamWithPayloadPatch)(underlying, model, context, options, (payloadObj) => {
        if (payloadObj.thinking === "off") {
            payloadObj.thinking = null;
        }
    });
}
