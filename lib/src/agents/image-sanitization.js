"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DEFAULT_IMAGE_MAX_BYTES = exports.DEFAULT_IMAGE_MAX_DIMENSION_PX = void 0;
exports.resolveImageSanitizationLimits = resolveImageSanitizationLimits;
exports.DEFAULT_IMAGE_MAX_DIMENSION_PX = 1200;
exports.DEFAULT_IMAGE_MAX_BYTES = 5 * 1024 * 1024;
function resolveImageSanitizationLimits(cfg) {
    const configured = cfg?.agents?.defaults?.imageMaxDimensionPx;
    if (typeof configured !== "number" || !Number.isFinite(configured)) {
        return {};
    }
    return { maxDimensionPx: Math.max(1, Math.floor(configured)) };
}
