"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.registerExecApprovalRequest = registerExecApprovalRequest;
exports.waitForExecApprovalDecision = waitForExecApprovalDecision;
exports.resolveRegisteredExecApprovalDecision = resolveRegisteredExecApprovalDecision;
exports.requestExecApprovalDecision = requestExecApprovalDecision;
exports.buildExecApprovalRequesterContext = buildExecApprovalRequesterContext;
exports.buildExecApprovalTurnSourceContext = buildExecApprovalTurnSourceContext;
exports.requestExecApprovalDecisionForHost = requestExecApprovalDecisionForHost;
exports.registerExecApprovalRequestForHost = registerExecApprovalRequestForHost;
exports.registerExecApprovalRequestForHostOrThrow = registerExecApprovalRequestForHostOrThrow;
const string_coerce_js_1 = require("../shared/string-coerce.js");
const bash_tools_exec_runtime_js_1 = require("./bash-tools.exec-runtime.js");
const gateway_js_1 = require("./tools/gateway.js");
function buildExecApprovalRequestToolParams(params) {
    return {
        id: params.id,
        ...(params.command ? { command: params.command } : {}),
        ...(params.commandArgv ? { commandArgv: params.commandArgv } : {}),
        systemRunPlan: params.systemRunPlan,
        env: params.env,
        cwd: params.cwd,
        nodeId: params.nodeId,
        host: params.host,
        security: params.security,
        ask: params.ask,
        agentId: params.agentId,
        resolvedPath: params.resolvedPath,
        sessionKey: params.sessionKey,
        turnSourceChannel: params.turnSourceChannel,
        turnSourceTo: params.turnSourceTo,
        turnSourceAccountId: params.turnSourceAccountId,
        turnSourceThreadId: params.turnSourceThreadId,
        timeoutMs: bash_tools_exec_runtime_js_1.DEFAULT_APPROVAL_TIMEOUT_MS,
        twoPhase: true,
    };
}
function parseDecision(value) {
    if (!value || typeof value !== "object") {
        return { present: false, value: null };
    }
    // Distinguish "field missing" from "field present but null/invalid".
    // Registration responses intentionally omit `decision`; decision waits can include it.
    if (!Object.hasOwn(value, "decision")) {
        return { present: false, value: null };
    }
    const decision = value.decision;
    return { present: true, value: typeof decision === "string" ? decision : null };
}
function parseString(value) {
    return typeof value === "string" && value.trim().length > 0 ? value.trim() : undefined;
}
function parseExpiresAtMs(value) {
    return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}
async function registerExecApprovalRequest(params) {
    // Two-phase registration is critical: the ID must be registered server-side
    // before exec returns `approval-pending`, otherwise `/approve` can race and orphan.
    const registrationResult = await (0, gateway_js_1.callGatewayTool)("exec.approval.request", { timeoutMs: bash_tools_exec_runtime_js_1.DEFAULT_APPROVAL_REQUEST_TIMEOUT_MS }, buildExecApprovalRequestToolParams(params), { expectFinal: false });
    const decision = parseDecision(registrationResult);
    const id = parseString(registrationResult?.id) ?? params.id;
    const expiresAtMs = parseExpiresAtMs(registrationResult?.expiresAtMs) ?? Date.now() + bash_tools_exec_runtime_js_1.DEFAULT_APPROVAL_TIMEOUT_MS;
    if (decision.present) {
        return { id, expiresAtMs, finalDecision: decision.value };
    }
    return { id, expiresAtMs };
}
async function waitForExecApprovalDecision(id) {
    try {
        const decisionResult = await (0, gateway_js_1.callGatewayTool)("exec.approval.waitDecision", { timeoutMs: bash_tools_exec_runtime_js_1.DEFAULT_APPROVAL_REQUEST_TIMEOUT_MS }, { id });
        return parseDecision(decisionResult).value;
    }
    catch (err) {
        // Timeout/cleanup path: treat missing/expired as no decision so askFallback applies.
        const message = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(String(err));
        if (message.includes("approval expired or not found")) {
            return null;
        }
        throw err;
    }
}
async function resolveRegisteredExecApprovalDecision(params) {
    if (params.preResolvedDecision !== undefined) {
        return params.preResolvedDecision ?? null;
    }
    return await waitForExecApprovalDecision(params.approvalId);
}
async function requestExecApprovalDecision(params) {
    const registration = await registerExecApprovalRequest(params);
    if (Object.hasOwn(registration, "finalDecision")) {
        return registration.finalDecision ?? null;
    }
    return await waitForExecApprovalDecision(registration.id);
}
function buildExecApprovalRequesterContext(params) {
    return {
        agentId: params.agentId,
        sessionKey: params.sessionKey,
    };
}
function buildExecApprovalTurnSourceContext(params) {
    return {
        turnSourceChannel: params.turnSourceChannel,
        turnSourceTo: params.turnSourceTo,
        turnSourceAccountId: params.turnSourceAccountId,
        turnSourceThreadId: params.turnSourceThreadId,
    };
}
function buildHostApprovalDecisionParams(params) {
    return {
        id: params.approvalId,
        command: params.command,
        commandArgv: params.commandArgv,
        systemRunPlan: params.systemRunPlan,
        env: params.env,
        cwd: params.workdir,
        nodeId: params.nodeId,
        host: params.host,
        security: params.security,
        ask: params.ask,
        ...buildExecApprovalRequesterContext({
            agentId: params.agentId,
            sessionKey: params.sessionKey,
        }),
        resolvedPath: params.resolvedPath,
        ...buildExecApprovalTurnSourceContext(params),
    };
}
async function requestExecApprovalDecisionForHost(params) {
    return await requestExecApprovalDecision(buildHostApprovalDecisionParams(params));
}
async function registerExecApprovalRequestForHost(params) {
    return await registerExecApprovalRequest(buildHostApprovalDecisionParams(params));
}
async function registerExecApprovalRequestForHostOrThrow(params) {
    try {
        return await registerExecApprovalRequestForHost(params);
    }
    catch (err) {
        throw new Error(`Exec approval registration failed: ${String(err)}`, { cause: err });
    }
}
