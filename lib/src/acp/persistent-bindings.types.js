"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizeText = void 0;
exports.normalizeMode = normalizeMode;
exports.normalizeBindingConfig = normalizeBindingConfig;
exports.buildConfiguredAcpSessionKey = buildConfiguredAcpSessionKey;
exports.toConfiguredAcpBindingRecord = toConfiguredAcpBindingRecord;
exports.parseConfiguredAcpSessionKey = parseConfiguredAcpSessionKey;
exports.resolveConfiguredAcpBindingSpecFromRecord = resolveConfiguredAcpBindingSpecFromRecord;
exports.toResolvedConfiguredAcpBinding = toResolvedConfiguredAcpBinding;
const node_crypto_1 = require("node:crypto");
const session_key_js_1 = require("../routing/session-key.js");
const session_key_js_2 = require("../routing/session-key.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const normalize_text_js_1 = require("./normalize-text.js");
var normalize_text_js_2 = require("./normalize-text.js");
Object.defineProperty(exports, "normalizeText", { enumerable: true, get: function () { return normalize_text_js_2.normalizeText; } });
function normalizeMode(value) {
    const raw = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(value);
    return raw === "oneshot" ? "oneshot" : "persistent";
}
function normalizeBindingConfig(raw) {
    if (!raw || typeof raw !== "object") {
        return {};
    }
    const shape = raw;
    const mode = (0, normalize_text_js_1.normalizeText)(shape.mode);
    return {
        mode: mode ? normalizeMode(mode) : undefined,
        cwd: (0, normalize_text_js_1.normalizeText)(shape.cwd),
        backend: (0, normalize_text_js_1.normalizeText)(shape.backend),
        label: (0, normalize_text_js_1.normalizeText)(shape.label),
    };
}
function buildBindingHash(params) {
    return (0, node_crypto_1.createHash)("sha256")
        .update(`${params.channel}:${params.accountId}:${params.conversationId}`)
        .digest("hex")
        .slice(0, 16);
}
function buildConfiguredAcpSessionKey(spec) {
    const hash = buildBindingHash({
        channel: spec.channel,
        accountId: spec.accountId,
        conversationId: spec.conversationId,
    });
    return `agent:${(0, session_key_js_2.sanitizeAgentId)(spec.agentId)}:acp:binding:${spec.channel}:${spec.accountId}:${hash}`;
}
function toConfiguredAcpBindingRecord(spec) {
    return {
        bindingId: `config:acp:${spec.channel}:${spec.accountId}:${spec.conversationId}`,
        targetSessionKey: buildConfiguredAcpSessionKey(spec),
        targetKind: "session",
        conversation: {
            channel: spec.channel,
            accountId: spec.accountId,
            conversationId: spec.conversationId,
            parentConversationId: spec.parentConversationId,
        },
        status: "active",
        boundAt: 0,
        metadata: {
            source: "config",
            mode: spec.mode,
            agentId: spec.agentId,
            ...(spec.acpAgentId ? { acpAgentId: spec.acpAgentId } : {}),
            label: spec.label,
            ...(spec.backend ? { backend: spec.backend } : {}),
            ...(spec.cwd ? { cwd: spec.cwd } : {}),
        },
    };
}
function parseConfiguredAcpSessionKey(sessionKey) {
    const trimmed = sessionKey.trim();
    if (!trimmed.startsWith("agent:")) {
        return null;
    }
    const rest = trimmed.slice(trimmed.indexOf(":") + 1);
    const nextSeparator = rest.indexOf(":");
    if (nextSeparator === -1) {
        return null;
    }
    const tokens = rest.slice(nextSeparator + 1).split(":");
    if (tokens.length !== 5 || tokens[0] !== "acp" || tokens[1] !== "binding") {
        return null;
    }
    const channel = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(tokens[2]);
    if (!channel) {
        return null;
    }
    return {
        channel: channel,
        accountId: (0, session_key_js_1.normalizeAccountId)(tokens[3] ?? "default"),
    };
}
function resolveConfiguredAcpBindingSpecFromRecord(record) {
    if (record.targetKind !== "session") {
        return null;
    }
    const conversationId = record.conversation.conversationId.trim();
    if (!conversationId) {
        return null;
    }
    const agentId = (0, normalize_text_js_1.normalizeText)(record.metadata?.agentId) ??
        (0, session_key_js_1.resolveAgentIdFromSessionKey)(record.targetSessionKey);
    if (!agentId) {
        return null;
    }
    return {
        channel: record.conversation.channel,
        accountId: (0, session_key_js_1.normalizeAccountId)(record.conversation.accountId),
        conversationId,
        parentConversationId: (0, normalize_text_js_1.normalizeText)(record.conversation.parentConversationId),
        agentId,
        acpAgentId: (0, normalize_text_js_1.normalizeText)(record.metadata?.acpAgentId),
        mode: normalizeMode(record.metadata?.mode),
        cwd: (0, normalize_text_js_1.normalizeText)(record.metadata?.cwd),
        backend: (0, normalize_text_js_1.normalizeText)(record.metadata?.backend),
        label: (0, normalize_text_js_1.normalizeText)(record.metadata?.label),
    };
}
function toResolvedConfiguredAcpBinding(record) {
    const spec = resolveConfiguredAcpBindingSpecFromRecord(record);
    if (!spec) {
        return null;
    }
    return {
        spec,
        record,
    };
}
