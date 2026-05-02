"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.__testing = void 0;
exports.runBeforeToolCallHook = runBeforeToolCallHook;
exports.wrapToolWithBeforeToolCallHook = wrapToolWithBeforeToolCallHook;
exports.isToolWrappedWithBeforeToolCallHook = isToolWrappedWithBeforeToolCallHook;
exports.consumeAdjustedParamsForToolCall = consumeAdjustedParamsForToolCall;
const subsystem_js_1 = require("../logging/subsystem.js");
const hook_runner_global_js_1 = require("../plugins/hook-runner-global.js");
const tools_js_1 = require("../plugins/tools.js");
const types_js_1 = require("../plugins/types.js");
const lazy_runtime_js_1 = require("../shared/lazy-runtime.js");
const utils_js_1 = require("../utils.js");
const channel_tools_js_1 = require("./channel-tools.js");
const tool_policy_js_1 = require("./tool-policy.js");
const gateway_js_1 = require("./tools/gateway.js");
const log = (0, subsystem_js_1.createSubsystemLogger)("agents/tools");
const BEFORE_TOOL_CALL_WRAPPED = Symbol("beforeToolCallWrapped");
const BEFORE_TOOL_CALL_HOOK_FAILURE_REASON = "Tool call blocked because before_tool_call hook failed";
const adjustedParamsByToolCallId = new Map();
const MAX_TRACKED_ADJUSTED_PARAMS = 1024;
const LOOP_WARNING_BUCKET_SIZE = 10;
const MAX_LOOP_WARNING_KEYS = 256;
const loadBeforeToolCallRuntime = (0, lazy_runtime_js_1.createLazyRuntimeSurface)(() => Promise.resolve().then(() => __importStar(require("./pi-tools.before-tool-call.runtime.js"))), ({ beforeToolCallRuntime }) => beforeToolCallRuntime);
function buildAdjustedParamsKey(params) {
    if (params.runId && params.runId.trim()) {
        return `${params.runId}:${params.toolCallId}`;
    }
    return params.toolCallId;
}
function mergeParamsWithApprovalOverrides(originalParams, approvalParams) {
    if (approvalParams && (0, utils_js_1.isPlainObject)(approvalParams)) {
        if ((0, utils_js_1.isPlainObject)(originalParams)) {
            return { ...originalParams, ...approvalParams };
        }
        return approvalParams;
    }
    return originalParams;
}
function isAbortSignalCancellation(err, signal) {
    if (!signal?.aborted) {
        return false;
    }
    if (err === signal.reason) {
        return true;
    }
    if (err instanceof Error && err.name === "AbortError") {
        return true;
    }
    return false;
}
function unwrapErrorCause(err) {
    if (err instanceof Error && err.cause !== undefined) {
        return err.cause;
    }
    return err;
}
function shouldEmitLoopWarning(state, warningKey, count) {
    if (!state.toolLoopWarningBuckets) {
        state.toolLoopWarningBuckets = new Map();
    }
    const bucket = Math.floor(count / LOOP_WARNING_BUCKET_SIZE);
    const lastBucket = state.toolLoopWarningBuckets.get(warningKey) ?? 0;
    if (bucket <= lastBucket) {
        return false;
    }
    state.toolLoopWarningBuckets.set(warningKey, bucket);
    if (state.toolLoopWarningBuckets.size > MAX_LOOP_WARNING_KEYS) {
        const oldest = state.toolLoopWarningBuckets.keys().next().value;
        if (oldest) {
            state.toolLoopWarningBuckets.delete(oldest);
        }
    }
    return true;
}
async function recordLoopOutcome(args) {
    if (!args.ctx?.sessionKey) {
        return;
    }
    try {
        const { getDiagnosticSessionState, recordToolCallOutcome } = await loadBeforeToolCallRuntime();
        const sessionState = getDiagnosticSessionState({
            sessionKey: args.ctx.sessionKey,
            sessionId: args.ctx?.agentId,
        });
        recordToolCallOutcome(sessionState, {
            toolName: args.toolName,
            toolParams: args.toolParams,
            toolCallId: args.toolCallId,
            result: args.result,
            error: args.error,
            config: args.ctx.loopDetection,
        });
    }
    catch (err) {
        log.warn(`tool loop outcome tracking failed: tool=${args.toolName} error=${String(err)}`);
    }
}
async function runBeforeToolCallHook(args) {
    const toolName = (0, tool_policy_js_1.normalizeToolName)(args.toolName || "tool");
    const params = args.params;
    if (args.ctx?.sessionKey) {
        const { getDiagnosticSessionState, logToolLoopAction, detectToolCallLoop, recordToolCall } = await loadBeforeToolCallRuntime();
        const sessionState = getDiagnosticSessionState({
            sessionKey: args.ctx.sessionKey,
            sessionId: args.ctx?.agentId,
        });
        const loopResult = detectToolCallLoop(sessionState, toolName, params, args.ctx.loopDetection);
        if (loopResult.stuck) {
            if (loopResult.level === "critical") {
                log.error(`Blocking ${toolName} due to critical loop: ${loopResult.message}`);
                logToolLoopAction({
                    sessionKey: args.ctx.sessionKey,
                    sessionId: args.ctx?.agentId,
                    toolName,
                    level: "critical",
                    action: "block",
                    detector: loopResult.detector,
                    count: loopResult.count,
                    message: loopResult.message,
                    pairedToolName: loopResult.pairedToolName,
                });
                return {
                    blocked: true,
                    reason: loopResult.message,
                };
            }
            else {
                const warningKey = loopResult.warningKey ?? `${loopResult.detector}:${toolName}`;
                if (shouldEmitLoopWarning(sessionState, warningKey, loopResult.count)) {
                    log.warn(`Loop warning for ${toolName}: ${loopResult.message}`);
                    logToolLoopAction({
                        sessionKey: args.ctx.sessionKey,
                        sessionId: args.ctx?.agentId,
                        toolName,
                        level: "warning",
                        action: "warn",
                        detector: loopResult.detector,
                        count: loopResult.count,
                        message: loopResult.message,
                        pairedToolName: loopResult.pairedToolName,
                    });
                }
            }
        }
        recordToolCall(sessionState, toolName, params, args.toolCallId, args.ctx.loopDetection);
    }
    const hookRunner = (0, hook_runner_global_js_1.getGlobalHookRunner)();
    if (!hookRunner?.hasHooks("before_tool_call")) {
        return { blocked: false, params: args.params };
    }
    try {
        const normalizedParams = (0, utils_js_1.isPlainObject)(params) ? params : {};
        const toolContext = {
            toolName,
            ...(args.ctx?.agentId && { agentId: args.ctx.agentId }),
            ...(args.ctx?.sessionKey && { sessionKey: args.ctx.sessionKey }),
            ...(args.ctx?.sessionId && { sessionId: args.ctx.sessionId }),
            ...(args.ctx?.runId && { runId: args.ctx.runId }),
            ...(args.toolCallId && { toolCallId: args.toolCallId }),
        };
        const hookResult = await hookRunner.runBeforeToolCall({
            toolName,
            params: normalizedParams,
            ...(args.ctx?.runId && { runId: args.ctx.runId }),
            ...(args.toolCallId && { toolCallId: args.toolCallId }),
        }, toolContext);
        if (hookResult?.block) {
            return {
                blocked: true,
                reason: hookResult.blockReason || "Tool call blocked by plugin hook",
            };
        }
        if (hookResult?.requireApproval) {
            const approval = hookResult.requireApproval;
            const safeOnResolution = (resolution) => {
                const onResolution = approval.onResolution;
                if (typeof onResolution !== "function") {
                    return;
                }
                try {
                    void Promise.resolve(onResolution(resolution)).catch((err) => {
                        log.warn(`plugin onResolution callback failed: ${String(err)}`);
                    });
                }
                catch (err) {
                    log.warn(`plugin onResolution callback failed: ${String(err)}`);
                }
            };
            try {
                const requestResult = await (0, gateway_js_1.callGatewayTool)("plugin.approval.request", 
                // Buffer beyond the approval timeout so the gateway can clean up
                // and respond before the client-side RPC timeout fires.
                { timeoutMs: (approval.timeoutMs ?? 120000) + 10000 }, {
                    pluginId: approval.pluginId,
                    title: approval.title,
                    description: approval.description,
                    severity: approval.severity,
                    toolName,
                    toolCallId: args.toolCallId,
                    agentId: args.ctx?.agentId,
                    sessionKey: args.ctx?.sessionKey,
                    timeoutMs: approval.timeoutMs ?? 120000,
                    twoPhase: true,
                }, { expectFinal: false });
                const id = requestResult?.id;
                if (!id) {
                    safeOnResolution(types_js_1.PluginApprovalResolutions.CANCELLED);
                    return {
                        blocked: true,
                        reason: approval.description || "Plugin approval request failed",
                    };
                }
                const hasImmediateDecision = Object.prototype.hasOwnProperty.call(requestResult ?? {}, "decision");
                let decision;
                if (hasImmediateDecision) {
                    decision = requestResult?.decision;
                    if (decision === null) {
                        safeOnResolution(types_js_1.PluginApprovalResolutions.CANCELLED);
                        return {
                            blocked: true,
                            reason: "Plugin approval unavailable (no approval route)",
                        };
                    }
                }
                else {
                    // Wait for the decision, but abort early if the agent run is cancelled
                    // so the user isn't blocked for the full approval timeout.
                    const waitPromise = (0, gateway_js_1.callGatewayTool)("plugin.approval.waitDecision", 
                    // Buffer beyond the approval timeout so the gateway can clean up
                    // and respond before the client-side RPC timeout fires.
                    { timeoutMs: (approval.timeoutMs ?? 120000) + 10000 }, { id });
                    let waitResult;
                    if (args.signal) {
                        let onAbort;
                        const abortPromise = new Promise((_, reject) => {
                            if (args.signal.aborted) {
                                reject(args.signal.reason);
                                return;
                            }
                            onAbort = () => reject(args.signal.reason);
                            args.signal.addEventListener("abort", onAbort, { once: true });
                        });
                        try {
                            waitResult = await Promise.race([waitPromise, abortPromise]);
                        }
                        finally {
                            if (onAbort) {
                                args.signal.removeEventListener("abort", onAbort);
                            }
                        }
                    }
                    else {
                        waitResult = await waitPromise;
                    }
                    decision = waitResult?.decision;
                }
                const resolution = decision === types_js_1.PluginApprovalResolutions.ALLOW_ONCE ||
                    decision === types_js_1.PluginApprovalResolutions.ALLOW_ALWAYS ||
                    decision === types_js_1.PluginApprovalResolutions.DENY
                    ? decision
                    : types_js_1.PluginApprovalResolutions.TIMEOUT;
                safeOnResolution(resolution);
                if (decision === types_js_1.PluginApprovalResolutions.ALLOW_ONCE ||
                    decision === types_js_1.PluginApprovalResolutions.ALLOW_ALWAYS) {
                    return {
                        blocked: false,
                        params: mergeParamsWithApprovalOverrides(params, hookResult.params),
                    };
                }
                if (decision === types_js_1.PluginApprovalResolutions.DENY) {
                    return { blocked: true, reason: "Denied by user" };
                }
                const timeoutBehavior = approval.timeoutBehavior ?? "deny";
                if (timeoutBehavior === "allow") {
                    return {
                        blocked: false,
                        params: mergeParamsWithApprovalOverrides(params, hookResult.params),
                    };
                }
                return { blocked: true, reason: "Approval timed out" };
            }
            catch (err) {
                safeOnResolution(types_js_1.PluginApprovalResolutions.CANCELLED);
                if (isAbortSignalCancellation(err, args.signal)) {
                    log.warn(`plugin approval wait cancelled by run abort: ${String(err)}`);
                    return {
                        blocked: true,
                        reason: "Approval cancelled (run aborted)",
                    };
                }
                log.warn(`plugin approval gateway request failed, falling back to block: ${String(err)}`);
                return {
                    blocked: true,
                    reason: "Plugin approval required (gateway unavailable)",
                };
            }
        }
        if (hookResult?.params) {
            return {
                blocked: false,
                params: mergeParamsWithApprovalOverrides(params, hookResult.params),
            };
        }
    }
    catch (err) {
        const toolCallId = args.toolCallId ? ` toolCallId=${args.toolCallId}` : "";
        const cause = unwrapErrorCause(err);
        log.error(`before_tool_call hook failed: tool=${toolName}${toolCallId} error=${String(cause)}`);
        return {
            blocked: true,
            reason: BEFORE_TOOL_CALL_HOOK_FAILURE_REASON,
        };
    }
    return { blocked: false, params };
}
function wrapToolWithBeforeToolCallHook(tool, ctx) {
    const execute = tool.execute;
    if (!execute) {
        return tool;
    }
    const toolName = tool.name || "tool";
    const wrappedTool = {
        ...tool,
        execute: async (toolCallId, params, signal, onUpdate) => {
            const outcome = await runBeforeToolCallHook({
                toolName,
                params,
                toolCallId,
                ctx,
                signal,
            });
            if (outcome.blocked) {
                throw new Error(outcome.reason);
            }
            if (toolCallId) {
                const adjustedParamsKey = buildAdjustedParamsKey({ runId: ctx?.runId, toolCallId });
                adjustedParamsByToolCallId.set(adjustedParamsKey, outcome.params);
                if (adjustedParamsByToolCallId.size > MAX_TRACKED_ADJUSTED_PARAMS) {
                    const oldest = adjustedParamsByToolCallId.keys().next().value;
                    if (oldest) {
                        adjustedParamsByToolCallId.delete(oldest);
                    }
                }
            }
            const normalizedToolName = (0, tool_policy_js_1.normalizeToolName)(toolName || "tool");
            try {
                const result = await execute(toolCallId, outcome.params, signal, onUpdate);
                await recordLoopOutcome({
                    ctx,
                    toolName: normalizedToolName,
                    toolParams: outcome.params,
                    toolCallId,
                    result,
                });
                return result;
            }
            catch (err) {
                await recordLoopOutcome({
                    ctx,
                    toolName: normalizedToolName,
                    toolParams: outcome.params,
                    toolCallId,
                    error: err,
                });
                throw err;
            }
        },
    };
    (0, tools_js_1.copyPluginToolMeta)(tool, wrappedTool);
    (0, channel_tools_js_1.copyChannelAgentToolMeta)(tool, wrappedTool);
    Object.defineProperty(wrappedTool, BEFORE_TOOL_CALL_WRAPPED, {
        value: true,
        enumerable: true,
    });
    return wrappedTool;
}
function isToolWrappedWithBeforeToolCallHook(tool) {
    const taggedTool = tool;
    return taggedTool[BEFORE_TOOL_CALL_WRAPPED] === true;
}
function consumeAdjustedParamsForToolCall(toolCallId, runId) {
    const adjustedParamsKey = buildAdjustedParamsKey({ runId, toolCallId });
    const params = adjustedParamsByToolCallId.get(adjustedParamsKey);
    adjustedParamsByToolCallId.delete(adjustedParamsKey);
    return params;
}
exports.__testing = {
    BEFORE_TOOL_CALL_WRAPPED,
    buildAdjustedParamsKey,
    adjustedParamsByToolCallId,
    runBeforeToolCallHook,
    mergeParamsWithApprovalOverrides,
    isPlainObject: utils_js_1.isPlainObject,
};
