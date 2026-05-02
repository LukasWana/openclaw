"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.isAnthropicBedrockModel = void 0;
exports.createBedrockNoCacheWrapper = createBedrockNoCacheWrapper;
const pi_ai_1 = require("@mariozechner/pi-ai");
const anthropic_family_cache_semantics_js_1 = require("./anthropic-family-cache-semantics.js");
Object.defineProperty(exports, "isAnthropicBedrockModel", { enumerable: true, get: function () { return anthropic_family_cache_semantics_js_1.isAnthropicBedrockModel; } });
function createBedrockNoCacheWrapper(baseStreamFn) {
    const underlying = baseStreamFn ?? pi_ai_1.streamSimple;
    return (model, context, options) => underlying(model, context, {
        ...options,
        cacheRetention: "none",
    });
}
