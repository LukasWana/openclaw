"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizeConfigIssuePath = normalizeConfigIssuePath;
exports.normalizeConfigIssue = normalizeConfigIssue;
exports.normalizeConfigIssues = normalizeConfigIssues;
exports.formatConfigIssueLine = formatConfigIssueLine;
exports.formatConfigIssueLines = formatConfigIssueLines;
const safe_text_js_1 = require("../terminal/safe-text.js");
function normalizeConfigIssuePath(path) {
    if (typeof path !== "string") {
        return "<root>";
    }
    const trimmed = path.trim();
    return trimmed ? trimmed : "<root>";
}
function normalizeConfigIssue(issue) {
    const hasAllowedValues = Array.isArray(issue.allowedValues) && issue.allowedValues.length > 0;
    return {
        path: normalizeConfigIssuePath(issue.path),
        message: issue.message,
        ...(hasAllowedValues ? { allowedValues: issue.allowedValues } : {}),
        ...(hasAllowedValues &&
            typeof issue.allowedValuesHiddenCount === "number" &&
            issue.allowedValuesHiddenCount > 0
            ? { allowedValuesHiddenCount: issue.allowedValuesHiddenCount }
            : {}),
    };
}
function normalizeConfigIssues(issues) {
    return issues.map((issue) => normalizeConfigIssue(issue));
}
function resolveIssuePathForLine(path, opts) {
    if (opts?.normalizeRoot) {
        return normalizeConfigIssuePath(path);
    }
    return typeof path === "string" ? path : "";
}
function formatConfigIssueLine(issue, marker = "-", opts) {
    const prefix = marker ? `${marker} ` : "";
    const path = (0, safe_text_js_1.sanitizeTerminalText)(resolveIssuePathForLine(issue.path, opts));
    const message = (0, safe_text_js_1.sanitizeTerminalText)(issue.message);
    return `${prefix}${path}: ${message}`;
}
function formatConfigIssueLines(issues, marker = "-", opts) {
    return issues.map((issue) => formatConfigIssueLine(issue, marker, opts));
}
