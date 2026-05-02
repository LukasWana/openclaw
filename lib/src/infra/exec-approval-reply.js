"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildExecApprovalCommandText = buildExecApprovalCommandText;
exports.buildExecApprovalActionDescriptors = buildExecApprovalActionDescriptors;
exports.buildApprovalInteractiveReplyFromActionDescriptors = buildApprovalInteractiveReplyFromActionDescriptors;
exports.buildApprovalInteractiveReply = buildApprovalInteractiveReply;
exports.buildExecApprovalInteractiveReply = buildExecApprovalInteractiveReply;
exports.getExecApprovalApproverDmNoticeText = getExecApprovalApproverDmNoticeText;
exports.parseExecApprovalCommandText = parseExecApprovalCommandText;
exports.formatExecApprovalExpiresIn = formatExecApprovalExpiresIn;
exports.getExecApprovalReplyMetadata = getExecApprovalReplyMetadata;
exports.buildExecApprovalPendingReplyPayload = buildExecApprovalPendingReplyPayload;
exports.buildExecApprovalUnavailableReplyPayload = buildExecApprovalUnavailableReplyPayload;
const string_coerce_js_1 = require("../shared/string-coerce.js");
const exec_approval_surface_js_1 = require("./exec-approval-surface.js");
const exec_approvals_js_1 = require("./exec-approvals.js");
function formatHumanList(values) {
    if (values.length === 0) {
        return "";
    }
    if (values.length === 1) {
        return values[0];
    }
    if (values.length === 2) {
        return `${values[0]} or ${values[1]}`;
    }
    return `${values.slice(0, -1).join(", ")}, or ${values.at(-1)}`;
}
function resolveNativeExecApprovalClientList(params) {
    return formatHumanList((0, exec_approval_surface_js_1.listNativeExecApprovalClientLabels)({
        excludeChannel: params?.excludeChannel,
    }));
}
function buildGenericNativeExecApprovalFallbackText(params) {
    const clients = resolveNativeExecApprovalClientList({
        excludeChannel: params?.excludeChannel,
    });
    return clients
        ? `Approve it from the Web UI or terminal UI, or enable a native chat approval client such as ${clients}. If those accounts already know your owner ID via allowFrom or owner config, OpenClaw can often infer approvers automatically.`
        : "Approve it from the Web UI or terminal UI.";
}
function resolveAllowedDecisions(params) {
    return params.allowedDecisions ?? (0, exec_approvals_js_1.resolveExecApprovalAllowedDecisions)({ ask: params.ask });
}
function buildApprovalCommandFence(descriptors) {
    if (descriptors.length === 0) {
        return null;
    }
    return buildFence(descriptors.map((descriptor) => descriptor.command).join("\n"), "txt");
}
function buildExecApprovalCommandText(params) {
    return `/approve ${params.approvalCommandId} ${params.decision}`;
}
function buildExecApprovalActionDescriptors(params) {
    const approvalCommandId = params.approvalCommandId.trim();
    if (!approvalCommandId) {
        return [];
    }
    const allowedDecisions = resolveAllowedDecisions(params);
    const descriptors = [];
    if (allowedDecisions.includes("allow-once")) {
        descriptors.push({
            decision: "allow-once",
            label: "Allow Once",
            style: "success",
            command: buildExecApprovalCommandText({
                approvalCommandId,
                decision: "allow-once",
            }),
        });
    }
    if (allowedDecisions.includes("allow-always")) {
        descriptors.push({
            decision: "allow-always",
            label: "Allow Always",
            style: "primary",
            command: buildExecApprovalCommandText({
                approvalCommandId,
                decision: "allow-always",
            }),
        });
    }
    if (allowedDecisions.includes("deny")) {
        descriptors.push({
            decision: "deny",
            label: "Deny",
            style: "danger",
            command: buildExecApprovalCommandText({
                approvalCommandId,
                decision: "deny",
            }),
        });
    }
    return descriptors;
}
function buildApprovalInteractiveButtons(descriptors) {
    return descriptors.map((descriptor) => ({
        label: descriptor.label,
        value: descriptor.command,
        style: descriptor.style,
    }));
}
function buildApprovalInteractiveReplyFromActionDescriptors(actions) {
    const buttons = buildApprovalInteractiveButtons(actions);
    return buttons.length > 0 ? { blocks: [{ type: "buttons", buttons }] } : undefined;
}
function buildApprovalInteractiveReply(params) {
    return buildApprovalInteractiveReplyFromActionDescriptors(buildExecApprovalActionDescriptors({
        approvalCommandId: params.approvalId,
        ask: params.ask,
        allowedDecisions: params.allowedDecisions,
    }));
}
function buildExecApprovalInteractiveReply(params) {
    return buildApprovalInteractiveReply({
        approvalId: params.approvalCommandId,
        ask: params.ask,
        allowedDecisions: params.allowedDecisions,
    });
}
function getExecApprovalApproverDmNoticeText() {
    return "Approval required. I sent approval DMs to the approvers for this account.";
}
function parseExecApprovalCommandText(raw) {
    const trimmed = raw.trim();
    const match = trimmed.match(/^\/?approve(?:@[^\s]+)?\s+([A-Za-z0-9][A-Za-z0-9._:-]*)\s+(allow-once|allow-always|always|deny)\b/i);
    if (!match) {
        return null;
    }
    const rawDecision = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(match[2]) ?? "";
    return {
        approvalId: match[1],
        decision: rawDecision === "always" ? "allow-always" : rawDecision,
    };
}
function formatExecApprovalExpiresIn(expiresAtMs, nowMs) {
    const totalSeconds = Math.max(0, Math.round((expiresAtMs - nowMs) / 1000));
    if (totalSeconds < 60) {
        return `${totalSeconds}s`;
    }
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;
    const parts = [];
    if (hours > 0) {
        parts.push(`${hours}h`);
    }
    if (minutes > 0) {
        parts.push(`${minutes}m`);
    }
    if (hours === 0 && minutes < 5 && seconds > 0) {
        parts.push(`${seconds}s`);
    }
    return parts.join(" ");
}
function buildFence(text, language) {
    let fence = "```";
    while (text.includes(fence)) {
        fence += "`";
    }
    const languagePrefix = language ? language : "";
    return `${fence}${languagePrefix}\n${text}\n${fence}`;
}
function getExecApprovalReplyMetadata(payload) {
    const channelData = payload.channelData;
    if (!channelData || typeof channelData !== "object" || Array.isArray(channelData)) {
        return null;
    }
    const execApproval = channelData.execApproval;
    if (!execApproval || typeof execApproval !== "object" || Array.isArray(execApproval)) {
        return null;
    }
    const record = execApproval;
    const approvalId = (0, string_coerce_js_1.normalizeOptionalString)(record.approvalId) ?? "";
    const approvalSlug = (0, string_coerce_js_1.normalizeOptionalString)(record.approvalSlug) ?? "";
    if (!approvalId || !approvalSlug) {
        return null;
    }
    const approvalKind = record.approvalKind === "plugin" ? "plugin" : "exec";
    const allowedDecisions = Array.isArray(record.allowedDecisions)
        ? record.allowedDecisions.filter((value) => value === "allow-once" || value === "allow-always" || value === "deny")
        : undefined;
    const agentId = (0, string_coerce_js_1.normalizeOptionalString)(record.agentId);
    const sessionKey = (0, string_coerce_js_1.normalizeOptionalString)(record.sessionKey);
    return {
        approvalId,
        approvalSlug,
        approvalKind,
        agentId,
        allowedDecisions,
        sessionKey,
    };
}
function buildExecApprovalPendingReplyPayload(params) {
    const approvalCommandId = params.approvalCommandId?.trim() || params.approvalSlug;
    const allowedDecisions = resolveAllowedDecisions(params);
    const descriptors = buildExecApprovalActionDescriptors({
        approvalCommandId,
        allowedDecisions,
    });
    const primaryAction = descriptors[0] ?? null;
    const secondaryActions = descriptors.slice(1);
    const lines = [];
    const warningText = params.warningText?.trim();
    if (warningText) {
        lines.push(warningText);
    }
    lines.push("Approval required.");
    if (primaryAction) {
        lines.push("Run:");
        lines.push(buildFence(primaryAction.command, "txt"));
    }
    lines.push("Pending command:");
    lines.push(buildFence(params.command, "sh"));
    const secondaryFence = buildApprovalCommandFence(secondaryActions);
    if (secondaryFence) {
        lines.push("Other options:");
        lines.push(secondaryFence);
    }
    if (!allowedDecisions.includes("allow-always")) {
        lines.push("The effective approval policy requires approval every time, so Allow Always is unavailable.");
    }
    const info = [];
    info.push(`Host: ${params.host}`);
    if (params.nodeId) {
        info.push(`Node: ${params.nodeId}`);
    }
    if (params.cwd) {
        info.push(`CWD: ${params.cwd}`);
    }
    if (typeof params.expiresAtMs === "number" && Number.isFinite(params.expiresAtMs)) {
        info.push(`Expires in: ${formatExecApprovalExpiresIn(params.expiresAtMs, params.nowMs ?? Date.now())}`);
    }
    info.push(`Full id: \`${params.approvalId}\``);
    lines.push(info.join("\n"));
    return {
        text: lines.join("\n\n"),
        interactive: buildApprovalInteractiveReply({
            approvalId: params.approvalId,
            allowedDecisions,
        }),
        channelData: {
            execApproval: {
                approvalId: params.approvalId,
                approvalSlug: params.approvalSlug,
                approvalKind: "exec",
                agentId: (0, string_coerce_js_1.normalizeOptionalString)(params.agentId),
                allowedDecisions,
                sessionKey: (0, string_coerce_js_1.normalizeOptionalString)(params.sessionKey),
            },
        },
    };
}
function buildExecApprovalUnavailableReplyPayload(params) {
    const lines = [];
    const warningText = params.warningText?.trim();
    if (warningText) {
        lines.push(warningText);
    }
    if (params.sentApproverDms) {
        lines.push(getExecApprovalApproverDmNoticeText());
        return {
            text: lines.join("\n\n"),
        };
    }
    if (params.reason === "initiating-platform-disabled") {
        lines.push(`Exec approval is required, but native chat exec approvals are not configured on ${params.channelLabel ?? "this platform"}.`);
        const channel = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(params.channel);
        const setupText = channel && params.channelLabel && (0, exec_approval_surface_js_1.supportsNativeExecApprovalClient)(channel)
            ? (0, exec_approval_surface_js_1.describeNativeExecApprovalClientSetup)({
                channel,
                channelLabel: params.channelLabel,
                accountId: params.accountId,
            })
            : null;
        if (setupText) {
            lines.push(setupText);
        }
        else {
            lines.push(buildGenericNativeExecApprovalFallbackText());
        }
    }
    else if (params.reason === "initiating-platform-unsupported") {
        lines.push(`Exec approval is required, but ${params.channelLabel ?? "this platform"} does not support chat exec approvals.`);
        lines.push(buildGenericNativeExecApprovalFallbackText({
            excludeChannel: params.channel,
        }));
    }
    else {
        lines.push("Exec approval is required, but no interactive approval client is currently available.");
        lines.push(`${buildGenericNativeExecApprovalFallbackText()} Then retry the command. You can usually leave execApprovals.approvers unset when owner config already identifies the approvers.`);
    }
    return {
        text: lines.join("\n\n"),
    };
}
