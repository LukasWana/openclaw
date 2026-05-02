"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildTextEmbeddingInput = buildTextEmbeddingInput;
exports.isInlineDataEmbeddingInputPart = isInlineDataEmbeddingInputPart;
exports.hasNonTextEmbeddingParts = hasNonTextEmbeddingParts;
function buildTextEmbeddingInput(text) {
    return { text };
}
function isInlineDataEmbeddingInputPart(part) {
    return part.type === "inline-data";
}
function hasNonTextEmbeddingParts(input) {
    if (!input?.parts?.length) {
        return false;
    }
    return input.parts.some((part) => isInlineDataEmbeddingInputPart(part));
}
