"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveExecApprovalDecision = resolveExecApprovalDecision;
exports.formatSystemRunAllowlistMissMessage = formatSystemRunAllowlistMissMessage;
exports.evaluateSystemRunPolicy = evaluateSystemRunPolicy;
const exec_approvals_js_1 = require("../infra/exec-approvals.js");
function resolveExecApprovalDecision(value) {
    if (value === "allow-once" || value === "allow-always") {
        return value;
    }
    return null;
}
function formatSystemRunAllowlistMissMessage(params) {
    if (params?.windowsShellWrapperBlocked) {
        return ("SYSTEM_RUN_DENIED: allowlist miss " +
            "(Windows shell wrappers like cmd.exe /c require approval; " +
            "approve once/always or run with --ask on-miss|always)");
    }
    if (params?.shellWrapperBlocked) {
        return ("SYSTEM_RUN_DENIED: allowlist miss " +
            "(shell wrappers like sh/bash/zsh -c require approval; " +
            "approve once/always or run with --ask on-miss|always)");
    }
    return "SYSTEM_RUN_DENIED: allowlist miss";
}
function evaluateSystemRunPolicy(params) {
    // POSIX node execution intentionally uses `/bin/sh -lc` as a transport wrapper.
    // Keep allowlist decisions based on the analyzed inner shell payload there.
    // Windows `cmd.exe /c` wrappers still require explicit approval because they
    // change execution semantics for builtins and quoting/parsing behavior.
    const windowsShellWrapperBlocked = params.security === "allowlist" &&
        params.shellWrapperInvocation &&
        params.isWindows &&
        params.cmdInvocation;
    const shellWrapperBlocked = windowsShellWrapperBlocked;
    const analysisOk = shellWrapperBlocked ? false : params.analysisOk;
    const allowlistSatisfied = shellWrapperBlocked ? false : params.allowlistSatisfied;
    const approvedByAsk = params.approvalDecision !== null || params.approved === true;
    if (params.security === "deny") {
        return {
            allowed: false,
            eventReason: "security=deny",
            errorMessage: "SYSTEM_RUN_DISABLED: security=deny",
            analysisOk,
            allowlistSatisfied,
            shellWrapperBlocked,
            windowsShellWrapperBlocked,
            requiresAsk: false,
            approvalDecision: params.approvalDecision,
            approvedByAsk,
        };
    }
    const requiresAsk = (0, exec_approvals_js_1.requiresExecApproval)({
        ask: params.ask,
        security: params.security,
        analysisOk,
        allowlistSatisfied,
        durableApprovalSatisfied: params.durableApprovalSatisfied,
    });
    if (requiresAsk && !approvedByAsk) {
        return {
            allowed: false,
            eventReason: "approval-required",
            errorMessage: "SYSTEM_RUN_DENIED: approval required",
            analysisOk,
            allowlistSatisfied,
            shellWrapperBlocked,
            windowsShellWrapperBlocked,
            requiresAsk,
            approvalDecision: params.approvalDecision,
            approvedByAsk,
        };
    }
    if (params.security === "allowlist" && (!analysisOk || !allowlistSatisfied) && !approvedByAsk) {
        if (params.durableApprovalSatisfied) {
            return {
                allowed: true,
                analysisOk,
                allowlistSatisfied,
                shellWrapperBlocked,
                windowsShellWrapperBlocked,
                requiresAsk,
                approvalDecision: params.approvalDecision,
                approvedByAsk,
            };
        }
        return {
            allowed: false,
            eventReason: "allowlist-miss",
            errorMessage: formatSystemRunAllowlistMissMessage({
                shellWrapperBlocked,
                windowsShellWrapperBlocked,
            }),
            analysisOk,
            allowlistSatisfied,
            shellWrapperBlocked,
            windowsShellWrapperBlocked,
            requiresAsk,
            approvalDecision: params.approvalDecision,
            approvedByAsk,
        };
    }
    return {
        allowed: true,
        analysisOk,
        allowlistSatisfied,
        shellWrapperBlocked,
        windowsShellWrapperBlocked,
        requiresAsk,
        approvalDecision: params.approvalDecision,
        approvedByAsk,
    };
}
