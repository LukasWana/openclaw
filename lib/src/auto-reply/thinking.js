"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveElevatedMode = exports.resolveResponseUsageMode = exports.normalizeVerboseLevel = exports.normalizeUsageDisplay = exports.normalizeThinkLevel = exports.normalizeTraceLevel = exports.normalizeReasoningLevel = exports.normalizeNoticeLevel = exports.normalizeFastMode = exports.normalizeElevatedLevel = exports.formatXHighModelHint = void 0;
exports.isBinaryThinkingProvider = isBinaryThinkingProvider;
exports.supportsXHighThinking = supportsXHighThinking;
exports.listThinkingLevels = listThinkingLevels;
exports.listThinkingLevelLabels = listThinkingLevelLabels;
exports.formatThinkingLevels = formatThinkingLevels;
exports.resolveThinkingDefaultForModel = resolveThinkingDefaultForModel;
const provider_id_js_1 = require("../agents/provider-id.js");
const thinking_shared_js_1 = require("./thinking.shared.js");
var thinking_shared_js_2 = require("./thinking.shared.js");
Object.defineProperty(exports, "formatXHighModelHint", { enumerable: true, get: function () { return thinking_shared_js_2.formatXHighModelHint; } });
Object.defineProperty(exports, "normalizeElevatedLevel", { enumerable: true, get: function () { return thinking_shared_js_2.normalizeElevatedLevel; } });
Object.defineProperty(exports, "normalizeFastMode", { enumerable: true, get: function () { return thinking_shared_js_2.normalizeFastMode; } });
Object.defineProperty(exports, "normalizeNoticeLevel", { enumerable: true, get: function () { return thinking_shared_js_2.normalizeNoticeLevel; } });
Object.defineProperty(exports, "normalizeReasoningLevel", { enumerable: true, get: function () { return thinking_shared_js_2.normalizeReasoningLevel; } });
Object.defineProperty(exports, "normalizeTraceLevel", { enumerable: true, get: function () { return thinking_shared_js_2.normalizeTraceLevel; } });
Object.defineProperty(exports, "normalizeThinkLevel", { enumerable: true, get: function () { return thinking_shared_js_2.normalizeThinkLevel; } });
Object.defineProperty(exports, "normalizeUsageDisplay", { enumerable: true, get: function () { return thinking_shared_js_2.normalizeUsageDisplay; } });
Object.defineProperty(exports, "normalizeVerboseLevel", { enumerable: true, get: function () { return thinking_shared_js_2.normalizeVerboseLevel; } });
Object.defineProperty(exports, "resolveResponseUsageMode", { enumerable: true, get: function () { return thinking_shared_js_2.resolveResponseUsageMode; } });
Object.defineProperty(exports, "resolveElevatedMode", { enumerable: true, get: function () { return thinking_shared_js_2.resolveElevatedMode; } });
const provider_thinking_js_1 = require("../plugins/provider-thinking.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
function isBinaryThinkingProvider(provider, model) {
    const providerRaw = (0, string_coerce_js_1.normalizeOptionalString)(provider);
    const normalizedProvider = providerRaw ? (0, provider_id_js_1.normalizeProviderId)(providerRaw) : "";
    if (!normalizedProvider) {
        return false;
    }
    const pluginDecision = (0, provider_thinking_js_1.resolveProviderBinaryThinking)({
        provider: normalizedProvider,
        context: {
            provider: normalizedProvider,
            modelId: (0, string_coerce_js_1.normalizeOptionalString)(model) ?? "",
        },
    });
    if (typeof pluginDecision === "boolean") {
        return pluginDecision;
    }
    return false;
}
function supportsXHighThinking(provider, model) {
    const modelKey = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(model);
    if (!modelKey) {
        return false;
    }
    const providerRaw = (0, string_coerce_js_1.normalizeOptionalString)(provider);
    const providerKey = providerRaw ? (0, provider_id_js_1.normalizeProviderId)(providerRaw) : "";
    if (providerKey) {
        const pluginDecision = (0, provider_thinking_js_1.resolveProviderXHighThinking)({
            provider: providerKey,
            context: {
                provider: providerKey,
                modelId: modelKey,
            },
        });
        if (typeof pluginDecision === "boolean") {
            return pluginDecision;
        }
    }
    return false;
}
function listThinkingLevels(provider, model) {
    const levels = (0, thinking_shared_js_1.listThinkingLevels)(provider, model);
    if (supportsXHighThinking(provider, model)) {
        levels.splice(levels.length - 1, 0, "xhigh");
    }
    return levels;
}
function listThinkingLevelLabels(provider, model) {
    if (isBinaryThinkingProvider(provider, model)) {
        return ["off", "on"];
    }
    if (supportsXHighThinking(provider, model)) {
        return listThinkingLevels(provider, model);
    }
    return (0, thinking_shared_js_1.listThinkingLevelLabels)(provider, model);
}
function formatThinkingLevels(provider, model, separator = ", ") {
    return supportsXHighThinking(provider, model)
        ? listThinkingLevelLabels(provider, model).join(separator)
        : (0, thinking_shared_js_1.formatThinkingLevels)(provider, model, separator);
}
function resolveThinkingDefaultForModel(params) {
    const normalizedProvider = (0, provider_id_js_1.normalizeProviderId)(params.provider);
    const candidate = params.catalog?.find((entry) => entry.provider === params.provider && entry.id === params.model);
    const pluginDecision = (0, provider_thinking_js_1.resolveProviderDefaultThinkingLevel)({
        provider: normalizedProvider,
        context: {
            provider: normalizedProvider,
            modelId: params.model,
            reasoning: candidate?.reasoning,
        },
    });
    if (pluginDecision) {
        return pluginDecision;
    }
    return (0, thinking_shared_js_1.resolveThinkingDefaultForModel)(params);
}
