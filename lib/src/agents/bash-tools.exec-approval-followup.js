"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildExecApprovalFollowupPrompt = buildExecApprovalFollowupPrompt;
exports.sendExecApprovalFollowup = sendExecApprovalFollowup;
const best_effort_delivery_js_1 = require("../infra/outbound/best-effort-delivery.js");
const message_js_1 = require("../infra/outbound/message.js");
const session_key_utils_js_1 = require("../sessions/session-key-utils.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const message_channel_js_1 = require("../utils/message-channel.js");
const exec_approval_result_js_1 = require("./exec-approval-result.js");
const sanitize_user_facing_text_js_1 = require("./pi-embedded-helpers/sanitize-user-facing-text.js");
const gateway_js_1 = require("./tools/gateway.js");
function buildExecDeniedFollowupPrompt(resultText) {
    return [
        "An async command did not run.",
        "Do not run the command again.",
        "There is no new command output.",
        "Do not mention, summarize, or reuse output from any earlier run in this session.",
        "",
        "Exact completion details:",
        resultText.trim(),
        "",
        "Reply to the user in a helpful way.",
        "Explain that the command did not run and why.",
        "Do not claim there is new command output.",
    ].join("\n");
}
function formatUnknownError(error) {
    if (error instanceof Error) {
        return error.message;
    }
    if (typeof error === "string") {
        return error;
    }
    try {
        return JSON.stringify(error);
    }
    catch {
        return "unknown error";
    }
}
function buildExecApprovalFollowupPrompt(resultText) {
    const trimmed = resultText.trim();
    if ((0, exec_approval_result_js_1.isExecDeniedResultText)(trimmed)) {
        return buildExecDeniedFollowupPrompt(trimmed);
    }
    return [
        "An async command the user already approved has completed.",
        "Do not run the command again.",
        "If the task requires more steps, continue from this result before replying to the user.",
        "Only ask the user for help if you are actually blocked.",
        "",
        "Exact completion details:",
        trimmed,
        "",
        "Continue the task if needed, then reply to the user in a helpful way.",
        "If it succeeded, share the relevant output.",
        "If it failed, explain what went wrong.",
    ].join("\n");
}
function shouldSuppressExecDeniedFollowup(sessionKey) {
    return (0, session_key_utils_js_1.isSubagentSessionKey)(sessionKey) || (0, session_key_utils_js_1.isCronSessionKey)(sessionKey);
}
function formatDirectExecApprovalFollowupText(resultText, opts = {}) {
    const parsed = (0, exec_approval_result_js_1.parseExecApprovalResultText)(resultText);
    if (parsed.kind === "other" && !parsed.raw) {
        return null;
    }
    if (parsed.kind === "denied") {
        return opts.allowDenied ? (0, exec_approval_result_js_1.formatExecDeniedUserMessage)(parsed.raw) : null;
    }
    if (parsed.kind === "finished") {
        const metadata = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(parsed.metadata);
        const body = (0, sanitize_user_facing_text_js_1.sanitizeUserFacingText)(parsed.body, {
            errorContext: !metadata.includes("code 0"),
        }).trim();
        let prefix = "";
        if (!body) {
            prefix = metadata.includes("code 0")
                ? "Background command finished."
                : metadata.includes("signal")
                    ? "Background command stopped unexpectedly."
                    : "Background command finished with an error.";
        }
        return body ? `${prefix ? `${prefix}\n\n` : ""}${body}` : prefix || null;
    }
    if (parsed.kind === "completed") {
        const body = (0, sanitize_user_facing_text_js_1.sanitizeUserFacingText)(parsed.body, { errorContext: true }).trim();
        return body || "Background command finished.";
    }
    return (0, sanitize_user_facing_text_js_1.sanitizeUserFacingText)(parsed.raw, { errorContext: true }).trim() || null;
}
function buildSessionResumeFallbackPrefix() {
    return "Automatic session resume failed, so sending the status directly.\n\n";
}
function canDirectSendDeniedFollowup(sessionError) {
    return sessionError !== null;
}
function buildAgentFollowupArgs(params) {
    const { deliveryTarget, sessionOnlyOriginChannel } = params;
    return {
        sessionKey: params.sessionKey,
        message: buildExecApprovalFollowupPrompt(params.resultText),
        deliver: deliveryTarget.deliver,
        ...(deliveryTarget.deliver ? { bestEffortDeliver: true } : {}),
        channel: deliveryTarget.deliver ? deliveryTarget.channel : sessionOnlyOriginChannel,
        to: deliveryTarget.deliver
            ? deliveryTarget.to
            : sessionOnlyOriginChannel
                ? params.turnSourceTo
                : undefined,
        accountId: deliveryTarget.deliver
            ? deliveryTarget.accountId
            : sessionOnlyOriginChannel
                ? params.turnSourceAccountId
                : undefined,
        threadId: deliveryTarget.deliver
            ? deliveryTarget.threadId
            : sessionOnlyOriginChannel
                ? params.turnSourceThreadId
                : undefined,
        idempotencyKey: `exec-approval-followup:${params.approvalId}`,
    };
}
async function sendDirectFollowupFallback(params) {
    const directText = formatDirectExecApprovalFollowupText(params.resultText, {
        allowDenied: canDirectSendDeniedFollowup(params.sessionError),
    });
    if (!params.deliveryTarget.deliver || !directText) {
        return false;
    }
    const prefix = params.sessionError ? buildSessionResumeFallbackPrefix() : "";
    await (0, message_js_1.sendMessage)({
        channel: params.deliveryTarget.channel,
        to: params.deliveryTarget.to ?? "",
        accountId: params.deliveryTarget.accountId,
        threadId: params.deliveryTarget.threadId,
        content: `${prefix}${directText}`,
        agentId: undefined,
        idempotencyKey: `exec-approval-followup:${params.approvalId}`,
    });
    return true;
}
async function sendExecApprovalFollowup(params) {
    const sessionKey = params.sessionKey?.trim();
    const resultText = params.resultText.trim();
    if (!resultText) {
        return false;
    }
    const isDenied = (0, exec_approval_result_js_1.isExecDeniedResultText)(resultText);
    if (isDenied && shouldSuppressExecDeniedFollowup(sessionKey)) {
        return false;
    }
    const deliveryTarget = (0, best_effort_delivery_js_1.resolveExternalBestEffortDeliveryTarget)({
        channel: params.turnSourceChannel,
        to: params.turnSourceTo,
        accountId: params.turnSourceAccountId,
        threadId: params.turnSourceThreadId,
    });
    const normalizedTurnSourceChannel = (0, message_channel_js_1.normalizeMessageChannel)(params.turnSourceChannel);
    const sessionOnlyOriginChannel = normalizedTurnSourceChannel && (0, message_channel_js_1.isGatewayMessageChannel)(normalizedTurnSourceChannel)
        ? normalizedTurnSourceChannel
        : undefined;
    let sessionError = null;
    if (sessionKey) {
        try {
            await (0, gateway_js_1.callGatewayTool)("agent", { timeoutMs: 60000 }, buildAgentFollowupArgs({
                approvalId: params.approvalId,
                sessionKey,
                resultText,
                deliveryTarget,
                sessionOnlyOriginChannel,
                turnSourceTo: params.turnSourceTo,
                turnSourceAccountId: params.turnSourceAccountId,
                turnSourceThreadId: params.turnSourceThreadId,
            }), { expectFinal: true });
            return true;
        }
        catch (err) {
            sessionError = err;
        }
    }
    if (await sendDirectFollowupFallback({
        approvalId: params.approvalId,
        deliveryTarget,
        resultText,
        sessionError,
    })) {
        return true;
    }
    if (sessionError) {
        throw new Error(`Session followup failed: ${formatUnknownError(sessionError)}`);
    }
    if (isDenied) {
        return false;
    }
    throw new Error("Session key or deliverable origin route is required");
}
