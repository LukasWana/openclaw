"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.extractLastJsonObject = extractLastJsonObject;
exports.extractGeminiResponse = extractGeminiResponse;
function extractLastJsonObject(raw) {
    const trimmed = raw.trim();
    const start = trimmed.lastIndexOf("{");
    if (start === -1) {
        return null;
    }
    const slice = trimmed.slice(start);
    try {
        return JSON.parse(slice);
    }
    catch {
        return null;
    }
}
function extractGeminiResponse(raw) {
    const payload = extractLastJsonObject(raw);
    if (!payload || typeof payload !== "object") {
        return null;
    }
    const response = payload.response;
    if (typeof response !== "string") {
        return null;
    }
    const trimmed = response.trim();
    return trimmed || null;
}
