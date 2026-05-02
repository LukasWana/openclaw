"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.sanitizeGoogleThinkingPayload = sanitizeGoogleThinkingPayload;
exports.createGoogleThinkingPayloadWrapper = createGoogleThinkingPayloadWrapper;
const pi_ai_1 = require("@mariozechner/pi-ai");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const stream_payload_utils_js_1 = require("./stream-payload-utils.js");
function isGemini31Model(modelId) {
    const normalized = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(modelId);
    return normalized.includes("gemini-3.1-pro") || normalized.includes("gemini-3.1-flash");
}
function isGemma4Model(modelId) {
    return (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(modelId).startsWith("gemma-4");
}
function mapThinkLevelToGoogleThinkingLevel(thinkingLevel) {
    switch (thinkingLevel) {
        case "minimal":
            return "MINIMAL";
        case "low":
            return "LOW";
        case "medium":
        case "adaptive":
            return "MEDIUM";
        case "high":
        case "xhigh":
            return "HIGH";
        default:
            return undefined;
    }
}
function mapThinkLevelToGemma4ThinkingLevel(thinkingLevel) {
    switch (thinkingLevel) {
        case "off":
            return undefined;
        case "minimal":
        case "low":
            return "MINIMAL";
        case "medium":
        case "adaptive":
        case "high":
        case "xhigh":
            return "HIGH";
        default:
            return undefined;
    }
}
function normalizeGemma4ThinkingLevel(value) {
    if (typeof value !== "string") {
        return undefined;
    }
    switch (value.trim().toUpperCase()) {
        case "MINIMAL":
        case "LOW":
            return "MINIMAL";
        case "MEDIUM":
        case "HIGH":
            return "HIGH";
        default:
            return undefined;
    }
}
function sanitizeGoogleThinkingPayload(params) {
    if (!params.payload || typeof params.payload !== "object") {
        return;
    }
    const payloadObj = params.payload;
    const config = payloadObj.config;
    if (!config || typeof config !== "object") {
        return;
    }
    const configObj = config;
    const thinkingConfig = configObj.thinkingConfig;
    if (!thinkingConfig || typeof thinkingConfig !== "object") {
        return;
    }
    const thinkingConfigObj = thinkingConfig;
    if (typeof params.modelId === "string" && isGemma4Model(params.modelId)) {
        const normalizedThinkingLevel = normalizeGemma4ThinkingLevel(thinkingConfigObj.thinkingLevel);
        const explicitMappedLevel = mapThinkLevelToGemma4ThinkingLevel(params.thinkingLevel);
        const disabledViaBudget = typeof thinkingConfigObj.thinkingBudget === "number" && thinkingConfigObj.thinkingBudget <= 0;
        const hadThinkingBudget = thinkingConfigObj.thinkingBudget !== undefined;
        delete thinkingConfigObj.thinkingBudget;
        if (params.thinkingLevel === "off" ||
            (disabledViaBudget && explicitMappedLevel === undefined && !normalizedThinkingLevel)) {
            delete thinkingConfigObj.thinkingLevel;
            if (Object.keys(thinkingConfigObj).length === 0) {
                delete configObj.thinkingConfig;
            }
            return;
        }
        const mappedLevel = explicitMappedLevel ?? normalizedThinkingLevel ?? (hadThinkingBudget ? "MINIMAL" : undefined);
        if (mappedLevel) {
            thinkingConfigObj.thinkingLevel = mappedLevel;
        }
        return;
    }
    const thinkingBudget = thinkingConfigObj.thinkingBudget;
    if (typeof thinkingBudget !== "number" || thinkingBudget >= 0) {
        return;
    }
    // pi-ai can emit thinkingBudget=-1 for some Gemini 3.1 IDs; a negative budget
    // is invalid for Google-compatible backends and can lead to malformed handling.
    delete thinkingConfigObj.thinkingBudget;
    if (typeof params.modelId === "string" &&
        isGemini31Model(params.modelId) &&
        params.thinkingLevel &&
        params.thinkingLevel !== "off" &&
        thinkingConfigObj.thinkingLevel === undefined) {
        const mappedLevel = mapThinkLevelToGoogleThinkingLevel(params.thinkingLevel);
        if (mappedLevel) {
            thinkingConfigObj.thinkingLevel = mappedLevel;
        }
    }
}
function createGoogleThinkingPayloadWrapper(baseStreamFn, thinkingLevel) {
    const underlying = baseStreamFn ?? pi_ai_1.streamSimple;
    return (model, context, options) => {
        return (0, stream_payload_utils_js_1.streamWithPayloadPatch)(underlying, model, context, options, (payload) => {
            if (model.api === "google-generative-ai") {
                sanitizeGoogleThinkingPayload({
                    payload,
                    modelId: model.id,
                    thinkingLevel,
                });
            }
        });
    };
}
