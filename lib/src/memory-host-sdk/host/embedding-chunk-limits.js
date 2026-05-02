"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.enforceEmbeddingMaxInputTokens = enforceEmbeddingMaxInputTokens;
const embedding_input_limits_js_1 = require("./embedding-input-limits.js");
const embedding_inputs_js_1 = require("./embedding-inputs.js");
const embedding_model_limits_js_1 = require("./embedding-model-limits.js");
const internal_js_1 = require("./internal.js");
function enforceEmbeddingMaxInputTokens(provider, chunks, hardMaxInputTokens) {
    const providerMaxInputTokens = (0, embedding_model_limits_js_1.resolveEmbeddingMaxInputTokens)(provider);
    const maxInputTokens = typeof hardMaxInputTokens === "number" && hardMaxInputTokens > 0
        ? Math.min(providerMaxInputTokens, hardMaxInputTokens)
        : providerMaxInputTokens;
    const out = [];
    for (const chunk of chunks) {
        if ((0, embedding_inputs_js_1.hasNonTextEmbeddingParts)(chunk.embeddingInput)) {
            out.push(chunk);
            continue;
        }
        if ((0, embedding_input_limits_js_1.estimateUtf8Bytes)(chunk.text) <= maxInputTokens) {
            out.push(chunk);
            continue;
        }
        for (const text of (0, embedding_input_limits_js_1.splitTextToUtf8ByteLimit)(chunk.text, maxInputTokens)) {
            out.push({
                startLine: chunk.startLine,
                endLine: chunk.endLine,
                text,
                hash: (0, internal_js_1.hashText)(text),
                embeddingInput: { text },
            });
        }
    }
    return out;
}
