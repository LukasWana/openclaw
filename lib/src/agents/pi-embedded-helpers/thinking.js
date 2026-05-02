"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.pickFallbackThinkingLevel = pickFallbackThinkingLevel;
const thinking_js_1 = require("../../auto-reply/thinking.js");
const errors_js_1 = require("./errors.js");
function extractSupportedValues(raw) {
    const match = raw.match(/supported values are:\s*([^\n.]+)/i) ?? raw.match(/supported values:\s*([^\n.]+)/i);
    if (!match?.[1]) {
        return [];
    }
    const fragment = match[1];
    const quoted = Array.from(fragment.matchAll(/['"]([^'"]+)['"]/g)).map((entry) => entry[1]?.trim());
    if (quoted.length > 0) {
        return quoted.filter((entry) => Boolean(entry));
    }
    return fragment
        .split(/,|\band\b/gi)
        .map((entry) => entry.replace(/^[^a-zA-Z]+|[^a-zA-Z]+$/g, "").trim())
        .filter(Boolean);
}
function pickFallbackThinkingLevel(params) {
    const raw = params.message?.trim();
    if (!raw) {
        return undefined;
    }
    // Some OpenRouter/MiniMax endpoints reject `off` entirely and require a
    // non-zero reasoning level, so our first safe retry is `minimal`.
    if ((0, errors_js_1.isReasoningConstraintErrorMessage)(raw) && !params.attempted.has("minimal")) {
        return "minimal";
    }
    const supported = extractSupportedValues(raw);
    if (supported.length === 0) {
        // When the error clearly indicates the thinking level is unsupported but doesn't
        // list supported values (e.g. OpenAI's "think value \"low\" is not supported for
        // this model"), fall back to "off" to allow the request to succeed.
        // This commonly happens during model fallback when switching from Anthropic
        // (which supports thinking levels) to providers that don't.
        if (/not supported/i.test(raw) && !params.attempted.has("off")) {
            return "off";
        }
        return undefined;
    }
    for (const entry of supported) {
        const normalized = (0, thinking_js_1.normalizeThinkLevel)(entry);
        if (!normalized) {
            continue;
        }
        if (params.attempted.has(normalized)) {
            continue;
        }
        return normalized;
    }
    return undefined;
}
