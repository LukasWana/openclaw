"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.formatRuntimeStatus = formatRuntimeStatus;
const runtime_status_ts_1 = require("../infra/runtime-status.ts");
function formatRuntimeStatus(runtime) {
    if (!runtime) {
        return null;
    }
    const details = [];
    if (runtime.subState) {
        details.push(`sub ${runtime.subState}`);
    }
    if (runtime.lastExitStatus !== undefined) {
        details.push(`last exit ${runtime.lastExitStatus}`);
    }
    if (runtime.lastExitReason) {
        details.push(`reason ${runtime.lastExitReason}`);
    }
    if (runtime.lastRunResult) {
        details.push(`last run ${runtime.lastRunResult}`);
    }
    if (runtime.lastRunTime) {
        details.push(`last run time ${runtime.lastRunTime}`);
    }
    if (runtime.detail) {
        details.push(runtime.detail);
    }
    return (0, runtime_status_ts_1.formatRuntimeStatusWithDetails)({
        status: runtime.status,
        pid: runtime.pid,
        state: runtime.state,
        details,
    });
}
