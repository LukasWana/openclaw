"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.guardSessionManager = guardSessionManager;
const hook_runner_global_js_1 = require("../plugins/hook-runner-global.js");
const input_provenance_js_1 = require("../sessions/input-provenance.js");
const tool_result_truncation_js_1 = require("./pi-embedded-runner/tool-result-truncation.js");
const session_tool_result_guard_js_1 = require("./session-tool-result-guard.js");
/**
 * Apply the tool-result guard to a SessionManager exactly once and expose
 * a flush method on the instance for easy teardown handling.
 */
function guardSessionManager(sessionManager, opts) {
    if (typeof sessionManager.flushPendingToolResults === "function") {
        return sessionManager;
    }
    const hookRunner = (0, hook_runner_global_js_1.getGlobalHookRunner)();
    const beforeMessageWrite = hookRunner?.hasHooks("before_message_write")
        ? (event) => {
            return hookRunner.runBeforeMessageWrite(event, {
                agentId: opts?.agentId,
                sessionKey: opts?.sessionKey,
            });
        }
        : undefined;
    const transform = hookRunner?.hasHooks("tool_result_persist")
        ? (message, meta) => {
            const out = hookRunner.runToolResultPersist({
                toolName: meta.toolName,
                toolCallId: meta.toolCallId,
                message,
                isSynthetic: meta.isSynthetic,
            }, {
                agentId: opts?.agentId,
                sessionKey: opts?.sessionKey,
                toolName: meta.toolName,
                toolCallId: meta.toolCallId,
            });
            return out?.message ?? message;
        }
        : undefined;
    const guard = (0, session_tool_result_guard_js_1.installSessionToolResultGuard)(sessionManager, {
        sessionKey: opts?.sessionKey,
        transformMessageForPersistence: (message) => (0, input_provenance_js_1.applyInputProvenanceToUserMessage)(message, opts?.inputProvenance),
        transformToolResultForPersistence: transform,
        allowSyntheticToolResults: opts?.allowSyntheticToolResults,
        allowedToolNames: opts?.allowedToolNames,
        beforeMessageWriteHook: beforeMessageWrite,
        maxToolResultChars: typeof opts?.contextWindowTokens === "number"
            ? (0, tool_result_truncation_js_1.resolveLiveToolResultMaxChars)({
                contextWindowTokens: opts.contextWindowTokens,
                cfg: opts.config,
                agentId: opts.agentId,
            })
            : undefined,
    });
    sessionManager.flushPendingToolResults = guard.flushPendingToolResults;
    sessionManager.clearPendingToolResults = guard.clearPendingToolResults;
    return sessionManager;
}
