"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.clampRuntimeAuthRefreshDelayMs = clampRuntimeAuthRefreshDelayMs;
const MAX_SAFE_TIMEOUT_MS = 2147483647;
function clampRuntimeAuthRefreshDelayMs(params) {
    return Math.min(MAX_SAFE_TIMEOUT_MS, Math.max(params.minDelayMs, params.refreshAt - params.now));
}
