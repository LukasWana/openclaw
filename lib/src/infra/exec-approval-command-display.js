"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.sanitizeExecApprovalDisplayText = sanitizeExecApprovalDisplayText;
exports.resolveExecApprovalCommandDisplay = resolveExecApprovalCommandDisplay;
const redact_js_1 = require("../logging/redact.js");
// Escape invisible characters that can spoof approval prompts in common UIs.
const EXEC_APPROVAL_INVISIBLE_CHAR_REGEX = /[\p{Cf}\u115F\u1160\u3164\uFFA0]/gu;
function formatCodePointEscape(char) {
    return `\\u{${char.codePointAt(0)?.toString(16).toUpperCase() ?? "FFFD"}}`;
}
function sanitizeExecApprovalDisplayText(commandText) {
    const escaped = commandText.replace(EXEC_APPROVAL_INVISIBLE_CHAR_REGEX, formatCodePointEscape);
    return (0, redact_js_1.redactSensitiveText)(escaped, { mode: "tools" });
}
function normalizePreview(commandText, commandPreview) {
    const previewRaw = commandPreview?.trim() ?? "";
    if (!previewRaw) {
        return null;
    }
    const preview = sanitizeExecApprovalDisplayText(previewRaw);
    if (preview === commandText) {
        return null;
    }
    return preview;
}
function resolveExecApprovalCommandDisplay(request) {
    const commandTextSource = request.command ||
        (request.host === "node" && request.systemRunPlan ? request.systemRunPlan.commandText : "");
    const commandText = sanitizeExecApprovalDisplayText(commandTextSource);
    const previewSource = request.commandPreview ??
        (request.host === "node" ? (request.systemRunPlan?.commandPreview ?? null) : null);
    return {
        commandText,
        commandPreview: normalizePreview(commandText, previewSource),
    };
}
