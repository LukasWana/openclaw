"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.runEmbeddedAttemptWithBackend = runEmbeddedAttemptWithBackend;
const selection_js_1 = require("../../harness/selection.js");
async function runEmbeddedAttemptWithBackend(params) {
    return (0, selection_js_1.runAgentHarnessAttemptWithFallback)(params);
}
