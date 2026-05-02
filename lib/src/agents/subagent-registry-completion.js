"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.runOutcomesEqual = runOutcomesEqual;
exports.resolveLifecycleOutcomeFromRunOutcome = resolveLifecycleOutcomeFromRunOutcome;
exports.emitSubagentEndedHookOnce = emitSubagentEndedHookOnce;
const hook_runner_global_js_1 = require("../plugins/hook-runner-global.js");
const subagent_lifecycle_events_js_1 = require("./subagent-lifecycle-events.js");
function runOutcomesEqual(a, b) {
    if (!a && !b) {
        return true;
    }
    if (!a || !b) {
        return false;
    }
    if (a.status !== b.status) {
        return false;
    }
    if (a.status === "error" && b.status === "error") {
        return (a.error ?? "") === (b.error ?? "");
    }
    return true;
}
function resolveLifecycleOutcomeFromRunOutcome(outcome) {
    if (outcome?.status === "error") {
        return subagent_lifecycle_events_js_1.SUBAGENT_ENDED_OUTCOME_ERROR;
    }
    if (outcome?.status === "timeout") {
        return subagent_lifecycle_events_js_1.SUBAGENT_ENDED_OUTCOME_TIMEOUT;
    }
    return subagent_lifecycle_events_js_1.SUBAGENT_ENDED_OUTCOME_OK;
}
async function emitSubagentEndedHookOnce(params) {
    const runId = params.entry.runId.trim();
    if (!runId) {
        return false;
    }
    if (params.entry.endedHookEmittedAt) {
        return false;
    }
    if (params.inFlightRunIds.has(runId)) {
        return false;
    }
    params.inFlightRunIds.add(runId);
    try {
        const hookRunner = (0, hook_runner_global_js_1.getGlobalHookRunner)();
        if (!hookRunner) {
            return false;
        }
        if (hookRunner?.hasHooks("subagent_ended")) {
            await hookRunner.runSubagentEnded({
                targetSessionKey: params.entry.childSessionKey,
                targetKind: subagent_lifecycle_events_js_1.SUBAGENT_TARGET_KIND_SUBAGENT,
                reason: params.reason,
                sendFarewell: params.sendFarewell,
                accountId: params.accountId,
                runId: params.entry.runId,
                endedAt: params.entry.endedAt,
                outcome: params.outcome,
                error: params.error,
            }, {
                runId: params.entry.runId,
                childSessionKey: params.entry.childSessionKey,
                requesterSessionKey: params.entry.requesterSessionKey,
            });
        }
        params.entry.endedHookEmittedAt = Date.now();
        params.persist();
        return true;
    }
    catch {
        return false;
    }
    finally {
        params.inFlightRunIds.delete(runId);
    }
}
