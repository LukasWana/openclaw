"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizeHttpWebhookUrl = normalizeHttpWebhookUrl;
function isAllowedWebhookProtocol(protocol) {
    return protocol === "http:" || protocol === "https:";
}
function normalizeHttpWebhookUrl(value) {
    if (typeof value !== "string") {
        return null;
    }
    const trimmed = value.trim();
    if (!trimmed) {
        return null;
    }
    try {
        const parsed = new URL(trimmed);
        if (!isAllowedWebhookProtocol(parsed.protocol)) {
            return null;
        }
        return trimmed;
    }
    catch {
        return null;
    }
}
