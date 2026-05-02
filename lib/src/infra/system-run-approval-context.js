"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.parsePreparedSystemRunPayload = parsePreparedSystemRunPayload;
exports.resolveSystemRunApprovalRequestContext = resolveSystemRunApprovalRequestContext;
exports.resolveSystemRunApprovalRuntimeContext = resolveSystemRunApprovalRuntimeContext;
const system_run_approval_binding_js_1 = require("./system-run-approval-binding.js");
const system_run_command_js_1 = require("./system-run-command.js");
const system_run_normalize_js_1 = require("./system-run-normalize.js");
function normalizeCommandText(value) {
    return typeof value === "string" ? value : "";
}
function normalizeCommandPreview(value, authoritative) {
    const preview = (0, system_run_normalize_js_1.normalizeNonEmptyString)(value);
    if (!preview || preview === authoritative) {
        return null;
    }
    return preview;
}
function parsePreparedSystemRunPayload(payload) {
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
        return null;
    }
    const raw = payload;
    const plan = (0, system_run_approval_binding_js_1.normalizeSystemRunApprovalPlan)(raw.plan);
    if (plan) {
        return { plan };
    }
    if (!raw.plan || typeof raw.plan !== "object" || Array.isArray(raw.plan)) {
        return null;
    }
    const legacyPlan = raw.plan;
    const argv = (0, system_run_normalize_js_1.normalizeStringArray)(legacyPlan.argv);
    const commandText = (0, system_run_normalize_js_1.normalizeNonEmptyString)(legacyPlan.rawCommand) ??
        (0, system_run_normalize_js_1.normalizeNonEmptyString)(raw.commandText) ??
        (0, system_run_normalize_js_1.normalizeNonEmptyString)(raw.cmdText);
    if (argv.length === 0 || !commandText) {
        return null;
    }
    return {
        plan: {
            argv,
            cwd: (0, system_run_normalize_js_1.normalizeNonEmptyString)(legacyPlan.cwd),
            commandText,
            commandPreview: (0, system_run_normalize_js_1.normalizeNonEmptyString)(legacyPlan.commandPreview),
            agentId: (0, system_run_normalize_js_1.normalizeNonEmptyString)(legacyPlan.agentId),
            sessionKey: (0, system_run_normalize_js_1.normalizeNonEmptyString)(legacyPlan.sessionKey),
        },
    };
}
function resolveSystemRunApprovalRequestContext(params) {
    const host = (0, system_run_normalize_js_1.normalizeNonEmptyString)(params.host) ?? "";
    const normalizedPlan = host === "node" ? (0, system_run_approval_binding_js_1.normalizeSystemRunApprovalPlan)(params.systemRunPlan) : null;
    const fallbackArgv = (0, system_run_normalize_js_1.normalizeStringArray)(params.commandArgv);
    const fallbackCommand = normalizeCommandText(params.command);
    const commandText = normalizedPlan
        ? normalizedPlan.commandText || (0, system_run_command_js_1.formatExecCommand)(normalizedPlan.argv)
        : fallbackCommand;
    const commandPreview = normalizedPlan
        ? normalizeCommandPreview(normalizedPlan.commandPreview ?? fallbackCommand, commandText)
        : null;
    const plan = normalizedPlan ? { ...normalizedPlan, commandPreview } : null;
    return {
        plan,
        commandArgv: plan?.argv ?? (fallbackArgv.length > 0 ? fallbackArgv : undefined),
        commandText,
        commandPreview,
        cwd: plan?.cwd ?? (0, system_run_normalize_js_1.normalizeNonEmptyString)(params.cwd),
        agentId: plan?.agentId ?? (0, system_run_normalize_js_1.normalizeNonEmptyString)(params.agentId),
        sessionKey: plan?.sessionKey ?? (0, system_run_normalize_js_1.normalizeNonEmptyString)(params.sessionKey),
    };
}
function resolveSystemRunApprovalRuntimeContext(params) {
    const normalizedPlan = (0, system_run_approval_binding_js_1.normalizeSystemRunApprovalPlan)(params.plan ?? null);
    if (normalizedPlan) {
        return {
            ok: true,
            plan: normalizedPlan,
            argv: [...normalizedPlan.argv],
            cwd: normalizedPlan.cwd,
            agentId: normalizedPlan.agentId,
            sessionKey: normalizedPlan.sessionKey,
            commandText: normalizedPlan.commandText,
        };
    }
    const command = (0, system_run_command_js_1.resolveSystemRunCommandRequest)({
        command: params.command,
        rawCommand: params.rawCommand,
    });
    if (!command.ok) {
        return { ok: false, message: command.message, details: command.details };
    }
    return {
        ok: true,
        plan: null,
        argv: command.argv,
        cwd: (0, system_run_normalize_js_1.normalizeNonEmptyString)(params.cwd),
        agentId: (0, system_run_normalize_js_1.normalizeNonEmptyString)(params.agentId),
        sessionKey: (0, system_run_normalize_js_1.normalizeNonEmptyString)(params.sessionKey),
        commandText: command.commandText,
    };
}
