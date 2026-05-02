"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.MAX_EXEC_APPROVAL_FOLLOWUP_FAILURE_LOG_KEYS = void 0;
exports.createExecApprovalPendingState = createExecApprovalPendingState;
exports.createExecApprovalRequestState = createExecApprovalRequestState;
exports.createExecApprovalRequestContext = createExecApprovalRequestContext;
exports.createDefaultExecApprovalRequestContext = createDefaultExecApprovalRequestContext;
exports.resolveBaseExecApprovalDecision = resolveBaseExecApprovalDecision;
exports.resolveExecHostApprovalContext = resolveExecHostApprovalContext;
exports.resolveApprovalDecisionOrUndefined = resolveApprovalDecisionOrUndefined;
exports.resolveExecApprovalUnavailableState = resolveExecApprovalUnavailableState;
exports.createAndRegisterDefaultExecApprovalRequest = createAndRegisterDefaultExecApprovalRequest;
exports.buildDefaultExecApprovalRequestArgs = buildDefaultExecApprovalRequestArgs;
exports.buildExecApprovalFollowupTarget = buildExecApprovalFollowupTarget;
exports.createExecApprovalDecisionState = createExecApprovalDecisionState;
exports.enforceStrictInlineEvalApprovalBoundary = enforceStrictInlineEvalApprovalBoundary;
exports.shouldResolveExecApprovalUnavailableInline = shouldResolveExecApprovalUnavailableInline;
exports.buildHeadlessExecApprovalDeniedMessage = buildHeadlessExecApprovalDeniedMessage;
exports.sendExecApprovalFollowupResult = sendExecApprovalFollowupResult;
exports.buildExecApprovalPendingToolResult = buildExecApprovalPendingToolResult;
const node_crypto_1 = __importDefault(require("node:crypto"));
const errors_js_1 = require("../infra/errors.js");
const exec_approval_reply_js_1 = require("../infra/exec-approval-reply.js");
const exec_approval_surface_js_1 = require("../infra/exec-approval-surface.js");
const exec_approvals_js_1 = require("../infra/exec-approvals.js");
const logger_js_1 = require("../logger.js");
const bash_tools_exec_approval_followup_js_1 = require("./bash-tools.exec-approval-followup.js");
const bash_tools_exec_approval_request_js_1 = require("./bash-tools.exec-approval-request.js");
const bash_tools_exec_runtime_js_1 = require("./bash-tools.exec-runtime.js");
const bash_tools_exec_runtime_js_2 = require("./bash-tools.exec-runtime.js");
exports.MAX_EXEC_APPROVAL_FOLLOWUP_FAILURE_LOG_KEYS = 256;
const loggedExecApprovalFollowupFailures = new Set();
function rememberExecApprovalFollowupFailureKey(key) {
    if (loggedExecApprovalFollowupFailures.has(key)) {
        return false;
    }
    loggedExecApprovalFollowupFailures.add(key);
    // Bound memory growth for long-lived processes that see many unique approval failures.
    if (loggedExecApprovalFollowupFailures.size > exports.MAX_EXEC_APPROVAL_FOLLOWUP_FAILURE_LOG_KEYS) {
        const oldestKey = loggedExecApprovalFollowupFailures.values().next().value;
        if (typeof oldestKey === "string") {
            loggedExecApprovalFollowupFailures.delete(oldestKey);
        }
    }
    return true;
}
function isHeadlessExecTrigger(trigger) {
    return trigger === "cron";
}
function createExecApprovalPendingState(params) {
    return {
        warningText: params.warnings.length ? `${params.warnings.join("\n")}\n\n` : "",
        expiresAtMs: Date.now() + params.timeoutMs,
        preResolvedDecision: undefined,
    };
}
function createExecApprovalRequestState(params) {
    const pendingState = createExecApprovalPendingState({
        warnings: params.warnings,
        timeoutMs: params.timeoutMs,
    });
    return {
        ...pendingState,
        noticeSeconds: Math.max(1, Math.round(params.approvalRunningNoticeMs / 1000)),
    };
}
function createExecApprovalRequestContext(params) {
    const approvalId = node_crypto_1.default.randomUUID();
    const pendingState = createExecApprovalRequestState({
        warnings: params.warnings,
        timeoutMs: params.timeoutMs,
        approvalRunningNoticeMs: params.approvalRunningNoticeMs,
    });
    return {
        ...pendingState,
        approvalId,
        approvalSlug: params.createApprovalSlug(approvalId),
        contextKey: `exec:${approvalId}`,
    };
}
function createDefaultExecApprovalRequestContext(params) {
    return createExecApprovalRequestContext({
        warnings: params.warnings,
        timeoutMs: bash_tools_exec_runtime_js_2.DEFAULT_APPROVAL_TIMEOUT_MS,
        approvalRunningNoticeMs: params.approvalRunningNoticeMs,
        createApprovalSlug: params.createApprovalSlug,
    });
}
function resolveBaseExecApprovalDecision(params) {
    if (params.decision === "deny") {
        return { approvedByAsk: false, deniedReason: "user-denied", timedOut: false };
    }
    if (!params.decision) {
        if (params.askFallback === "full") {
            return { approvedByAsk: true, deniedReason: null, timedOut: true };
        }
        if (params.askFallback === "deny") {
            return { approvedByAsk: false, deniedReason: "approval-timeout", timedOut: true };
        }
        return { approvedByAsk: false, deniedReason: null, timedOut: true };
    }
    return { approvedByAsk: false, deniedReason: null, timedOut: false };
}
function resolveExecHostApprovalContext(params) {
    const approvals = (0, exec_approvals_js_1.resolveExecApprovals)(params.agentId, {
        security: params.security,
        ask: params.ask,
    });
    // Session/config tool policy is the caller's requested contract. The host file
    // may tighten that contract, but it must not silently broaden it.
    const hostSecurity = (0, exec_approvals_js_1.minSecurity)(params.security, approvals.agent.security);
    const hostAsk = (0, exec_approvals_js_1.maxAsk)(params.ask, approvals.agent.ask);
    const askFallback = (0, exec_approvals_js_1.minSecurity)(hostSecurity, approvals.agent.askFallback);
    if (hostSecurity === "deny") {
        throw new Error(`exec denied: host=${params.host} security=deny`);
    }
    return { approvals, hostSecurity, hostAsk, askFallback };
}
async function resolveApprovalDecisionOrUndefined(params) {
    try {
        return await (0, bash_tools_exec_approval_request_js_1.resolveRegisteredExecApprovalDecision)({
            approvalId: params.approvalId,
            preResolvedDecision: params.preResolvedDecision,
        });
    }
    catch {
        params.onFailure();
        return undefined;
    }
}
function resolveExecApprovalUnavailableState(params) {
    const initiatingSurface = (0, exec_approval_surface_js_1.resolveExecApprovalInitiatingSurfaceState)({
        channel: params.turnSourceChannel,
        accountId: params.turnSourceAccountId,
    });
    // Native approval runtimes emit routed-elsewhere notices after actual delivery.
    // Avoid claiming approver DMs were sent from config-only guesses here.
    const sentApproverDms = false;
    const unavailableReason = params.preResolvedDecision === null
        ? "no-approval-route"
        : initiatingSurface.kind === "disabled"
            ? "initiating-platform-disabled"
            : initiatingSurface.kind === "unsupported"
                ? "initiating-platform-unsupported"
                : null;
    return {
        initiatingSurface,
        sentApproverDms,
        unavailableReason,
    };
}
async function createAndRegisterDefaultExecApprovalRequest(params) {
    const { approvalId, approvalSlug, warningText, expiresAtMs: defaultExpiresAtMs, preResolvedDecision: defaultPreResolvedDecision, } = createDefaultExecApprovalRequestContext({
        warnings: params.warnings,
        approvalRunningNoticeMs: params.approvalRunningNoticeMs,
        createApprovalSlug: params.createApprovalSlug,
    });
    const registration = await params.register(approvalId);
    const preResolvedDecision = registration.finalDecision;
    const { initiatingSurface, sentApproverDms, unavailableReason } = resolveExecApprovalUnavailableState({
        turnSourceChannel: params.turnSourceChannel,
        turnSourceAccountId: params.turnSourceAccountId,
        preResolvedDecision,
    });
    return {
        approvalId,
        approvalSlug,
        warningText,
        expiresAtMs: registration.expiresAtMs ?? defaultExpiresAtMs,
        preResolvedDecision: registration.finalDecision === undefined
            ? defaultPreResolvedDecision
            : registration.finalDecision,
        initiatingSurface,
        sentApproverDms,
        unavailableReason,
    };
}
function buildDefaultExecApprovalRequestArgs(params) {
    return {
        warnings: params.warnings,
        approvalRunningNoticeMs: params.approvalRunningNoticeMs,
        createApprovalSlug: params.createApprovalSlug,
        turnSourceChannel: params.turnSourceChannel,
        turnSourceAccountId: params.turnSourceAccountId,
    };
}
function buildExecApprovalFollowupTarget(params) {
    return {
        approvalId: params.approvalId,
        sessionKey: params.sessionKey,
        turnSourceChannel: params.turnSourceChannel,
        turnSourceTo: params.turnSourceTo,
        turnSourceAccountId: params.turnSourceAccountId,
        turnSourceThreadId: params.turnSourceThreadId,
    };
}
function createExecApprovalDecisionState(params) {
    const baseDecision = resolveBaseExecApprovalDecision({
        decision: params.decision ?? null,
        askFallback: params.askFallback,
    });
    return {
        baseDecision,
        approvedByAsk: baseDecision.approvedByAsk,
        deniedReason: baseDecision.deniedReason,
    };
}
function enforceStrictInlineEvalApprovalBoundary(params) {
    if (!params.baseDecision.timedOut ||
        !params.requiresInlineEvalApproval ||
        !params.approvedByAsk) {
        return {
            approvedByAsk: params.approvedByAsk,
            deniedReason: params.deniedReason,
        };
    }
    return {
        approvedByAsk: false,
        deniedReason: params.deniedReason ?? "approval-timeout",
    };
}
function shouldResolveExecApprovalUnavailableInline(params) {
    return (isHeadlessExecTrigger(params.trigger) &&
        params.unavailableReason === "no-approval-route" &&
        params.preResolvedDecision === null);
}
function buildHeadlessExecApprovalDeniedMessage(params) {
    const runLabel = params.trigger === "cron" ? "Cron runs" : "Headless runs";
    return [
        `exec denied: ${runLabel} cannot wait for interactive exec approval.`,
        `Effective host exec policy: security=${params.security} ask=${params.ask} askFallback=${params.askFallback}`,
        "Stricter values from tools.exec and ~/.openclaw/exec-approvals.json both apply.",
        "Fix one of these:",
        '- align both files to security="full" and ask="off" for trusted local automation',
        "- keep allowlist mode and add an explicit allowlist entry for this command",
        "- enable Web UI, terminal UI, or chat exec approvals and rerun interactively",
        'Tip: run "openclaw doctor" and "openclaw approvals get --gateway" to inspect the effective policy.',
    ].join("\n");
}
async function sendExecApprovalFollowupResult(target, resultText, deps = {}) {
    const send = deps.sendExecApprovalFollowup ?? bash_tools_exec_approval_followup_js_1.sendExecApprovalFollowup;
    const warn = deps.logWarn ?? logger_js_1.logWarn;
    await send({
        approvalId: target.approvalId,
        sessionKey: target.sessionKey,
        turnSourceChannel: target.turnSourceChannel,
        turnSourceTo: target.turnSourceTo,
        turnSourceAccountId: target.turnSourceAccountId,
        turnSourceThreadId: target.turnSourceThreadId,
        resultText,
    }).catch((error) => {
        const message = (0, errors_js_1.formatErrorMessage)(error);
        const key = `${target.approvalId}:${message}`;
        if (!rememberExecApprovalFollowupFailureKey(key)) {
            return;
        }
        warn(`exec approval followup dispatch failed (id=${target.approvalId}): ${message}`);
    });
}
function buildExecApprovalPendingToolResult(params) {
    const allowedDecisions = params.allowedDecisions ?? (0, exec_approvals_js_1.resolveExecApprovalAllowedDecisions)();
    return {
        content: [
            {
                type: "text",
                text: params.unavailableReason !== null
                    ? ((0, exec_approval_reply_js_1.buildExecApprovalUnavailableReplyPayload)({
                        warningText: params.warningText,
                        reason: params.unavailableReason,
                        channel: params.initiatingSurface.channel,
                        channelLabel: params.initiatingSurface.channelLabel,
                        accountId: params.initiatingSurface.accountId,
                        sentApproverDms: params.sentApproverDms,
                    }).text ?? "")
                    : (0, bash_tools_exec_runtime_js_1.buildApprovalPendingMessage)({
                        warningText: params.warningText,
                        approvalSlug: params.approvalSlug,
                        approvalId: params.approvalId,
                        allowedDecisions,
                        command: params.command,
                        cwd: params.cwd,
                        host: params.host,
                        nodeId: params.nodeId,
                    }),
            },
        ],
        details: params.unavailableReason !== null
            ? {
                status: "approval-unavailable",
                reason: params.unavailableReason,
                channel: params.initiatingSurface.channel,
                channelLabel: params.initiatingSurface.channelLabel,
                accountId: params.initiatingSurface.accountId,
                sentApproverDms: params.sentApproverDms,
                host: params.host,
                command: params.command,
                cwd: params.cwd,
                nodeId: params.nodeId,
                warningText: params.warningText,
            }
            : {
                status: "approval-pending",
                approvalId: params.approvalId,
                approvalSlug: params.approvalSlug,
                expiresAtMs: params.expiresAtMs,
                allowedDecisions,
                host: params.host,
                command: params.command,
                cwd: params.cwd,
                nodeId: params.nodeId,
                warningText: params.warningText,
            },
    };
}
