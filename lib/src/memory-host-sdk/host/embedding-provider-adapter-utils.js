"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.isMissingEmbeddingApiKeyError = isMissingEmbeddingApiKeyError;
exports.sanitizeEmbeddingCacheHeaders = sanitizeEmbeddingCacheHeaders;
exports.mapBatchEmbeddingsByIndex = mapBatchEmbeddingsByIndex;
const string_coerce_js_1 = require("../../shared/string-coerce.js");
function isMissingEmbeddingApiKeyError(err) {
    return err instanceof Error && err.message.includes("No API key found for provider");
}
function sanitizeEmbeddingCacheHeaders(headers, excludedHeaderNames) {
    const excluded = new Set(excludedHeaderNames.map((name) => (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(name)));
    return Object.entries(headers)
        .filter(([key]) => !excluded.has((0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(key)))
        .toSorted(([a], [b]) => a.localeCompare(b))
        .map(([key, value]) => [key, value]);
}
function mapBatchEmbeddingsByIndex(byCustomId, count) {
    const embeddings = [];
    for (let index = 0; index < count; index += 1) {
        embeddings.push(byCustomId.get(String(index)) ?? []);
    }
    return embeddings;
}
