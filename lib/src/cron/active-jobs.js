"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.markCronJobActive = markCronJobActive;
exports.clearCronJobActive = clearCronJobActive;
exports.isCronJobActive = isCronJobActive;
exports.resetCronActiveJobsForTests = resetCronActiveJobsForTests;
const global_singleton_js_1 = require("../shared/global-singleton.js");
const CRON_ACTIVE_JOB_STATE_KEY = Symbol.for("openclaw.cron.activeJobs");
function getCronActiveJobState() {
    return (0, global_singleton_js_1.resolveGlobalSingleton)(CRON_ACTIVE_JOB_STATE_KEY, () => ({
        activeJobIds: new Set(),
    }));
}
function markCronJobActive(jobId) {
    if (!jobId) {
        return;
    }
    getCronActiveJobState().activeJobIds.add(jobId);
}
function clearCronJobActive(jobId) {
    if (!jobId) {
        return;
    }
    getCronActiveJobState().activeJobIds.delete(jobId);
}
function isCronJobActive(jobId) {
    if (!jobId) {
        return false;
    }
    return getCronActiveJobState().activeJobIds.has(jobId);
}
function resetCronActiveJobsForTests() {
    getCronActiveJobState().activeJobIds.clear();
}
