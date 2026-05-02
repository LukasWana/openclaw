"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveVideoGenerationOverrides = resolveVideoGenerationOverrides;
const runtime_shared_js_1 = require("../media-generation/runtime-shared.js");
const capabilities_js_1 = require("./capabilities.js");
const duration_support_js_1 = require("./duration-support.js");
function resolveVideoGenerationOverrides(params) {
    const { capabilities: caps } = (0, capabilities_js_1.resolveVideoGenerationModeCapabilities)({
        provider: params.provider,
        inputImageCount: params.inputImageCount,
        inputVideoCount: params.inputVideoCount,
    });
    const ignoredOverrides = [];
    const normalization = {};
    let size = params.size;
    let aspectRatio = params.aspectRatio;
    let resolution = params.resolution;
    let audio = params.audio;
    let watermark = params.watermark;
    if (caps) {
        if (size && (caps.sizes?.length ?? 0) > 0 && caps.supportsSize) {
            const normalizedSize = (0, runtime_shared_js_1.resolveClosestSize)({
                requestedSize: size,
                requestedAspectRatio: aspectRatio,
                supportedSizes: caps.sizes,
            });
            if (normalizedSize && normalizedSize !== size) {
                normalization.size = {
                    requested: size,
                    applied: normalizedSize,
                };
            }
            size = normalizedSize;
        }
        if (!caps.supportsSize && size) {
            let translated = false;
            if (caps.supportsAspectRatio) {
                const normalizedAspectRatio = (0, runtime_shared_js_1.resolveClosestAspectRatio)({
                    requestedAspectRatio: aspectRatio,
                    requestedSize: size,
                    supportedAspectRatios: caps.aspectRatios,
                });
                if (normalizedAspectRatio) {
                    aspectRatio = normalizedAspectRatio;
                    normalization.aspectRatio = {
                        applied: normalizedAspectRatio,
                        derivedFrom: "size",
                    };
                    translated = true;
                }
            }
            if (!translated) {
                ignoredOverrides.push({ key: "size", value: size });
            }
            size = undefined;
        }
        if (aspectRatio && (caps.aspectRatios?.length ?? 0) > 0 && caps.supportsAspectRatio) {
            const normalizedAspectRatio = (0, runtime_shared_js_1.resolveClosestAspectRatio)({
                requestedAspectRatio: aspectRatio,
                requestedSize: size,
                supportedAspectRatios: caps.aspectRatios,
            });
            if (normalizedAspectRatio && normalizedAspectRatio !== aspectRatio) {
                normalization.aspectRatio = {
                    requested: aspectRatio,
                    applied: normalizedAspectRatio,
                };
            }
            else if (!normalizedAspectRatio) {
                // Provider-specific sentinel values like `"adaptive"` are unparseable as a
                // numeric ratio, so `resolveClosestAspectRatio` returns undefined for
                // providers that don't list the sentinel in `caps.aspectRatios`. Surface
                // the drop via `ignoredOverrides` so the tool result warning picks it up
                // instead of silently forgetting the requested value.
                ignoredOverrides.push({ key: "aspectRatio", value: aspectRatio });
            }
            aspectRatio = normalizedAspectRatio;
        }
        else if (!caps.supportsAspectRatio && aspectRatio) {
            const derivedSize = caps.supportsSize && !size
                ? (0, runtime_shared_js_1.resolveClosestSize)({
                    requestedSize: params.size,
                    requestedAspectRatio: aspectRatio,
                    supportedSizes: caps.sizes,
                })
                : undefined;
            if (derivedSize) {
                size = derivedSize;
                normalization.size = {
                    applied: derivedSize,
                    derivedFrom: "aspectRatio",
                };
            }
            else {
                ignoredOverrides.push({ key: "aspectRatio", value: aspectRatio });
            }
            aspectRatio = undefined;
        }
        if (resolution && (caps.resolutions?.length ?? 0) > 0 && caps.supportsResolution) {
            const normalizedResolution = (0, runtime_shared_js_1.resolveClosestResolution)({
                requestedResolution: resolution,
                supportedResolutions: caps.resolutions,
            });
            if (normalizedResolution && normalizedResolution !== resolution) {
                normalization.resolution = {
                    requested: resolution,
                    applied: normalizedResolution,
                };
            }
            resolution = normalizedResolution;
        }
        else if (resolution && !caps.supportsResolution) {
            ignoredOverrides.push({ key: "resolution", value: resolution });
            resolution = undefined;
        }
        if (typeof audio === "boolean" && !caps.supportsAudio) {
            ignoredOverrides.push({ key: "audio", value: audio });
            audio = undefined;
        }
        if (typeof watermark === "boolean" && !caps.supportsWatermark) {
            ignoredOverrides.push({ key: "watermark", value: watermark });
            watermark = undefined;
        }
    }
    if (caps && size && !caps.supportsSize) {
        ignoredOverrides.push({ key: "size", value: size });
        size = undefined;
    }
    if (caps && aspectRatio && !caps.supportsAspectRatio) {
        ignoredOverrides.push({ key: "aspectRatio", value: aspectRatio });
        aspectRatio = undefined;
    }
    if (caps && resolution && !caps.supportsResolution) {
        ignoredOverrides.push({ key: "resolution", value: resolution });
        resolution = undefined;
    }
    if (!normalization.size && size && params.size && params.size !== size) {
        normalization.size = {
            requested: params.size,
            applied: size,
        };
    }
    if (!normalization.aspectRatio &&
        aspectRatio &&
        ((!params.aspectRatio && params.size) || params.aspectRatio !== aspectRatio)) {
        normalization.aspectRatio = {
            applied: aspectRatio,
            ...(params.aspectRatio ? { requested: params.aspectRatio } : {}),
            ...(!params.aspectRatio && params.size ? { derivedFrom: "size" } : {}),
        };
    }
    if (!normalization.resolution &&
        resolution &&
        params.resolution &&
        params.resolution !== resolution) {
        normalization.resolution = {
            requested: params.resolution,
            applied: resolution,
        };
    }
    const requestedDurationSeconds = typeof params.durationSeconds === "number" && Number.isFinite(params.durationSeconds)
        ? Math.max(1, Math.round(params.durationSeconds))
        : undefined;
    const durationSeconds = (0, duration_support_js_1.normalizeVideoGenerationDuration)({
        provider: params.provider,
        model: params.model,
        durationSeconds: requestedDurationSeconds,
        inputImageCount: params.inputImageCount ?? 0,
        inputVideoCount: params.inputVideoCount ?? 0,
    });
    const supportedDurationSeconds = (0, duration_support_js_1.resolveVideoGenerationSupportedDurations)({
        provider: params.provider,
        model: params.model,
        inputImageCount: params.inputImageCount ?? 0,
        inputVideoCount: params.inputVideoCount ?? 0,
    });
    if (typeof requestedDurationSeconds === "number" &&
        typeof durationSeconds === "number" &&
        requestedDurationSeconds !== durationSeconds) {
        normalization.durationSeconds = {
            requested: requestedDurationSeconds,
            applied: durationSeconds,
            ...(supportedDurationSeconds?.length ? { supportedValues: supportedDurationSeconds } : {}),
        };
    }
    return {
        size,
        aspectRatio,
        resolution,
        durationSeconds,
        supportedDurationSeconds,
        audio,
        watermark,
        ignoredOverrides,
        normalization: (0, runtime_shared_js_1.hasMediaNormalizationEntry)(normalization.size) ||
            (0, runtime_shared_js_1.hasMediaNormalizationEntry)(normalization.aspectRatio) ||
            (0, runtime_shared_js_1.hasMediaNormalizationEntry)(normalization.resolution) ||
            (0, runtime_shared_js_1.hasMediaNormalizationEntry)(normalization.durationSeconds)
            ? normalization
            : undefined,
    };
}
