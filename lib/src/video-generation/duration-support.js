"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveVideoGenerationSupportedDurations = resolveVideoGenerationSupportedDurations;
exports.normalizeVideoGenerationDuration = normalizeVideoGenerationDuration;
const capabilities_js_1 = require("./capabilities.js");
function normalizeSupportedDurationValues(values) {
    if (!Array.isArray(values) || values.length === 0) {
        return undefined;
    }
    const normalized = [...new Set(values)]
        .filter((value) => Number.isFinite(value) && value > 0)
        .map((value) => Math.round(value))
        .filter((value) => value > 0)
        .toSorted((left, right) => left - right);
    return normalized.length > 0 ? normalized : undefined;
}
function resolveVideoGenerationSupportedDurations(params) {
    const { capabilities: caps } = (0, capabilities_js_1.resolveVideoGenerationModeCapabilities)({
        provider: params.provider,
        inputImageCount: params.inputImageCount,
        inputVideoCount: params.inputVideoCount,
    });
    const model = params.model?.trim();
    const modelSpecific = model && caps?.supportedDurationSecondsByModel
        ? caps.supportedDurationSecondsByModel[model]
        : undefined;
    return normalizeSupportedDurationValues(modelSpecific ?? caps?.supportedDurationSeconds);
}
function normalizeVideoGenerationDuration(params) {
    if (typeof params.durationSeconds !== "number" || !Number.isFinite(params.durationSeconds)) {
        return undefined;
    }
    const rounded = Math.max(1, Math.round(params.durationSeconds));
    const supported = resolveVideoGenerationSupportedDurations(params);
    if (!supported || supported.length === 0) {
        return rounded;
    }
    return supported.reduce((best, current) => {
        const currentDistance = Math.abs(current - rounded);
        const bestDistance = Math.abs(best - rounded);
        if (currentDistance < bestDistance) {
            return current;
        }
        if (currentDistance === bestDistance && current > best) {
            return current;
        }
        return best;
    });
}
