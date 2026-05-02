"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.decodeDataUrl = decodeDataUrl;
exports.coerceImageAssistantText = coerceImageAssistantText;
exports.coerceImageModelConfig = coerceImageModelConfig;
exports.resolveProviderVisionModelFromConfig = resolveProviderVisionModelFromConfig;
const base64_js_1 = require("../../media/base64.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const model_selection_js_1 = require("../model-selection.js");
const pi_embedded_utils_js_1 = require("../pi-embedded-utils.js");
const model_config_helpers_js_1 = require("./model-config.helpers.js");
function decodeDataUrl(dataUrl, opts) {
    const trimmed = dataUrl.trim();
    const match = /^data:([^;,]+);base64,([a-z0-9+/=\r\n]+)$/i.exec(trimmed);
    if (!match) {
        throw new Error("Invalid data URL (expected base64 data: URL).");
    }
    const mimeType = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(match[1]);
    if (!mimeType.startsWith("image/")) {
        throw new Error(`Unsupported data URL type: ${mimeType || "unknown"}`);
    }
    const b64 = (match[2] ?? "").trim();
    if (typeof opts?.maxBytes === "number" && (0, base64_js_1.estimateBase64DecodedBytes)(b64) > opts.maxBytes) {
        throw new Error("Invalid data URL: payload exceeds size limit.");
    }
    const buffer = Buffer.from(b64, "base64");
    if (buffer.length === 0) {
        throw new Error("Invalid data URL: empty payload.");
    }
    return { buffer, mimeType, kind: "image" };
}
function coerceImageAssistantText(params) {
    const stop = params.message.stopReason;
    const errorMessage = params.message.errorMessage?.trim();
    if (stop === "error" || stop === "aborted") {
        throw new Error(errorMessage
            ? `Image model failed (${params.provider}/${params.model}): ${errorMessage}`
            : `Image model failed (${params.provider}/${params.model})`);
    }
    if (errorMessage) {
        throw new Error(`Image model failed (${params.provider}/${params.model}): ${errorMessage}`);
    }
    const text = (0, pi_embedded_utils_js_1.extractAssistantText)(params.message);
    if (text.trim()) {
        return text.trim();
    }
    throw new Error(`Image model returned no text (${params.provider}/${params.model}).`);
}
function coerceImageModelConfig(cfg) {
    return (0, model_config_helpers_js_1.coerceToolModelConfig)(cfg?.agents?.defaults?.imageModel);
}
function resolveProviderVisionModelFromConfig(params) {
    const providerCfg = (0, model_selection_js_1.findNormalizedProviderValue)(params.cfg?.models?.providers, params.provider);
    const models = providerCfg?.models ?? [];
    const picked = models.find((m) => Boolean((m?.id ?? "").trim()) && m.input?.includes("image"));
    const id = (picked?.id ?? "").trim();
    return id ? `${params.provider}/${id}` : null;
}
