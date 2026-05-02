"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.diagnosticLogger = void 0;
exports.markDiagnosticActivity = markDiagnosticActivity;
exports.getLastDiagnosticActivityAt = getLastDiagnosticActivityAt;
exports.resetDiagnosticActivityForTest = resetDiagnosticActivityForTest;
exports.logLaneEnqueue = logLaneEnqueue;
exports.logLaneDequeue = logLaneDequeue;
const diagnostic_events_js_1 = require("../infra/diagnostic-events.js");
const subsystem_js_1 = require("./subsystem.js");
const diag = (0, subsystem_js_1.createSubsystemLogger)("diagnostic");
let lastActivityAt = 0;
exports.diagnosticLogger = diag;
function markDiagnosticActivity() {
    lastActivityAt = Date.now();
}
function getLastDiagnosticActivityAt() {
    return lastActivityAt;
}
function resetDiagnosticActivityForTest() {
    lastActivityAt = 0;
}
function logLaneEnqueue(lane, queueSize) {
    diag.debug(`lane enqueue: lane=${lane} queueSize=${queueSize}`);
    (0, diagnostic_events_js_1.emitDiagnosticEvent)({
        type: "queue.lane.enqueue",
        lane,
        queueSize,
    });
    markDiagnosticActivity();
}
function logLaneDequeue(lane, waitMs, queueSize) {
    diag.debug(`lane dequeue: lane=${lane} waitMs=${waitMs} queueSize=${queueSize}`);
    (0, diagnostic_events_js_1.emitDiagnosticEvent)({
        type: "queue.lane.dequeue",
        lane,
        queueSize,
        waitMs,
    });
    markDiagnosticActivity();
}
