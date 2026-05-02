"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.INVALID_CRON_SESSION_TARGET_ID_ERROR = void 0;
exports.isInvalidCronSessionTargetIdError = isInvalidCronSessionTargetIdError;
exports.assertSafeCronSessionTargetId = assertSafeCronSessionTargetId;
exports.INVALID_CRON_SESSION_TARGET_ID_ERROR = "invalid cron sessionTarget session id";
function isInvalidCronSessionTargetIdError(error) {
    return error instanceof Error && error.message === exports.INVALID_CRON_SESSION_TARGET_ID_ERROR;
}
function assertSafeCronSessionTargetId(sessionId) {
    const trimmed = sessionId.trim();
    if (!trimmed) {
        throw new Error(exports.INVALID_CRON_SESSION_TARGET_ID_ERROR);
    }
    if (trimmed.includes("/") || trimmed.includes("\\") || trimmed.includes("\0")) {
        throw new Error(exports.INVALID_CRON_SESSION_TARGET_ID_ERROR);
    }
    return trimmed;
}
