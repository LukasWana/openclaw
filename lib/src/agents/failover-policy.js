"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.shouldAllowCooldownProbeForReason = shouldAllowCooldownProbeForReason;
exports.shouldUseTransientCooldownProbeSlot = shouldUseTransientCooldownProbeSlot;
exports.shouldPreserveTransientCooldownProbeSlot = shouldPreserveTransientCooldownProbeSlot;
function shouldAllowCooldownProbeForReason(reason) {
    return (reason === "rate_limit" ||
        reason === "overloaded" ||
        reason === "billing" ||
        reason === "unknown" ||
        reason === "timeout");
}
function shouldUseTransientCooldownProbeSlot(reason) {
    return (reason === "rate_limit" ||
        reason === "overloaded" ||
        reason === "unknown" ||
        reason === "timeout");
}
function shouldPreserveTransientCooldownProbeSlot(reason) {
    return (reason === "model_not_found" ||
        reason === "format" ||
        reason === "auth" ||
        reason === "auth_permanent" ||
        reason === "session_expired");
}
