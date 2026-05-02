"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.runEmbeddingBatchGroups = runEmbeddingBatchGroups;
exports.buildEmbeddingBatchGroupOptions = buildEmbeddingBatchGroupOptions;
const run_with_concurrency_js_1 = require("../../utils/run-with-concurrency.js");
const batch_utils_js_1 = require("./batch-utils.js");
async function runEmbeddingBatchGroups(params) {
    if (params.requests.length === 0) {
        return new Map();
    }
    const groups = (0, batch_utils_js_1.splitBatchRequests)(params.requests, params.maxRequests);
    const byCustomId = new Map();
    const tasks = groups.map((group, groupIndex) => async () => {
        await params.runGroup({ group, groupIndex, groups: groups.length, byCustomId });
    });
    params.debug?.(params.debugLabel, {
        requests: params.requests.length,
        groups: groups.length,
        wait: params.wait,
        concurrency: params.concurrency,
        pollIntervalMs: params.pollIntervalMs,
        timeoutMs: params.timeoutMs,
    });
    const { firstError, hasError } = await (0, run_with_concurrency_js_1.runTasksWithConcurrency)({
        tasks,
        limit: params.concurrency,
        errorMode: "stop",
    });
    if (hasError) {
        throw firstError;
    }
    return byCustomId;
}
function buildEmbeddingBatchGroupOptions(params, options) {
    return {
        requests: params.requests,
        maxRequests: options.maxRequests,
        wait: params.wait,
        pollIntervalMs: params.pollIntervalMs,
        timeoutMs: params.timeoutMs,
        concurrency: params.concurrency,
        debug: params.debug,
        debugLabel: options.debugLabel,
    };
}
