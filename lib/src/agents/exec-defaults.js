"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.canExecRequestNode = canExecRequestNode;
exports.resolveExecDefaults = resolveExecDefaults;
const exec_approvals_js_1 = require("../infra/exec-approvals.js");
const agent_scope_js_1 = require("./agent-scope.js");
const bash_tools_exec_runtime_js_1 = require("./bash-tools.exec-runtime.js");
const runtime_status_js_1 = require("./sandbox/runtime-status.js");
function resolveExecConfigState(params) {
    const cfg = params.cfg ?? {};
    const resolvedAgentId = params.agentId ??
        (0, agent_scope_js_1.resolveSessionAgentId)({
            sessionKey: params.sessionKey,
            config: cfg,
        });
    const globalExec = cfg.tools?.exec;
    const agentExec = resolvedAgentId
        ? (0, agent_scope_js_1.resolveAgentConfig)(cfg, resolvedAgentId)?.tools?.exec
        : undefined;
    const host = params.sessionEntry?.execHost ??
        agentExec?.host ??
        globalExec?.host ??
        "auto";
    return {
        cfg,
        host,
        agentExec,
        globalExec,
    };
}
function resolveExecSandboxAvailability(params) {
    return (params.sandboxAvailable ??
        (params.sessionKey
            ? (0, runtime_status_js_1.resolveSandboxRuntimeStatus)({
                cfg: params.cfg,
                sessionKey: params.sessionKey,
            }).sandboxed
            : false));
}
function canExecRequestNode(params) {
    const { cfg, host } = resolveExecConfigState(params);
    return (0, bash_tools_exec_runtime_js_1.isRequestedExecTargetAllowed)({
        configuredTarget: host,
        requestedTarget: "node",
        sandboxAvailable: resolveExecSandboxAvailability({
            cfg,
            sessionKey: params.sessionKey,
            sandboxAvailable: params.sandboxAvailable,
        }),
    });
}
function resolveExecDefaults(params) {
    const { cfg, host, agentExec, globalExec } = resolveExecConfigState(params);
    const sandboxAvailable = resolveExecSandboxAvailability({
        cfg,
        sessionKey: params.sessionKey,
        sandboxAvailable: params.sandboxAvailable,
    });
    const resolved = (0, bash_tools_exec_runtime_js_1.resolveExecTarget)({
        configuredTarget: host,
        elevatedRequested: false,
        sandboxAvailable,
    });
    const approvalDefaults = (0, exec_approvals_js_1.loadExecApprovals)().defaults;
    const defaultSecurity = resolved.effectiveHost === "sandbox" ? "deny" : "full";
    return {
        host,
        effectiveHost: resolved.effectiveHost,
        security: params.sessionEntry?.execSecurity ??
            agentExec?.security ??
            globalExec?.security ??
            approvalDefaults?.security ??
            defaultSecurity,
        ask: params.sessionEntry?.execAsk ??
            agentExec?.ask ??
            globalExec?.ask ??
            approvalDefaults?.ask ??
            "off",
        node: params.sessionEntry?.execNode ?? agentExec?.node ?? globalExec?.node,
        canRequestNode: (0, bash_tools_exec_runtime_js_1.isRequestedExecTargetAllowed)({
            configuredTarget: host,
            requestedTarget: "node",
            sandboxAvailable,
        }),
    };
}
