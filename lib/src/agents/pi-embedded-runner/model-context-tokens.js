"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.readPiModelContextTokens = readPiModelContextTokens;
function readPiModelContextTokens(model) {
    const value = model?.contextTokens;
    return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}
