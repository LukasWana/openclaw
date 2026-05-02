"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.sanitizeSystemRunParamsForForwarding = sanitizeSystemRunParamsForForwarding;
const system_run_approval_context_js_1 = require("../infra/system-run-approval-context.js");
const system_run_command_js_1 = require("../infra/system-run-command.js");
const record_coerce_js_1 = require("../shared/record-coerce.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const node_invoke_system_run_approval_errors_js_1 = require("./node-invoke-system-run-approval-errors.js");
const node_invoke_system_run_approval_match_js_1 = require("./node-invoke-system-run-approval-match.js");
function normalizeApprovalDecision(value) {
    const s = (0, string_coerce_js_1.normalizeNullableString)(value);
    return s === "allow-once" || s === "allow-always" ? s : null;
}
function clientHasApprovals(client) {
    const scopes = Array.isArray(client?.connect?.scopes) ? client?.connect?.scopes : [];
    return scopes.includes("operator.admin") || scopes.includes("operator.approvals");
}
function pickSystemRunParams(raw) {
    // Defensive allowlist: only forward fields that the node-host `system.run` handler understands.
    // This prevents future internal control fields from being smuggled through the gateway.
    const next = {};
    for (const key of [
        "command",
        "rawCommand",
        "systemRunPlan",
        "cwd",
        "env",
        "timeoutMs",
        "needsScreenRecording",
        "agentId",
        "sessionKey",
        "runId",
        "suppressNotifyOnExit",
    ]) {
        if (key in raw) {
            next[key] = raw[key];
        }
    }
    return next;
}
/**
 * Gate `system.run` approval flags (`approved`, `approvalDecision`) behind a real
 * `exec.approval.*` record. This prevents users with only `operator.write` from
 * bypassing node-host approvals by injecting control fields into `node.invoke`.
 */
function sanitizeSystemRunParamsForForwarding(opts) {
    const obj = (0, record_coerce_js_1.asNullableRecord)(opts.rawParams);
    if (!obj) {
        return { ok: true, params: opts.rawParams };
    }
    const p = obj;
    const approved = p.approved === true;
    const requestedDecision = normalizeApprovalDecision(p.approvalDecision);
    const wantsApprovalOverride = approved || requestedDecision !== null;
    // Always strip control fields from user input. If the override is allowed,
    // we re-add trusted fields based on the gateway approval record.
    const next = pickSystemRunParams(obj);
    if (!wantsApprovalOverride) {
        const cmdTextResolution = (0, system_run_command_js_1.resolveSystemRunCommandRequest)({
            command: p.command,
            rawCommand: p.rawCommand,
        });
        if (!cmdTextResolution.ok) {
            return {
                ok: false,
                message: cmdTextResolution.message,
                details: cmdTextResolution.details,
            };
        }
        return { ok: true, params: next };
    }
    const runId = (0, string_coerce_js_1.normalizeNullableString)(p.runId);
    if (!runId) {
        return (0, node_invoke_system_run_approval_errors_js_1.systemRunApprovalGuardError)({
            code: "MISSING_RUN_ID",
            message: "approval override requires params.runId",
        });
    }
    const manager = opts.execApprovalManager;
    if (!manager) {
        return (0, node_invoke_system_run_approval_errors_js_1.systemRunApprovalGuardError)({
            code: "APPROVALS_UNAVAILABLE",
            message: "exec approvals unavailable",
        });
    }
    const snapshot = manager.getSnapshot(runId);
    if (!snapshot) {
        return (0, node_invoke_system_run_approval_errors_js_1.systemRunApprovalGuardError)({
            code: "UNKNOWN_APPROVAL_ID",
            message: "unknown or expired approval id",
            details: { runId },
        });
    }
    const nowMs = typeof opts.nowMs === "number" ? opts.nowMs : Date.now();
    if (nowMs > snapshot.expiresAtMs) {
        return (0, node_invoke_system_run_approval_errors_js_1.systemRunApprovalGuardError)({
            code: "APPROVAL_EXPIRED",
            message: "approval expired",
            details: { runId },
        });
    }
    const targetNodeId = (0, string_coerce_js_1.normalizeNullableString)(opts.nodeId);
    if (!targetNodeId) {
        return (0, node_invoke_system_run_approval_errors_js_1.systemRunApprovalGuardError)({
            code: "MISSING_NODE_ID",
            message: "node.invoke requires nodeId",
            details: { runId },
        });
    }
    const approvalNodeId = (0, string_coerce_js_1.normalizeNullableString)(snapshot.request.nodeId);
    if (!approvalNodeId) {
        return (0, node_invoke_system_run_approval_errors_js_1.systemRunApprovalGuardError)({
            code: "APPROVAL_NODE_BINDING_MISSING",
            message: "approval id missing node binding",
            details: { runId },
        });
    }
    if (approvalNodeId !== targetNodeId) {
        return (0, node_invoke_system_run_approval_errors_js_1.systemRunApprovalGuardError)({
            code: "APPROVAL_NODE_MISMATCH",
            message: "approval id not valid for this node",
            details: { runId },
        });
    }
    // Prefer binding by device identity (stable across reconnects / per-call clients like callGateway()).
    // Fallback to connId only when device identity is not available.
    const snapshotDeviceId = snapshot.requestedByDeviceId ?? null;
    const clientDeviceId = opts.client?.connect?.device?.id ?? null;
    if (snapshotDeviceId) {
        if (snapshotDeviceId !== clientDeviceId) {
            return (0, node_invoke_system_run_approval_errors_js_1.systemRunApprovalGuardError)({
                code: "APPROVAL_DEVICE_MISMATCH",
                message: "approval id not valid for this device",
                details: { runId },
            });
        }
    }
    else if (snapshot.requestedByConnId &&
        snapshot.requestedByConnId !== (opts.client?.connId ?? null)) {
        return (0, node_invoke_system_run_approval_errors_js_1.systemRunApprovalGuardError)({
            code: "APPROVAL_CLIENT_MISMATCH",
            message: "approval id not valid for this client",
            details: { runId },
        });
    }
    const runtimeContext = (0, system_run_approval_context_js_1.resolveSystemRunApprovalRuntimeContext)({
        plan: snapshot.request.systemRunPlan ?? null,
        command: p.command,
        rawCommand: p.rawCommand,
        cwd: p.cwd,
        agentId: p.agentId,
        sessionKey: p.sessionKey,
    });
    if (!runtimeContext.ok) {
        return {
            ok: false,
            message: runtimeContext.message,
            details: runtimeContext.details,
        };
    }
    if (runtimeContext.plan) {
        next.command = [...runtimeContext.plan.argv];
        next.systemRunPlan = runtimeContext.plan;
        if (runtimeContext.commandText) {
            next.rawCommand = runtimeContext.commandText;
        }
        else {
            delete next.rawCommand;
        }
        if (runtimeContext.cwd) {
            next.cwd = runtimeContext.cwd;
        }
        else {
            delete next.cwd;
        }
        if (runtimeContext.agentId) {
            next.agentId = runtimeContext.agentId;
        }
        else {
            delete next.agentId;
        }
        if (runtimeContext.sessionKey) {
            next.sessionKey = runtimeContext.sessionKey;
        }
        else {
            delete next.sessionKey;
        }
    }
    const approvalMatch = (0, node_invoke_system_run_approval_match_js_1.evaluateSystemRunApprovalMatch)({
        argv: runtimeContext.argv,
        request: snapshot.request,
        binding: {
            cwd: runtimeContext.cwd,
            agentId: runtimeContext.agentId,
            sessionKey: runtimeContext.sessionKey,
            env: p.env,
        },
    });
    if (!approvalMatch.ok) {
        return (0, node_invoke_system_run_approval_match_js_1.toSystemRunApprovalMismatchError)({ runId, match: approvalMatch });
    }
    // Normal path: enforce the decision recorded by the gateway.
    if (snapshot.decision === "allow-once") {
        if (typeof manager.consumeAllowOnce !== "function" || !manager.consumeAllowOnce(runId)) {
            return (0, node_invoke_system_run_approval_errors_js_1.systemRunApprovalRequired)(runId);
        }
        next.approved = true;
        next.approvalDecision = "allow-once";
        return { ok: true, params: next };
    }
    if (snapshot.decision === "allow-always") {
        next.approved = true;
        next.approvalDecision = "allow-always";
        return { ok: true, params: next };
    }
    // If the approval request timed out (decision=null), allow askFallback-driven
    // "allow-once" ONLY for clients that are allowed to use exec approvals.
    const timedOut = snapshot.resolvedAtMs !== undefined &&
        snapshot.decision === undefined &&
        snapshot.resolvedBy === null;
    if (timedOut &&
        approved &&
        requestedDecision === "allow-once" &&
        clientHasApprovals(opts.client)) {
        next.approved = true;
        next.approvalDecision = "allow-once";
        return { ok: true, params: next };
    }
    return (0, node_invoke_system_run_approval_errors_js_1.systemRunApprovalRequired)(runId);
}
