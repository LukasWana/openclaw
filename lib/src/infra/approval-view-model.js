"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildPendingApprovalView = buildPendingApprovalView;
exports.buildResolvedApprovalView = buildResolvedApprovalView;
exports.buildExpiredApprovalView = buildExpiredApprovalView;
const exec_approval_command_display_js_1 = require("./exec-approval-command-display.js");
const exec_approval_reply_js_1 = require("./exec-approval-reply.js");
const exec_approvals_js_1 = require("./exec-approvals.js");
function buildExecMetadata(request) {
    const metadata = [];
    if (request.request.agentId) {
        metadata.push({ label: "Agent", value: request.request.agentId });
    }
    if (request.request.cwd) {
        metadata.push({ label: "CWD", value: request.request.cwd });
    }
    if (request.request.host) {
        metadata.push({ label: "Host", value: request.request.host });
    }
    if (Array.isArray(request.request.envKeys) && request.request.envKeys.length > 0) {
        metadata.push({ label: "Env Overrides", value: request.request.envKeys.join(", ") });
    }
    return metadata;
}
function buildPluginMetadata(request) {
    const metadata = [];
    const severity = request.request.severity ?? "warning";
    metadata.push({
        label: "Severity",
        value: severity === "critical" ? "Critical" : severity === "info" ? "Info" : "Warning",
    });
    if (request.request.toolName) {
        metadata.push({ label: "Tool", value: request.request.toolName });
    }
    if (request.request.pluginId) {
        metadata.push({ label: "Plugin", value: request.request.pluginId });
    }
    if (request.request.agentId) {
        metadata.push({ label: "Agent", value: request.request.agentId });
    }
    return metadata;
}
function buildExecViewBase(request, phase) {
    const { commandText, commandPreview } = (0, exec_approval_command_display_js_1.resolveExecApprovalCommandDisplay)(request.request);
    return {
        approvalId: request.id,
        approvalKind: "exec",
        phase,
        title: phase === "pending" ? "Exec Approval Required" : "Exec Approval",
        description: phase === "pending" ? "A command needs your approval." : null,
        metadata: buildExecMetadata(request),
        ask: request.request.ask ?? null,
        agentId: request.request.agentId ?? null,
        commandText,
        commandPreview,
        cwd: request.request.cwd ?? null,
        envKeys: request.request.envKeys ?? undefined,
        host: request.request.host ?? null,
        nodeId: request.request.nodeId ?? null,
        sessionKey: request.request.sessionKey ?? null,
    };
}
function buildPluginViewBase(request, phase) {
    return {
        approvalId: request.id,
        approvalKind: "plugin",
        phase,
        title: request.request.title,
        description: request.request.description ?? null,
        metadata: buildPluginMetadata(request),
        agentId: request.request.agentId ?? null,
        pluginId: request.request.pluginId ?? null,
        toolName: request.request.toolName ?? null,
        severity: request.request.severity ?? "warning",
    };
}
function buildPendingApprovalView(request) {
    if (request.id.startsWith("plugin:")) {
        const pluginRequest = request;
        return {
            ...buildPluginViewBase(pluginRequest, "pending"),
            actions: (0, exec_approval_reply_js_1.buildExecApprovalActionDescriptors)({
                approvalCommandId: pluginRequest.id,
            }),
            expiresAtMs: pluginRequest.expiresAtMs,
        };
    }
    const execRequest = request;
    return {
        ...buildExecViewBase(execRequest, "pending"),
        actions: (0, exec_approval_reply_js_1.buildExecApprovalActionDescriptors)({
            approvalCommandId: execRequest.id,
            ask: execRequest.request.ask,
            allowedDecisions: (0, exec_approvals_js_1.resolveExecApprovalRequestAllowedDecisions)(execRequest.request),
        }),
        expiresAtMs: execRequest.expiresAtMs,
    };
}
function buildResolvedApprovalView(request, resolved) {
    if (request.id.startsWith("plugin:")) {
        const pluginRequest = request;
        return {
            ...buildPluginViewBase(pluginRequest, "resolved"),
            decision: resolved.decision,
            resolvedBy: resolved.resolvedBy,
        };
    }
    const execRequest = request;
    return {
        ...buildExecViewBase(execRequest, "resolved"),
        decision: resolved.decision,
        resolvedBy: resolved.resolvedBy,
    };
}
function buildExpiredApprovalView(request) {
    if (request.id.startsWith("plugin:")) {
        return buildPluginViewBase(request, "expired");
    }
    return buildExecViewBase(request, "expired");
}
