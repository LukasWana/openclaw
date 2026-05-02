"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.MODEL_AVAILABILITY_UNAVAILABLE_CODE = void 0;
exports.formatErrorWithStack = formatErrorWithStack;
exports.shouldFallbackToAuthHeuristics = shouldFallbackToAuthHeuristics;
exports.MODEL_AVAILABILITY_UNAVAILABLE_CODE = "MODEL_AVAILABILITY_UNAVAILABLE";
function formatErrorWithStack(err) {
    if (err instanceof Error) {
        return err.stack ?? `${err.name}: ${err.message}`;
    }
    return String(err);
}
function shouldFallbackToAuthHeuristics(err) {
    if (!(err instanceof Error)) {
        return false;
    }
    const code = err.code;
    return code === exports.MODEL_AVAILABILITY_UNAVAILABLE_CODE;
}
