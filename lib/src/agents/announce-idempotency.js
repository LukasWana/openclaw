"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildAnnounceIdFromChildRun = buildAnnounceIdFromChildRun;
exports.buildAnnounceIdempotencyKey = buildAnnounceIdempotencyKey;
exports.resolveQueueAnnounceId = resolveQueueAnnounceId;
function buildAnnounceIdFromChildRun(params) {
    return `v1:${params.childSessionKey}:${params.childRunId}`;
}
function buildAnnounceIdempotencyKey(announceId) {
    return `announce:${announceId}`;
}
function resolveQueueAnnounceId(params) {
    const announceId = params.announceId?.trim();
    if (announceId) {
        return announceId;
    }
    // Backward-compatible fallback for queue items that predate announceId.
    return `legacy:${params.sessionKey}:${params.enqueuedAt}`;
}
