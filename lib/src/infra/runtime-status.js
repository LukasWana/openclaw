"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.formatRuntimeStatusWithDetails = formatRuntimeStatusWithDetails;
const string_coerce_js_1 = require("../shared/string-coerce.js");
function formatRuntimeStatusWithDetails({ status, pid, state, details = [], }) {
    const runtimeStatus = status?.trim() || "unknown";
    const fullDetails = [];
    if (pid) {
        fullDetails.push(`pid ${pid}`);
    }
    const normalizedState = state?.trim();
    if (normalizedState &&
        (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(normalizedState) !==
            (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(runtimeStatus)) {
        fullDetails.push(`state ${normalizedState}`);
    }
    for (const detail of details) {
        const normalizedDetail = detail.trim();
        if (normalizedDetail) {
            fullDetails.push(normalizedDetail);
        }
    }
    return fullDetails.length > 0 ? `${runtimeStatus} (${fullDetails.join(", ")})` : runtimeStatus;
}
