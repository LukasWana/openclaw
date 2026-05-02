"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CLIENT_TOOL_NAME_CONFLICT_PREFIX = void 0;
exports.findClientToolNameConflicts = findClientToolNameConflicts;
exports.createClientToolNameConflictError = createClientToolNameConflictError;
exports.isClientToolNameConflictError = isClientToolNameConflictError;
exports.toToolDefinitions = toToolDefinitions;
exports.toClientToolDefinitions = toClientToolDefinitions;
const logger_js_1 = require("../logger.js");
const redact_js_1 = require("../logging/redact.js");
const utils_js_1 = require("../utils.js");
const console_sanitize_js_1 = require("./console-sanitize.js");
const pi_tools_before_tool_call_js_1 = require("./pi-tools.before-tool-call.js");
const tool_policy_js_1 = require("./tool-policy.js");
const common_js_1 = require("./tools/common.js");
const TOOL_ERROR_PARAM_PREVIEW_MAX_CHARS = 600;
function isAbortSignal(value) {
    return typeof value === "object" && value !== null && "aborted" in value;
}
function isLegacyToolExecuteArgs(args) {
    const third = args[2];
    const fifth = args[4];
    if (typeof third === "function") {
        return true;
    }
    return isAbortSignal(fifth);
}
function describeToolExecutionError(err) {
    if (err instanceof Error) {
        const message = err.message?.trim() ? err.message : String(err);
        return { message, stack: err.stack };
    }
    return { message: String(err) };
}
function serializeToolParams(value) {
    if (value === undefined) {
        return "<undefined>";
    }
    if (typeof value === "string") {
        return value;
    }
    if (value === null ||
        typeof value === "number" ||
        typeof value === "boolean" ||
        typeof value === "bigint") {
        return String(value);
    }
    try {
        const serialized = JSON.stringify(value);
        if (typeof serialized === "string") {
            return serialized;
        }
    }
    catch {
        // Fall through to String(value).
    }
    if (typeof value === "function") {
        return value.name ? `[Function ${value.name}]` : "[Function anonymous]";
    }
    if (typeof value === "symbol") {
        return value.description ? `Symbol(${value.description})` : "Symbol()";
    }
    return Object.prototype.toString.call(value);
}
function formatToolParamPreview(label, value) {
    const serialized = serializeToolParams(value);
    const redacted = (0, redact_js_1.redactToolDetail)(serialized);
    const preview = (0, console_sanitize_js_1.sanitizeForConsole)(redacted, TOOL_ERROR_PARAM_PREVIEW_MAX_CHARS) ?? "<empty>";
    return `${label}=${preview}`;
}
function describeToolFailureInputs(params) {
    const parts = [formatToolParamPreview("raw_params", params.rawParams)];
    const rawSerialized = serializeToolParams(params.rawParams);
    const effectiveSerialized = serializeToolParams(params.effectiveParams);
    if (effectiveSerialized !== rawSerialized) {
        parts.push(formatToolParamPreview("effective_params", params.effectiveParams));
    }
    return parts.join(" ");
}
function normalizeToolExecutionResult(params) {
    const { toolName, result } = params;
    if (result && typeof result === "object") {
        const record = result;
        if (Array.isArray(record.content)) {
            return result;
        }
        (0, logger_js_1.logDebug)(`tools: ${toolName} returned non-standard result (missing content[]); coercing`);
        const details = "details" in record ? record.details : record;
        const safeDetails = details ?? { status: "ok", tool: toolName };
        return (0, common_js_1.payloadTextResult)(safeDetails);
    }
    const safeDetails = result ?? { status: "ok", tool: toolName };
    return (0, common_js_1.payloadTextResult)(safeDetails);
}
function buildToolExecutionErrorResult(params) {
    return (0, common_js_1.jsonResult)({
        status: "error",
        tool: params.toolName,
        error: params.message,
    });
}
function splitToolExecuteArgs(args) {
    if (isLegacyToolExecuteArgs(args)) {
        const [toolCallId, params, onUpdate, _ctx, signal] = args;
        return {
            toolCallId,
            params,
            onUpdate,
            signal,
        };
    }
    const [toolCallId, params, signal, onUpdate] = args;
    return {
        toolCallId,
        params,
        onUpdate,
        signal,
    };
}
exports.CLIENT_TOOL_NAME_CONFLICT_PREFIX = "client tool name conflict:";
function findClientToolNameConflicts(params) {
    const existingNormalized = new Set();
    for (const name of params.existingToolNames ?? []) {
        const trimmed = name.trim();
        if (trimmed) {
            existingNormalized.add((0, tool_policy_js_1.normalizeToolName)(trimmed));
        }
    }
    const conflicts = new Set();
    const seenClientNames = new Map();
    for (const tool of params.tools) {
        const rawName = (tool.function?.name ?? "").trim();
        if (!rawName) {
            continue;
        }
        const normalizedName = (0, tool_policy_js_1.normalizeToolName)(rawName);
        if (existingNormalized.has(normalizedName)) {
            conflicts.add(rawName);
        }
        const priorClientName = seenClientNames.get(normalizedName);
        if (priorClientName) {
            conflicts.add(priorClientName);
            conflicts.add(rawName);
            continue;
        }
        seenClientNames.set(normalizedName, rawName);
    }
    return Array.from(conflicts);
}
function createClientToolNameConflictError(conflicts) {
    return new Error(`${exports.CLIENT_TOOL_NAME_CONFLICT_PREFIX} ${conflicts.join(", ")}`);
}
function isClientToolNameConflictError(err) {
    return err instanceof Error && err.message.startsWith(exports.CLIENT_TOOL_NAME_CONFLICT_PREFIX);
}
function toToolDefinitions(tools) {
    return tools.map((tool) => {
        const name = tool.name || "tool";
        const normalizedName = (0, tool_policy_js_1.normalizeToolName)(name);
        const beforeHookWrapped = (0, pi_tools_before_tool_call_js_1.isToolWrappedWithBeforeToolCallHook)(tool);
        return {
            name,
            label: tool.label ?? name,
            description: tool.description ?? "",
            parameters: tool.parameters,
            execute: async (...args) => {
                const { toolCallId, params, onUpdate, signal } = splitToolExecuteArgs(args);
                let executeParams = params;
                try {
                    if (!beforeHookWrapped) {
                        const hookOutcome = await (0, pi_tools_before_tool_call_js_1.runBeforeToolCallHook)({
                            toolName: name,
                            params,
                            toolCallId,
                        });
                        if (hookOutcome.blocked) {
                            throw new Error(hookOutcome.reason);
                        }
                        executeParams = hookOutcome.params;
                    }
                    const rawResult = await tool.execute(toolCallId, executeParams, signal, onUpdate);
                    const result = normalizeToolExecutionResult({
                        toolName: normalizedName,
                        result: rawResult,
                    });
                    return result;
                }
                catch (err) {
                    if (signal?.aborted) {
                        throw err;
                    }
                    const name = err && typeof err === "object" && "name" in err
                        ? String(err.name)
                        : "";
                    if (name === "AbortError") {
                        throw err;
                    }
                    const described = describeToolExecutionError(err);
                    if (described.stack && described.stack !== described.message) {
                        (0, logger_js_1.logDebug)(`tools: ${normalizedName} failed stack:\n${described.stack}`);
                    }
                    const inputPreview = describeToolFailureInputs({
                        rawParams: params,
                        effectiveParams: executeParams,
                    });
                    (0, logger_js_1.logError)(`[tools] ${normalizedName} failed: ${described.message} ${inputPreview}`);
                    return buildToolExecutionErrorResult({
                        toolName: normalizedName,
                        message: described.message,
                    });
                }
            },
        };
    });
}
/**
 * Coerce tool-call params into a plain object.
 *
 * Some providers (e.g. Gemini) stream tool-call arguments as incremental
 * string deltas.  By the time the framework invokes the tool's `execute`
 * callback the accumulated value may still be a JSON **string** rather than
 * a parsed object.  `isPlainObject()` returns `false` for strings, which
 * caused the params to be silently replaced with `{}`.
 *
 * This helper tries `JSON.parse` when the value is a string and falls back
 * to an empty object only when parsing genuinely fails.
 */
function coerceParamsRecord(value) {
    if ((0, utils_js_1.isPlainObject)(value)) {
        return value;
    }
    if (typeof value === "string") {
        const trimmed = value.trim();
        if (trimmed.length > 0) {
            try {
                const parsed = JSON.parse(trimmed);
                if ((0, utils_js_1.isPlainObject)(parsed)) {
                    return parsed;
                }
            }
            catch {
                // not valid JSON – fall through to empty object
            }
        }
    }
    return {};
}
// Convert client tools (OpenResponses hosted tools) to ToolDefinition format
// These tools are intercepted to return a "pending" result instead of executing
function toClientToolDefinitions(tools, onClientToolCall, hookContext) {
    return tools.map((tool) => {
        const func = tool.function;
        return {
            name: func.name,
            label: func.name,
            description: func.description ?? "",
            parameters: func.parameters,
            execute: async (...args) => {
                const { toolCallId, params } = splitToolExecuteArgs(args);
                const outcome = await (0, pi_tools_before_tool_call_js_1.runBeforeToolCallHook)({
                    toolName: func.name,
                    params,
                    toolCallId,
                    ctx: hookContext,
                });
                if (outcome.blocked) {
                    throw new Error(outcome.reason);
                }
                const adjustedParams = outcome.params;
                const paramsRecord = coerceParamsRecord(adjustedParams);
                // Notify handler that a client tool was called
                if (onClientToolCall) {
                    onClientToolCall(func.name, paramsRecord);
                }
                // Return a pending result - the client will execute this tool
                return (0, common_js_1.jsonResult)({
                    status: "pending",
                    tool: func.name,
                    message: "Tool execution delegated to client",
                });
            },
        };
    });
}
