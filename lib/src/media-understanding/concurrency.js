"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.runWithConcurrency = runWithConcurrency;
const globals_js_1 = require("../globals.js");
const run_with_concurrency_js_1 = require("../utils/run-with-concurrency.js");
async function runWithConcurrency(tasks, limit) {
    const { results } = await (0, run_with_concurrency_js_1.runTasksWithConcurrency)({
        tasks,
        limit,
        onTaskError(err) {
            if ((0, globals_js_1.shouldLogVerbose)()) {
                (0, globals_js_1.logVerbose)(`Media understanding task failed: ${String(err)}`);
            }
        },
    });
    return results;
}
