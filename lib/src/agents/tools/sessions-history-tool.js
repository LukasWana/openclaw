"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createSessionsHistoryTool = createSessionsHistoryTool;
const typebox_1 = require("@sinclair/typebox");
const config_js_1 = require("../../config/config.js");
const call_js_1 = require("../../gateway/call.js");
const session_utils_fs_js_1 = require("../../gateway/session-utils.fs.js");
const json_utf8_bytes_js_1 = require("../../infra/json-utf8-bytes.js");
const redact_js_1 = require("../../logging/redact.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const utils_js_1 = require("../../utils.js");
const tool_description_presets_js_1 = require("../tool-description-presets.js");
const common_js_1 = require("./common.js");
const sessions_helpers_js_1 = require("./sessions-helpers.js");
const SessionsHistoryToolSchema = typebox_1.Type.Object({
    sessionKey: typebox_1.Type.String(),
    limit: typebox_1.Type.Optional(typebox_1.Type.Number({ minimum: 1 })),
    includeTools: typebox_1.Type.Optional(typebox_1.Type.Boolean()),
});
const SESSIONS_HISTORY_MAX_BYTES = 80 * 1024;
const SESSIONS_HISTORY_TEXT_MAX_CHARS = 4000;
// sandbox policy handling is shared with sessions-list-tool via sessions-helpers.ts
function truncateHistoryText(text) {
    // Redact credentials, API keys, tokens before returning session history.
    // Prevents sensitive data leakage via sessions_history tool (OC-07).
    const sanitized = (0, redact_js_1.redactSensitiveText)(text);
    const redacted = sanitized !== text;
    if (sanitized.length <= SESSIONS_HISTORY_TEXT_MAX_CHARS) {
        return { text: sanitized, truncated: false, redacted };
    }
    const cut = (0, utils_js_1.truncateUtf16Safe)(sanitized, SESSIONS_HISTORY_TEXT_MAX_CHARS);
    return { text: `${cut}\n…(truncated)…`, truncated: true, redacted };
}
function sanitizeHistoryContentBlock(block) {
    if (!block || typeof block !== "object") {
        return { block, truncated: false, redacted: false };
    }
    const entry = { ...block };
    let truncated = false;
    let redacted = false;
    const type = typeof entry.type === "string" ? entry.type : "";
    if (typeof entry.text === "string") {
        const res = truncateHistoryText(entry.text);
        entry.text = res.text;
        truncated || (truncated = res.truncated);
        redacted || (redacted = res.redacted);
    }
    if (type === "thinking") {
        if (typeof entry.thinking === "string") {
            const res = truncateHistoryText(entry.thinking);
            entry.thinking = res.text;
            truncated || (truncated = res.truncated);
            redacted || (redacted = res.redacted);
        }
        // The encrypted signature can be extremely large and is not useful for history recall.
        if ("thinkingSignature" in entry) {
            delete entry.thinkingSignature;
            truncated = true;
        }
    }
    if (typeof entry.partialJson === "string") {
        const res = truncateHistoryText(entry.partialJson);
        entry.partialJson = res.text;
        truncated || (truncated = res.truncated);
        redacted || (redacted = res.redacted);
    }
    if (type === "image") {
        const data = (0, string_coerce_js_1.readStringValue)(entry.data);
        const bytes = data ? data.length : undefined;
        if ("data" in entry) {
            delete entry.data;
            truncated = true;
        }
        entry.omitted = true;
        if (bytes !== undefined) {
            entry.bytes = bytes;
        }
    }
    return { block: entry, truncated, redacted };
}
function sanitizeHistoryMessage(message) {
    if (!message || typeof message !== "object") {
        return { message, truncated: false, redacted: false };
    }
    const entry = { ...message };
    let truncated = false;
    let redacted = false;
    // Tool result details often contain very large nested payloads.
    if ("details" in entry) {
        delete entry.details;
        truncated = true;
    }
    if ("usage" in entry) {
        delete entry.usage;
        truncated = true;
    }
    if ("cost" in entry) {
        delete entry.cost;
        truncated = true;
    }
    if (typeof entry.content === "string") {
        const res = truncateHistoryText(entry.content);
        entry.content = res.text;
        truncated || (truncated = res.truncated);
        redacted || (redacted = res.redacted);
    }
    else if (Array.isArray(entry.content)) {
        const updated = entry.content.map((block) => sanitizeHistoryContentBlock(block));
        entry.content = updated.map((item) => item.block);
        truncated || (truncated = updated.some((item) => item.truncated));
        redacted || (redacted = updated.some((item) => item.redacted));
    }
    if (typeof entry.text === "string") {
        const res = truncateHistoryText(entry.text);
        entry.text = res.text;
        truncated || (truncated = res.truncated);
        redacted || (redacted = res.redacted);
    }
    return { message: entry, truncated, redacted };
}
function enforceSessionsHistoryHardCap(params) {
    if (params.bytes <= params.maxBytes) {
        return { items: params.items, bytes: params.bytes, hardCapped: false };
    }
    const last = params.items.at(-1);
    const lastOnly = last ? [last] : [];
    const lastBytes = (0, json_utf8_bytes_js_1.jsonUtf8Bytes)(lastOnly);
    if (lastBytes <= params.maxBytes) {
        return { items: lastOnly, bytes: lastBytes, hardCapped: true };
    }
    const placeholder = [
        {
            role: "assistant",
            content: "[sessions_history omitted: message too large]",
        },
    ];
    return { items: placeholder, bytes: (0, json_utf8_bytes_js_1.jsonUtf8Bytes)(placeholder), hardCapped: true };
}
function createSessionsHistoryTool(opts) {
    return {
        label: "Session History",
        name: "sessions_history",
        displaySummary: tool_description_presets_js_1.SESSIONS_HISTORY_TOOL_DISPLAY_SUMMARY,
        description: (0, tool_description_presets_js_1.describeSessionsHistoryTool)(),
        parameters: SessionsHistoryToolSchema,
        execute: async (_toolCallId, args) => {
            const params = args;
            const gatewayCall = opts?.callGateway ?? call_js_1.callGateway;
            const sessionKeyParam = (0, common_js_1.readStringParam)(params, "sessionKey", {
                required: true,
            });
            const cfg = opts?.config ?? (0, config_js_1.loadConfig)();
            const { mainKey, alias, effectiveRequesterKey, restrictToSpawned } = (0, sessions_helpers_js_1.resolveSandboxedSessionToolContext)({
                cfg,
                agentSessionKey: opts?.agentSessionKey,
                sandboxed: opts?.sandboxed,
            });
            const resolvedSession = await (0, sessions_helpers_js_1.resolveSessionReference)({
                sessionKey: sessionKeyParam,
                alias,
                mainKey,
                requesterInternalKey: effectiveRequesterKey,
                restrictToSpawned,
            });
            if (!resolvedSession.ok) {
                return (0, common_js_1.jsonResult)({ status: resolvedSession.status, error: resolvedSession.error });
            }
            const visibleSession = await (0, sessions_helpers_js_1.resolveVisibleSessionReference)({
                resolvedSession,
                requesterSessionKey: effectiveRequesterKey,
                restrictToSpawned,
                visibilitySessionKey: sessionKeyParam,
            });
            if (!visibleSession.ok) {
                return (0, common_js_1.jsonResult)({
                    status: visibleSession.status,
                    error: visibleSession.error,
                });
            }
            // From here on, use the canonical key (sessionId inputs already resolved).
            const resolvedKey = visibleSession.key;
            const displayKey = visibleSession.displayKey;
            const a2aPolicy = (0, sessions_helpers_js_1.createAgentToAgentPolicy)(cfg);
            const visibility = (0, sessions_helpers_js_1.resolveEffectiveSessionToolsVisibility)({
                cfg,
                sandboxed: opts?.sandboxed === true,
            });
            const visibilityGuard = await (0, sessions_helpers_js_1.createSessionVisibilityGuard)({
                action: "history",
                requesterSessionKey: effectiveRequesterKey,
                visibility,
                a2aPolicy,
            });
            const access = visibilityGuard.check(resolvedKey);
            if (!access.allowed) {
                return (0, common_js_1.jsonResult)({
                    status: access.status,
                    error: access.error,
                });
            }
            const limit = typeof params.limit === "number" && Number.isFinite(params.limit)
                ? Math.max(1, Math.floor(params.limit))
                : undefined;
            const includeTools = Boolean(params.includeTools);
            const result = await gatewayCall({
                method: "chat.history",
                params: { sessionKey: resolvedKey, limit },
            });
            const rawMessages = Array.isArray(result?.messages) ? result.messages : [];
            const selectedMessages = includeTools ? rawMessages : (0, sessions_helpers_js_1.stripToolMessages)(rawMessages);
            const sanitizedMessages = selectedMessages.map((message) => sanitizeHistoryMessage(message));
            const contentTruncated = sanitizedMessages.some((entry) => entry.truncated);
            const contentRedacted = sanitizedMessages.some((entry) => entry.redacted);
            const cappedMessages = (0, session_utils_fs_js_1.capArrayByJsonBytes)(sanitizedMessages.map((entry) => entry.message), SESSIONS_HISTORY_MAX_BYTES);
            const droppedMessages = cappedMessages.items.length < selectedMessages.length;
            const hardened = enforceSessionsHistoryHardCap({
                items: cappedMessages.items,
                bytes: cappedMessages.bytes,
                maxBytes: SESSIONS_HISTORY_MAX_BYTES,
            });
            return (0, common_js_1.jsonResult)({
                sessionKey: displayKey,
                messages: hardened.items,
                truncated: droppedMessages || contentTruncated || hardened.hardCapped,
                droppedMessages: droppedMessages || hardened.hardCapped,
                contentTruncated,
                contentRedacted,
                bytes: hardened.bytes,
            });
        },
    };
}
