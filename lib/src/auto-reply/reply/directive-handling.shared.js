"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.formatReasoningEvent = exports.formatElevatedEvent = exports.canPersistInternalVerboseDirective = exports.canPersistInternalExecDirective = exports.formatInternalVerboseCurrentReplyOnlyText = exports.formatInternalVerbosePersistenceDeniedText = exports.formatInternalExecPersistenceDeniedText = exports.formatElevatedRuntimeHint = exports.withOptions = exports.formatOptionsLine = exports.formatDirectiveAck = void 0;
exports.enqueueModeSwitchEvents = enqueueModeSwitchEvents;
exports.formatElevatedUnavailableText = formatElevatedUnavailableText;
const command_format_js_1 = require("../../cli/command-format.js");
const system_message_js_1 = require("../../infra/system-message.js");
const message_channel_js_1 = require("../../utils/message-channel.js");
const formatDirectiveAck = (text) => {
    return (0, system_message_js_1.prefixSystemMessage)(text);
};
exports.formatDirectiveAck = formatDirectiveAck;
const formatOptionsLine = (options) => `Options: ${options}.`;
exports.formatOptionsLine = formatOptionsLine;
const withOptions = (line, options) => `${line}\n${(0, exports.formatOptionsLine)(options)}`;
exports.withOptions = withOptions;
const formatElevatedRuntimeHint = () => `${system_message_js_1.SYSTEM_MARK} Runtime is direct; sandboxing does not apply.`;
exports.formatElevatedRuntimeHint = formatElevatedRuntimeHint;
const formatInternalExecPersistenceDeniedText = () => "Exec defaults require operator.admin for internal gateway callers; skipped persistence.";
exports.formatInternalExecPersistenceDeniedText = formatInternalExecPersistenceDeniedText;
const formatInternalVerbosePersistenceDeniedText = () => "Verbose defaults require operator.admin for internal gateway callers; skipped persistence.";
exports.formatInternalVerbosePersistenceDeniedText = formatInternalVerbosePersistenceDeniedText;
const formatInternalVerboseCurrentReplyOnlyText = () => "Verbose logging set for the current reply only.";
exports.formatInternalVerboseCurrentReplyOnlyText = formatInternalVerboseCurrentReplyOnlyText;
function canPersistInternalDirective(params) {
    const authoritativeChannel = (0, message_channel_js_1.isInternalMessageChannel)(params.messageProvider)
        ? params.messageProvider
        : params.surface;
    if (!(0, message_channel_js_1.isInternalMessageChannel)(authoritativeChannel)) {
        return true;
    }
    const scopes = params.gatewayClientScopes ?? [];
    return scopes.includes("operator.admin");
}
exports.canPersistInternalExecDirective = canPersistInternalDirective;
exports.canPersistInternalVerboseDirective = canPersistInternalDirective;
const formatElevatedEvent = (level) => {
    if (level === "full") {
        return "Elevated FULL - exec runs on host with auto-approval.";
    }
    if (level === "ask" || level === "on") {
        return "Elevated ASK - exec runs on host; approvals may still apply.";
    }
    return "Elevated OFF - exec stays in sandbox.";
};
exports.formatElevatedEvent = formatElevatedEvent;
const formatReasoningEvent = (level) => {
    if (level === "stream") {
        return "Reasoning STREAM - emit live <think>.";
    }
    if (level === "on") {
        return "Reasoning ON - include <think>.";
    }
    return "Reasoning OFF - hide <think>.";
};
exports.formatReasoningEvent = formatReasoningEvent;
function enqueueModeSwitchEvents(params) {
    if (params.elevatedChanged) {
        const nextElevated = (params.sessionEntry.elevatedLevel ?? "off");
        params.enqueueSystemEvent((0, exports.formatElevatedEvent)(nextElevated), {
            sessionKey: params.sessionKey,
            contextKey: "mode:elevated",
        });
    }
    if (params.reasoningChanged) {
        const nextReasoning = (params.sessionEntry.reasoningLevel ?? "off");
        params.enqueueSystemEvent((0, exports.formatReasoningEvent)(nextReasoning), {
            sessionKey: params.sessionKey,
            contextKey: "mode:reasoning",
        });
    }
}
function formatElevatedUnavailableText(params) {
    const lines = [];
    lines.push(`elevated is not available right now (runtime=${params.runtimeSandboxed ? "sandboxed" : "direct"}).`);
    const failures = params.failures ?? [];
    if (failures.length > 0) {
        lines.push(`Failing gates: ${failures.map((f) => `${f.gate} (${f.key})`).join(", ")}`);
    }
    else {
        lines.push("Fix-it keys: tools.elevated.enabled, tools.elevated.allowFrom.<provider>, agents.list[].tools.elevated.*");
    }
    if (params.sessionKey) {
        lines.push(`See: ${(0, command_format_js_1.formatCliCommand)(`openclaw sandbox explain --session ${params.sessionKey}`)}`);
    }
    return lines.join("\n");
}
