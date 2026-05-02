"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createEmptyTaskAuditSummary = createEmptyTaskAuditSummary;
function createEmptyTaskAuditSummary() {
    return {
        total: 0,
        warnings: 0,
        errors: 0,
        byCode: {
            stale_queued: 0,
            stale_running: 0,
            lost: 0,
            delivery_failed: 0,
            missing_cleanup: 0,
            inconsistent_timestamps: 0,
        },
    };
}
