"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ACP_SESSION_IDENTITY_RENDERER_VERSION = void 0;
exports.resolveAcpSessionIdentifierLines = resolveAcpSessionIdentifierLines;
exports.resolveAcpSessionIdentifierLinesFromIdentity = resolveAcpSessionIdentifierLinesFromIdentity;
exports.resolveAcpSessionCwd = resolveAcpSessionCwd;
exports.resolveAcpThreadSessionDetailLines = resolveAcpThreadSessionDetailLines;
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const normalize_text_js_1 = require("../normalize-text.js");
const session_identity_js_1 = require("./session-identity.js");
exports.ACP_SESSION_IDENTITY_RENDERER_VERSION = "v1";
const ACP_AGENT_RESUME_HINT_BY_KEY = new Map([
    [
        "codex",
        ({ agentSessionId }) => `resume in Codex CLI: \`codex resume ${agentSessionId}\` (continues this conversation).`,
    ],
    [
        "openai-codex",
        ({ agentSessionId }) => `resume in Codex CLI: \`codex resume ${agentSessionId}\` (continues this conversation).`,
    ],
    [
        "codex-cli",
        ({ agentSessionId }) => `resume in Codex CLI: \`codex resume ${agentSessionId}\` (continues this conversation).`,
    ],
    [
        "kimi",
        ({ agentSessionId }) => `resume in Kimi CLI: \`kimi resume ${agentSessionId}\` (continues this conversation).`,
    ],
    [
        "moonshot-kimi",
        ({ agentSessionId }) => `resume in Kimi CLI: \`kimi resume ${agentSessionId}\` (continues this conversation).`,
    ],
]);
function normalizeAgentHintKey(value) {
    const normalized = (0, normalize_text_js_1.normalizeText)(value);
    if (!normalized) {
        return undefined;
    }
    return (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(normalized).replace(/[\s_]+/g, "-");
}
function resolveAcpAgentResumeHintLine(params) {
    const agentSessionId = (0, normalize_text_js_1.normalizeText)(params.agentSessionId);
    const agentKey = normalizeAgentHintKey(params.agentId);
    if (!agentSessionId || !agentKey) {
        return undefined;
    }
    const resolver = ACP_AGENT_RESUME_HINT_BY_KEY.get(agentKey);
    return resolver ? resolver({ agentSessionId }) : undefined;
}
function resolveAcpSessionIdentifierLines(params) {
    const backend = (0, normalize_text_js_1.normalizeText)(params.meta?.backend) ?? "backend";
    const identity = (0, session_identity_js_1.resolveSessionIdentityFromMeta)(params.meta);
    return resolveAcpSessionIdentifierLinesFromIdentity({
        backend,
        identity,
        mode: "status",
    });
}
function resolveAcpSessionIdentifierLinesFromIdentity(params) {
    const backend = (0, normalize_text_js_1.normalizeText)(params.backend) ?? "backend";
    const mode = params.mode ?? "status";
    const identity = params.identity;
    const agentSessionId = (0, normalize_text_js_1.normalizeText)(identity?.agentSessionId);
    const acpxSessionId = (0, normalize_text_js_1.normalizeText)(identity?.acpxSessionId);
    const acpxRecordId = (0, normalize_text_js_1.normalizeText)(identity?.acpxRecordId);
    const hasIdentifier = Boolean(agentSessionId || acpxSessionId || acpxRecordId);
    if ((0, session_identity_js_1.isSessionIdentityPending)(identity) && hasIdentifier) {
        if (mode === "status") {
            return ["session ids: pending (available after the first reply)"];
        }
        return [];
    }
    const lines = [];
    if (agentSessionId) {
        lines.push(`agent session id: ${agentSessionId}`);
    }
    if (acpxSessionId) {
        lines.push(`${backend} session id: ${acpxSessionId}`);
    }
    if (acpxRecordId) {
        lines.push(`${backend} record id: ${acpxRecordId}`);
    }
    return lines;
}
function resolveAcpSessionCwd(meta) {
    const runtimeCwd = (0, normalize_text_js_1.normalizeText)(meta?.runtimeOptions?.cwd);
    if (runtimeCwd) {
        return runtimeCwd;
    }
    return (0, normalize_text_js_1.normalizeText)(meta?.cwd);
}
function resolveAcpThreadSessionDetailLines(params) {
    const meta = params.meta;
    const identity = (0, session_identity_js_1.resolveSessionIdentityFromMeta)(meta);
    const backend = (0, normalize_text_js_1.normalizeText)(meta?.backend) ?? "backend";
    const lines = resolveAcpSessionIdentifierLinesFromIdentity({
        backend,
        identity,
        mode: "thread",
    });
    if (lines.length === 0) {
        return lines;
    }
    const hint = resolveAcpAgentResumeHintLine({
        agentId: meta?.agent,
        agentSessionId: identity?.agentSessionId,
    });
    if (hint) {
        lines.push(hint);
    }
    return lines;
}
