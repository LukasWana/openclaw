"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveImageGenerationOverrides = resolveImageGenerationOverrides;
const runtime_shared_js_1 = require("../media-generation/runtime-shared.js");
function finalizeImageNormalization(normalization) {
    return (0, runtime_shared_js_1.hasMediaNormalizationEntry)(normalization.size) ||
        (0, runtime_shared_js_1.hasMediaNormalizationEntry)(normalization.aspectRatio) ||
        (0, runtime_shared_js_1.hasMediaNormalizationEntry)(normalization.resolution)
        ? normalization
        : undefined;
}
function resolveImageGenerationOverrides(params) {
    const hasInputImages = (params.inputImages?.length ?? 0) > 0;
    const modeCaps = hasInputImages
        ? params.provider.capabilities.edit
        : params.provider.capabilities.generate;
    const geometry = params.provider.capabilities.geometry;
    const ignoredOverrides = [];
    const normalization = {};
    let size = params.size;
    let aspectRatio = params.aspectRatio;
    let resolution = params.resolution;
    if (size && (geometry?.sizes?.length ?? 0) > 0 && modeCaps.supportsSize) {
        const normalizedSize = (0, runtime_shared_js_1.resolveClosestSize)({
            requestedSize: size,
            supportedSizes: geometry?.sizes,
        });
        if (normalizedSize && normalizedSize !== size) {
            normalization.size = {
                requested: size,
                applied: normalizedSize,
            };
        }
        size = normalizedSize;
    }
    if (!modeCaps.supportsSize && size) {
        let translated = false;
        if (modeCaps.supportsAspectRatio) {
            const normalizedAspectRatio = (0, runtime_shared_js_1.resolveClosestAspectRatio)({
                requestedAspectRatio: aspectRatio,
                requestedSize: size,
                supportedAspectRatios: geometry?.aspectRatios,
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
    if (aspectRatio && (geometry?.aspectRatios?.length ?? 0) > 0 && modeCaps.supportsAspectRatio) {
        const normalizedAspectRatio = (0, runtime_shared_js_1.resolveClosestAspectRatio)({
            requestedAspectRatio: aspectRatio,
            requestedSize: size,
            supportedAspectRatios: geometry?.aspectRatios,
        });
        if (normalizedAspectRatio && normalizedAspectRatio !== aspectRatio) {
            normalization.aspectRatio = {
                requested: aspectRatio,
                applied: normalizedAspectRatio,
            };
        }
        aspectRatio = normalizedAspectRatio;
    }
    else if (!modeCaps.supportsAspectRatio && aspectRatio) {
        const derivedSize = modeCaps.supportsSize && !size
            ? (0, runtime_shared_js_1.resolveClosestSize)({
                requestedSize: params.size,
                requestedAspectRatio: aspectRatio,
                supportedSizes: geometry?.sizes,
            })
            : undefined;
        let translated = false;
        if (derivedSize) {
            size = derivedSize;
            normalization.size = {
                applied: derivedSize,
                derivedFrom: "aspectRatio",
            };
            translated = true;
        }
        if (!translated) {
            ignoredOverrides.push({ key: "aspectRatio", value: aspectRatio });
        }
        aspectRatio = undefined;
    }
    if (resolution && (geometry?.resolutions?.length ?? 0) > 0 && modeCaps.supportsResolution) {
        const normalizedResolution = (0, runtime_shared_js_1.resolveClosestResolution)({
            requestedResolution: resolution,
            supportedResolutions: geometry?.resolutions,
        });
        if (normalizedResolution && normalizedResolution !== resolution) {
            normalization.resolution = {
                requested: resolution,
                applied: normalizedResolution,
            };
        }
        resolution = normalizedResolution;
    }
    else if (!modeCaps.supportsResolution && resolution) {
        ignoredOverrides.push({ key: "resolution", value: resolution });
        resolution = undefined;
    }
    if (size && !modeCaps.supportsSize) {
        ignoredOverrides.push({ key: "size", value: size });
        size = undefined;
    }
    if (aspectRatio && !modeCaps.supportsAspectRatio) {
        ignoredOverrides.push({ key: "aspectRatio", value: aspectRatio });
        aspectRatio = undefined;
    }
    if (resolution && !modeCaps.supportsResolution) {
        ignoredOverrides.push({ key: "resolution", value: resolution });
        resolution = undefined;
    }
    if (!normalization.aspectRatio &&
        aspectRatio &&
        ((!params.aspectRatio && params.size) || params.aspectRatio !== aspectRatio)) {
        const entry = {
            applied: aspectRatio,
            ...(params.aspectRatio ? { requested: params.aspectRatio } : {}),
            ...(!params.aspectRatio && params.size ? { derivedFrom: "size" } : {}),
        };
        normalization.aspectRatio = entry;
    }
    if (!normalization.size && size && params.size && params.size !== size) {
        normalization.size = {
            requested: params.size,
            applied: size,
        };
    }
    if (!normalization.aspectRatio && !params.aspectRatio && params.size && aspectRatio) {
        normalization.aspectRatio = {
            applied: aspectRatio,
            derivedFrom: "size",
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
    return {
        size,
        aspectRatio,
        resolution,
        ignoredOverrides,
        normalization: finalizeImageNormalization(normalization),
    };
}
