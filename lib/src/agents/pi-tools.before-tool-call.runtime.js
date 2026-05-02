"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.beforeToolCallRuntime = void 0;
const diagnostic_session_state_js_1 = require("../logging/diagnostic-session-state.js");
const diagnostic_js_1 = require("../logging/diagnostic.js");
const tool_loop_detection_js_1 = require("./tool-loop-detection.js");
exports.beforeToolCallRuntime = {
    getDiagnosticSessionState: diagnostic_session_state_js_1.getDiagnosticSessionState,
    logToolLoopAction: diagnostic_js_1.logToolLoopAction,
    detectToolCallLoop: tool_loop_detection_js_1.detectToolCallLoop,
    recordToolCall: tool_loop_detection_js_1.recordToolCall,
    recordToolCallOutcome: tool_loop_detection_js_1.recordToolCallOutcome,
};
