"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.handleAcpStatusAction = handleAcpStatusAction;
exports.handleAcpSetModeAction = handleAcpSetModeAction;
exports.handleAcpSetAction = handleAcpSetAction;
exports.handleAcpCwdAction = handleAcpCwdAction;
exports.handleAcpPermissionsAction = handleAcpPermissionsAction;
exports.handleAcpTimeoutAction = handleAcpTimeoutAction;
exports.handleAcpModelAction = handleAcpModelAction;
exports.handleAcpResetOptionsAction = handleAcpResetOptionsAction;
const manager_js_1 = require("../../../acp/control-plane/manager.js");
const runtime_options_js_1 = require("../../../acp/control-plane/runtime-options.js");
const session_identifiers_js_1 = require("../../../acp/runtime/session-identifiers.js");
const string_coerce_js_1 = require("../../../shared/string-coerce.js");
const task_owner_access_js_1 = require("../../../tasks/task-owner-access.js");
const task_status_js_1 = require("../../../tasks/task-status.js");
const shared_js_1 = require("./shared.js");
const targets_js_1 = require("./targets.js");
async function resolveTargetSessionKeyOrStop(params) {
    const target = await (0, targets_js_1.resolveAcpTargetSessionKey)({
        commandParams: params.commandParams,
        token: params.token,
    });
    if (!target.ok) {
        return (0, shared_js_1.stopWithText)(`⚠️ ${target.error}`);
    }
    return target.sessionKey;
}
async function resolveOptionalSingleTargetOrStop(params) {
    const parsed = (0, shared_js_1.parseOptionalSingleTarget)(params.restTokens, params.usage);
    if (!parsed.ok) {
        return (0, shared_js_1.stopWithText)(`⚠️ ${parsed.error}`);
    }
    return await resolveTargetSessionKeyOrStop({
        commandParams: params.commandParams,
        token: parsed.sessionToken,
    });
}
async function resolveSingleTargetValueOrStop(params) {
    const parsed = (0, shared_js_1.parseSingleValueCommandInput)(params.restTokens, params.usage);
    if (!parsed.ok) {
        return (0, shared_js_1.stopWithText)(`⚠️ ${parsed.error}`);
    }
    const targetSessionKey = await resolveTargetSessionKeyOrStop({
        commandParams: params.commandParams,
        token: parsed.value.sessionToken,
    });
    if (typeof targetSessionKey !== "string") {
        return targetSessionKey;
    }
    return {
        targetSessionKey,
        value: parsed.value.value,
    };
}
async function withSingleTargetValue(params) {
    const resolved = await resolveSingleTargetValueOrStop({
        commandParams: params.commandParams,
        restTokens: params.restTokens,
        usage: params.usage,
    });
    if (!("targetSessionKey" in resolved)) {
        return resolved;
    }
    return await params.run(resolved);
}
async function handleAcpStatusAction(params, restTokens) {
    const targetSessionKey = await resolveOptionalSingleTargetOrStop({
        commandParams: params,
        restTokens,
        usage: shared_js_1.ACP_STATUS_USAGE,
    });
    if (typeof targetSessionKey !== "string") {
        return targetSessionKey;
    }
    return await (0, shared_js_1.withAcpCommandErrorBoundary)({
        run: async () => await (0, manager_js_1.getAcpSessionManager)().getSessionStatus({
            cfg: params.cfg,
            sessionKey: targetSessionKey,
        }),
        fallbackCode: "ACP_TURN_FAILED",
        fallbackMessage: "Could not read ACP session status.",
        onSuccess: (status) => {
            const linkedTask = (0, task_owner_access_js_1.findLatestTaskForRelatedSessionKeyForOwner)({
                relatedSessionKey: status.sessionKey,
                callerOwnerKey: params.sessionKey,
            });
            const sessionIdentifierLines = (0, session_identifiers_js_1.resolveAcpSessionIdentifierLinesFromIdentity)({
                backend: status.backend,
                identity: status.identity,
            });
            const taskProgress = (0, task_status_js_1.sanitizeTaskStatusText)(linkedTask?.progressSummary);
            const taskSummary = (0, task_status_js_1.sanitizeTaskStatusText)(linkedTask?.terminalSummary, {
                errorContext: true,
            });
            const taskError = (0, task_status_js_1.sanitizeTaskStatusText)(linkedTask?.error, { errorContext: true });
            const lastError = (0, task_status_js_1.sanitizeTaskStatusText)(status.lastError, { errorContext: true });
            const runtimeSummary = (0, task_status_js_1.sanitizeTaskStatusText)(status.runtimeStatus?.summary, {
                errorContext: true,
            });
            const runtimeDetails = (0, task_status_js_1.sanitizeTaskStatusText)(status.runtimeStatus?.details, {
                errorContext: true,
            });
            const lines = [
                "ACP status:",
                "-----",
                `session: ${status.sessionKey}`,
                `backend: ${status.backend}`,
                `agent: ${status.agent}`,
                ...sessionIdentifierLines,
                `sessionMode: ${status.mode}`,
                `state: ${status.state}`,
                ...(linkedTask
                    ? [
                        `taskId: ${linkedTask.taskId}`,
                        `taskStatus: ${linkedTask.status}`,
                        `delivery: ${linkedTask.deliveryStatus}`,
                        ...(taskProgress ? [`taskProgress: ${taskProgress}`] : []),
                        ...(taskSummary ? [`taskSummary: ${taskSummary}`] : []),
                        ...(taskError ? [`taskError: ${taskError}`] : []),
                        ...(typeof linkedTask.lastEventAt === "number"
                            ? [`taskUpdatedAt: ${new Date(linkedTask.lastEventAt).toISOString()}`]
                            : []),
                    ]
                    : []),
                `runtimeOptions: ${(0, shared_js_1.formatRuntimeOptionsText)(status.runtimeOptions)}`,
                `capabilities: ${(0, shared_js_1.formatAcpCapabilitiesText)(status.capabilities.controls)}`,
                `lastActivityAt: ${new Date(status.lastActivityAt).toISOString()}`,
                ...(lastError ? [`lastError: ${lastError}`] : []),
                ...(runtimeSummary ? [`runtime: ${runtimeSummary}`] : []),
                ...(runtimeDetails ? [`runtimeDetails: ${runtimeDetails}`] : []),
            ];
            return (0, shared_js_1.stopWithText)(lines.join("\n"));
        },
    });
}
async function handleAcpSetModeAction(params, restTokens) {
    return await withSingleTargetValue({
        commandParams: params,
        restTokens,
        usage: shared_js_1.ACP_SET_MODE_USAGE,
        run: async ({ targetSessionKey, value }) => await (0, shared_js_1.withAcpCommandErrorBoundary)({
            run: async () => {
                const runtimeMode = (0, runtime_options_js_1.validateRuntimeModeInput)(value);
                const options = await (0, manager_js_1.getAcpSessionManager)().setSessionRuntimeMode({
                    cfg: params.cfg,
                    sessionKey: targetSessionKey,
                    runtimeMode,
                });
                return {
                    runtimeMode,
                    options,
                };
            },
            fallbackCode: "ACP_TURN_FAILED",
            fallbackMessage: "Could not update ACP runtime mode.",
            onSuccess: ({ runtimeMode, options }) => (0, shared_js_1.stopWithText)(`✅ Updated ACP runtime mode for ${targetSessionKey}: ${runtimeMode}. Effective options: ${(0, shared_js_1.formatRuntimeOptionsText)(options)}`),
        }),
    });
}
async function handleAcpSetAction(params, restTokens) {
    const parsed = (0, shared_js_1.parseSetCommandInput)(restTokens);
    if (!parsed.ok) {
        return (0, shared_js_1.stopWithText)(`⚠️ ${parsed.error}`);
    }
    const target = await (0, targets_js_1.resolveAcpTargetSessionKey)({
        commandParams: params,
        token: parsed.value.sessionToken,
    });
    if (!target.ok) {
        return (0, shared_js_1.stopWithText)(`⚠️ ${target.error}`);
    }
    const key = parsed.value.key.trim();
    const value = parsed.value.value.trim();
    return await (0, shared_js_1.withAcpCommandErrorBoundary)({
        run: async () => {
            const lowerKey = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(key);
            if (lowerKey === "cwd") {
                const cwd = (0, runtime_options_js_1.validateRuntimeCwdInput)(value);
                const options = await (0, manager_js_1.getAcpSessionManager)().updateSessionRuntimeOptions({
                    cfg: params.cfg,
                    sessionKey: target.sessionKey,
                    patch: { cwd },
                });
                return {
                    text: `✅ Updated ACP cwd for ${target.sessionKey}: ${cwd}. Effective options: ${(0, shared_js_1.formatRuntimeOptionsText)(options)}`,
                };
            }
            const validated = (0, runtime_options_js_1.validateRuntimeConfigOptionInput)(key, value);
            const options = await (0, manager_js_1.getAcpSessionManager)().setSessionConfigOption({
                cfg: params.cfg,
                sessionKey: target.sessionKey,
                key: validated.key,
                value: validated.value,
            });
            return {
                text: `✅ Updated ACP config option for ${target.sessionKey}: ${validated.key}=${validated.value}. Effective options: ${(0, shared_js_1.formatRuntimeOptionsText)(options)}`,
            };
        },
        fallbackCode: "ACP_TURN_FAILED",
        fallbackMessage: "Could not update ACP config option.",
        onSuccess: ({ text }) => (0, shared_js_1.stopWithText)(text),
    });
}
async function handleAcpCwdAction(params, restTokens) {
    return await withSingleTargetValue({
        commandParams: params,
        restTokens,
        usage: shared_js_1.ACP_CWD_USAGE,
        run: async ({ targetSessionKey, value }) => await (0, shared_js_1.withAcpCommandErrorBoundary)({
            run: async () => {
                const cwd = (0, runtime_options_js_1.validateRuntimeCwdInput)(value);
                const options = await (0, manager_js_1.getAcpSessionManager)().updateSessionRuntimeOptions({
                    cfg: params.cfg,
                    sessionKey: targetSessionKey,
                    patch: { cwd },
                });
                return {
                    cwd,
                    options,
                };
            },
            fallbackCode: "ACP_TURN_FAILED",
            fallbackMessage: "Could not update ACP cwd.",
            onSuccess: ({ cwd, options }) => (0, shared_js_1.stopWithText)(`✅ Updated ACP cwd for ${targetSessionKey}: ${cwd}. Effective options: ${(0, shared_js_1.formatRuntimeOptionsText)(options)}`),
        }),
    });
}
async function handleAcpPermissionsAction(params, restTokens) {
    return await withSingleTargetValue({
        commandParams: params,
        restTokens,
        usage: shared_js_1.ACP_PERMISSIONS_USAGE,
        run: async ({ targetSessionKey, value }) => await (0, shared_js_1.withAcpCommandErrorBoundary)({
            run: async () => {
                const permissionProfile = (0, runtime_options_js_1.validateRuntimePermissionProfileInput)(value);
                const options = await (0, manager_js_1.getAcpSessionManager)().setSessionConfigOption({
                    cfg: params.cfg,
                    sessionKey: targetSessionKey,
                    key: "approval_policy",
                    value: permissionProfile,
                });
                return {
                    permissionProfile,
                    options,
                };
            },
            fallbackCode: "ACP_TURN_FAILED",
            fallbackMessage: "Could not update ACP permissions profile.",
            onSuccess: ({ permissionProfile, options }) => (0, shared_js_1.stopWithText)(`✅ Updated ACP permissions profile for ${targetSessionKey}: ${permissionProfile}. Effective options: ${(0, shared_js_1.formatRuntimeOptionsText)(options)}`),
        }),
    });
}
async function handleAcpTimeoutAction(params, restTokens) {
    return await withSingleTargetValue({
        commandParams: params,
        restTokens,
        usage: shared_js_1.ACP_TIMEOUT_USAGE,
        run: async ({ targetSessionKey, value }) => await (0, shared_js_1.withAcpCommandErrorBoundary)({
            run: async () => {
                const timeoutSeconds = (0, runtime_options_js_1.parseRuntimeTimeoutSecondsInput)(value);
                const options = await (0, manager_js_1.getAcpSessionManager)().setSessionConfigOption({
                    cfg: params.cfg,
                    sessionKey: targetSessionKey,
                    key: "timeout",
                    value: String(timeoutSeconds),
                });
                return {
                    timeoutSeconds,
                    options,
                };
            },
            fallbackCode: "ACP_TURN_FAILED",
            fallbackMessage: "Could not update ACP timeout.",
            onSuccess: ({ timeoutSeconds, options }) => (0, shared_js_1.stopWithText)(`✅ Updated ACP timeout for ${targetSessionKey}: ${timeoutSeconds}s. Effective options: ${(0, shared_js_1.formatRuntimeOptionsText)(options)}`),
        }),
    });
}
async function handleAcpModelAction(params, restTokens) {
    return await withSingleTargetValue({
        commandParams: params,
        restTokens,
        usage: shared_js_1.ACP_MODEL_USAGE,
        run: async ({ targetSessionKey, value }) => await (0, shared_js_1.withAcpCommandErrorBoundary)({
            run: async () => {
                const model = (0, runtime_options_js_1.validateRuntimeModelInput)(value);
                const options = await (0, manager_js_1.getAcpSessionManager)().setSessionConfigOption({
                    cfg: params.cfg,
                    sessionKey: targetSessionKey,
                    key: "model",
                    value: model,
                });
                return {
                    model,
                    options,
                };
            },
            fallbackCode: "ACP_TURN_FAILED",
            fallbackMessage: "Could not update ACP model.",
            onSuccess: ({ model, options }) => (0, shared_js_1.stopWithText)(`✅ Updated ACP model for ${targetSessionKey}: ${model}. Effective options: ${(0, shared_js_1.formatRuntimeOptionsText)(options)}`),
        }),
    });
}
async function handleAcpResetOptionsAction(params, restTokens) {
    const targetSessionKey = await resolveOptionalSingleTargetOrStop({
        commandParams: params,
        restTokens,
        usage: shared_js_1.ACP_RESET_OPTIONS_USAGE,
    });
    if (typeof targetSessionKey !== "string") {
        return targetSessionKey;
    }
    return await (0, shared_js_1.withAcpCommandErrorBoundary)({
        run: async () => await (0, manager_js_1.getAcpSessionManager)().resetSessionRuntimeOptions({
            cfg: params.cfg,
            sessionKey: targetSessionKey,
        }),
        fallbackCode: "ACP_TURN_FAILED",
        fallbackMessage: "Could not reset ACP runtime options.",
        onSuccess: () => (0, shared_js_1.stopWithText)(`✅ Reset ACP runtime options for ${targetSessionKey}.`),
    });
}
