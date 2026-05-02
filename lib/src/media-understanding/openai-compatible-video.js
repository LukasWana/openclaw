"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveMediaUnderstandingString = resolveMediaUnderstandingString;
exports.coerceOpenAiCompatibleVideoText = coerceOpenAiCompatibleVideoText;
exports.buildOpenAiCompatibleVideoRequestBody = buildOpenAiCompatibleVideoRequestBody;
const string_coerce_js_1 = require("../shared/string-coerce.js");
function resolveMediaUnderstandingString(value, fallback) {
    const trimmed = (0, string_coerce_js_1.normalizeOptionalString)(value);
    return trimmed || fallback;
}
function coerceOpenAiCompatibleVideoText(payload) {
    const message = payload.choices?.[0]?.message;
    if (!message) {
        return null;
    }
    if (typeof message.content === "string" && message.content.trim()) {
        return message.content.trim();
    }
    if (Array.isArray(message.content)) {
        const text = message.content
            .map((part) => (typeof part.text === "string" ? part.text.trim() : ""))
            .filter(Boolean)
            .join("\n")
            .trim();
        if (text) {
            return text;
        }
    }
    if (typeof message.reasoning_content === "string" && message.reasoning_content.trim()) {
        return message.reasoning_content.trim();
    }
    return null;
}
function buildOpenAiCompatibleVideoRequestBody(params) {
    return {
        model: params.model,
        messages: [
            {
                role: "user",
                content: [
                    { type: "text", text: params.prompt },
                    {
                        type: "video_url",
                        video_url: {
                            url: `data:${params.mime};base64,${params.buffer.toString("base64")}`,
                        },
                    },
                ],
            },
        ],
    };
}
