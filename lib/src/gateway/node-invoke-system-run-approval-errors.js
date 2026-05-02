"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.systemRunApprovalGuardError = systemRunApprovalGuardError;
exports.systemRunApprovalRequired = systemRunApprovalRequired;
function systemRunApprovalGuardError(params) {
    const details = params.details ? { ...params.details } : {};
    return {
        ok: false,
        message: params.message,
        details: {
            code: params.code,
            ...details,
        },
    };
}
function systemRunApprovalRequired(runId) {
    return systemRunApprovalGuardError({
        code: "APPROVAL_REQUIRED",
        message: "approval required",
        details: { runId },
    });
}
