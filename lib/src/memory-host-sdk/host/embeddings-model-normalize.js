"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizeEmbeddingModelWithPrefixes = normalizeEmbeddingModelWithPrefixes;
function normalizeEmbeddingModelWithPrefixes(params) {
    const trimmed = params.model.trim();
    if (!trimmed) {
        return params.defaultModel;
    }
    for (const prefix of params.prefixes) {
        if (trimmed.startsWith(prefix)) {
            return trimmed.slice(prefix.length);
        }
    }
    return trimmed;
}
