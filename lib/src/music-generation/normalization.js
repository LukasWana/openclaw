"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveMusicGenerationOverrides = resolveMusicGenerationOverrides;
const runtime_shared_js_1 = require("../media-generation/runtime-shared.js");
const capabilities_js_1 = require("./capabilities.js");
function resolveMusicGenerationOverrides(params) {
    const { capabilities: caps } = (0, capabilities_js_1.resolveMusicGenerationModeCapabilities)({
        provider: params.provider,
        inputImageCount: params.inputImages?.length ?? 0,
    });
    const ignoredOverrides = [];
    const normalization = {};
    let lyrics = params.lyrics;
    let instrumental = params.instrumental;
    let durationSeconds = params.durationSeconds;
    let format = params.format;
    if (!caps) {
        return {
            lyrics,
            instrumental,
            durationSeconds,
            format,
            ignoredOverrides,
        };
    }
    if (lyrics?.trim() && !caps.supportsLyrics) {
        ignoredOverrides.push({ key: "lyrics", value: lyrics });
        lyrics = undefined;
    }
    if (typeof instrumental === "boolean" && !caps.supportsInstrumental) {
        ignoredOverrides.push({ key: "instrumental", value: instrumental });
        instrumental = undefined;
    }
    if (typeof durationSeconds === "number" && !caps.supportsDuration) {
        ignoredOverrides.push({ key: "durationSeconds", value: durationSeconds });
        durationSeconds = undefined;
    }
    else if (typeof durationSeconds === "number") {
        const normalizedDurationSeconds = (0, runtime_shared_js_1.normalizeDurationToClosestMax)(durationSeconds, caps.maxDurationSeconds);
        if (typeof normalizedDurationSeconds === "number" &&
            normalizedDurationSeconds !== durationSeconds) {
            normalization.durationSeconds = {
                requested: durationSeconds,
                applied: normalizedDurationSeconds,
            };
        }
        durationSeconds = normalizedDurationSeconds;
    }
    if (format) {
        const supportedFormats = caps.supportedFormatsByModel?.[params.model] ?? caps.supportedFormats ?? [];
        if (!caps.supportsFormat ||
            (supportedFormats.length > 0 && !supportedFormats.includes(format))) {
            ignoredOverrides.push({ key: "format", value: format });
            format = undefined;
        }
    }
    return {
        lyrics,
        instrumental,
        durationSeconds,
        format,
        ignoredOverrides,
        normalization: (0, runtime_shared_js_1.hasMediaNormalizationEntry)(normalization.durationSeconds)
            ? normalization
            : undefined,
    };
}
