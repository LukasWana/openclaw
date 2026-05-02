"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.MODEL_CONTEXT_TOKEN_CACHE = void 0;
exports.lookupCachedContextTokens = lookupCachedContextTokens;
exports.MODEL_CONTEXT_TOKEN_CACHE = new Map();
function lookupCachedContextTokens(modelId) {
    if (!modelId) {
        return undefined;
    }
    return exports.MODEL_CONTEXT_TOKEN_CACHE.get(modelId);
}
