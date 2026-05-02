"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getHookSessionKeyPrefixError = exports.getHookSessionKeyRequestPolicyError = exports.getHookAgentPolicyError = exports.getHookChannelError = void 0;
exports.resolveHooksConfig = resolveHooksConfig;
exports.isSessionKeyAllowedByPrefix = isSessionKeyAllowedByPrefix;
exports.extractHookToken = extractHookToken;
exports.readJsonBody = readJsonBody;
exports.normalizeHookHeaders = normalizeHookHeaders;
exports.normalizeWakePayload = normalizeWakePayload;
exports.resolveHookChannel = resolveHookChannel;
exports.resolveHookDeliver = resolveHookDeliver;
exports.resolveHookIdempotencyKey = resolveHookIdempotencyKey;
exports.resolveHookTargetAgentId = resolveHookTargetAgentId;
exports.isHookAgentAllowed = isHookAgentAllowed;
exports.resolveHookSessionKey = resolveHookSessionKey;
exports.normalizeHookDispatchSessionKey = normalizeHookDispatchSessionKey;
exports.normalizeAgentPayload = normalizeAgentPayload;
const node_crypto_1 = require("node:crypto");
const agent_scope_config_js_1 = require("../agents/agent-scope-config.js");
const index_js_1 = require("../channels/plugins/index.js");
const http_body_js_1 = require("../infra/http-body.js");
const session_key_js_1 = require("../routing/session-key.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const message_channel_core_js_1 = require("../utils/message-channel-core.js");
const hooks_mapping_js_1 = require("./hooks-mapping.js");
const hooks_policy_js_1 = require("./hooks-policy.js");
const DEFAULT_HOOKS_PATH = "/hooks";
const DEFAULT_HOOKS_MAX_BODY_BYTES = 256 * 1024;
const MAX_HOOK_IDEMPOTENCY_KEY_LENGTH = 256;
function resolveHooksConfig(cfg) {
    if (cfg.hooks?.enabled !== true) {
        return null;
    }
    const token = (0, string_coerce_js_1.normalizeOptionalString)(cfg.hooks?.token);
    if (!token) {
        throw new Error("hooks.enabled requires hooks.token");
    }
    const rawPath = (0, string_coerce_js_1.normalizeOptionalString)(cfg.hooks?.path) || DEFAULT_HOOKS_PATH;
    const withSlash = rawPath.startsWith("/") ? rawPath : `/${rawPath}`;
    const trimmed = withSlash.length > 1 ? withSlash.replace(/\/+$/, "") : withSlash;
    if (trimmed === "/") {
        throw new Error("hooks.path may not be '/'");
    }
    const maxBodyBytes = cfg.hooks?.maxBodyBytes && cfg.hooks.maxBodyBytes > 0
        ? cfg.hooks.maxBodyBytes
        : DEFAULT_HOOKS_MAX_BODY_BYTES;
    const mappings = (0, hooks_mapping_js_1.resolveHookMappings)(cfg.hooks);
    const defaultAgentId = (0, agent_scope_config_js_1.resolveDefaultAgentId)(cfg);
    const knownAgentIds = resolveKnownAgentIds(cfg, defaultAgentId);
    const allowedAgentIds = (0, hooks_policy_js_1.resolveAllowedAgentIds)(cfg.hooks?.allowedAgentIds);
    const defaultSessionKey = resolveSessionKey(cfg.hooks?.defaultSessionKey);
    const allowedSessionKeyPrefixes = resolveAllowedSessionKeyPrefixes(cfg.hooks?.allowedSessionKeyPrefixes);
    if (defaultSessionKey &&
        allowedSessionKeyPrefixes &&
        !isSessionKeyAllowedByPrefix(defaultSessionKey, allowedSessionKeyPrefixes)) {
        throw new Error("hooks.defaultSessionKey must match hooks.allowedSessionKeyPrefixes");
    }
    if (!defaultSessionKey &&
        allowedSessionKeyPrefixes &&
        !isSessionKeyAllowedByPrefix("hook:example", allowedSessionKeyPrefixes)) {
        throw new Error("hooks.allowedSessionKeyPrefixes must include 'hook:' when hooks.defaultSessionKey is unset");
    }
    return {
        basePath: trimmed,
        token,
        maxBodyBytes,
        mappings,
        agentPolicy: {
            defaultAgentId,
            knownAgentIds,
            allowedAgentIds,
        },
        sessionPolicy: {
            defaultSessionKey,
            allowRequestSessionKey: cfg.hooks?.allowRequestSessionKey === true,
            allowedSessionKeyPrefixes,
        },
    };
}
function resolveKnownAgentIds(cfg, defaultAgentId) {
    const known = new Set((0, agent_scope_config_js_1.listAgentIds)(cfg));
    known.add(defaultAgentId);
    return known;
}
function resolveSessionKey(raw) {
    return (0, string_coerce_js_1.normalizeOptionalString)(raw);
}
function normalizeSessionKeyPrefix(raw) {
    const value = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(raw);
    return value ? value : undefined;
}
function resolveAllowedSessionKeyPrefixes(raw) {
    if (!Array.isArray(raw)) {
        return undefined;
    }
    const set = new Set();
    for (const prefix of raw) {
        const normalized = normalizeSessionKeyPrefix(prefix);
        if (!normalized) {
            continue;
        }
        set.add(normalized);
    }
    return set.size > 0 ? Array.from(set) : undefined;
}
function isSessionKeyAllowedByPrefix(sessionKey, prefixes) {
    const normalized = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(sessionKey);
    if (!normalized) {
        return false;
    }
    return prefixes.some((prefix) => normalized.startsWith(prefix));
}
function extractHookToken(req) {
    const auth = (0, string_coerce_js_1.normalizeOptionalString)(req.headers.authorization) ?? "";
    if ((0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(auth).startsWith("bearer ")) {
        const token = auth.slice(7).trim();
        if (token) {
            return token;
        }
    }
    const headerToken = (0, string_coerce_js_1.normalizeOptionalString)(req.headers["x-openclaw-token"]) ?? "";
    if (headerToken) {
        return headerToken;
    }
    return undefined;
}
async function readJsonBody(req, maxBytes) {
    const result = await (0, http_body_js_1.readJsonBodyWithLimit)(req, { maxBytes, emptyObjectOnEmpty: true });
    if (result.ok) {
        return result;
    }
    if (result.code === "PAYLOAD_TOO_LARGE") {
        return { ok: false, error: "payload too large" };
    }
    if (result.code === "REQUEST_BODY_TIMEOUT") {
        return { ok: false, error: "request body timeout" };
    }
    if (result.code === "CONNECTION_CLOSED") {
        return { ok: false, error: (0, http_body_js_1.requestBodyErrorToText)("CONNECTION_CLOSED") };
    }
    return { ok: false, error: result.error };
}
function normalizeHookHeaders(req) {
    const headers = {};
    for (const [key, value] of Object.entries(req.headers)) {
        const normalizedKey = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(key);
        if (typeof value === "string") {
            headers[normalizedKey] = value;
        }
        else if (Array.isArray(value) && value.length > 0) {
            headers[normalizedKey] = value.join(", ");
        }
    }
    return headers;
}
function normalizeWakePayload(payload) {
    const normalizedText = (0, string_coerce_js_1.normalizeOptionalString)(payload.text) ?? "";
    if (!normalizedText) {
        return { ok: false, error: "text required" };
    }
    const mode = payload.mode === "next-heartbeat" ? "next-heartbeat" : "now";
    return { ok: true, value: { text: normalizedText, mode } };
}
const listHookChannelValues = () => ["last", ...(0, index_js_1.listChannelPlugins)().map((plugin) => plugin.id)];
const getHookChannelSet = () => new Set(listHookChannelValues());
const getHookChannelError = () => `channel must be ${listHookChannelValues().join("|")}`;
exports.getHookChannelError = getHookChannelError;
function resolveHookChannel(raw) {
    if (raw === undefined) {
        return "last";
    }
    if (typeof raw !== "string") {
        return null;
    }
    const normalized = (0, message_channel_core_js_1.normalizeMessageChannel)(raw);
    if (!normalized || !getHookChannelSet().has(normalized)) {
        return null;
    }
    return normalized;
}
function resolveHookDeliver(raw) {
    return raw !== false;
}
function resolveOptionalHookIdempotencyKey(raw) {
    if (typeof raw !== "string") {
        return undefined;
    }
    const trimmed = raw.trim();
    if (!trimmed || trimmed.length > MAX_HOOK_IDEMPOTENCY_KEY_LENGTH) {
        return undefined;
    }
    return trimmed;
}
function resolveHookIdempotencyKey(params) {
    return (resolveOptionalHookIdempotencyKey(params.headers?.["idempotency-key"]) ||
        resolveOptionalHookIdempotencyKey(params.headers?.["x-openclaw-idempotency-key"]) ||
        resolveOptionalHookIdempotencyKey(params.payload.idempotencyKey));
}
function resolveHookTargetAgentId(hooksConfig, agentId) {
    const raw = (0, string_coerce_js_1.normalizeOptionalString)(agentId);
    if (!raw) {
        return undefined;
    }
    const normalized = (0, session_key_js_1.normalizeAgentId)(raw);
    if (hooksConfig.agentPolicy.knownAgentIds.has(normalized)) {
        return normalized;
    }
    return hooksConfig.agentPolicy.defaultAgentId;
}
function isHookAgentAllowed(hooksConfig, agentId) {
    // Keep backwards compatibility for callers that omit agentId.
    const raw = (0, string_coerce_js_1.normalizeOptionalString)(agentId);
    if (!raw) {
        return true;
    }
    const allowed = hooksConfig.agentPolicy.allowedAgentIds;
    if (allowed === undefined) {
        return true;
    }
    const resolved = resolveHookTargetAgentId(hooksConfig, raw);
    return resolved ? allowed.has(resolved) : false;
}
const getHookAgentPolicyError = () => "agentId is not allowed by hooks.allowedAgentIds";
exports.getHookAgentPolicyError = getHookAgentPolicyError;
const getHookSessionKeyRequestPolicyError = () => "sessionKey is disabled for external /hooks/agent payloads; set hooks.allowRequestSessionKey=true to enable";
exports.getHookSessionKeyRequestPolicyError = getHookSessionKeyRequestPolicyError;
const getHookSessionKeyPrefixError = (prefixes) => `sessionKey must start with one of: ${prefixes.join(", ")}`;
exports.getHookSessionKeyPrefixError = getHookSessionKeyPrefixError;
function resolveHookSessionKey(params) {
    const requested = resolveSessionKey(params.sessionKey);
    if (requested) {
        if (params.source === "request" && !params.hooksConfig.sessionPolicy.allowRequestSessionKey) {
            return { ok: false, error: (0, exports.getHookSessionKeyRequestPolicyError)() };
        }
        const allowedPrefixes = params.hooksConfig.sessionPolicy.allowedSessionKeyPrefixes;
        if (allowedPrefixes && !isSessionKeyAllowedByPrefix(requested, allowedPrefixes)) {
            return { ok: false, error: (0, exports.getHookSessionKeyPrefixError)(allowedPrefixes) };
        }
        return { ok: true, value: requested };
    }
    const defaultSessionKey = params.hooksConfig.sessionPolicy.defaultSessionKey;
    if (defaultSessionKey) {
        return { ok: true, value: defaultSessionKey };
    }
    const generated = `hook:${(params.idFactory ?? node_crypto_1.randomUUID)()}`;
    const allowedPrefixes = params.hooksConfig.sessionPolicy.allowedSessionKeyPrefixes;
    if (allowedPrefixes && !isSessionKeyAllowedByPrefix(generated, allowedPrefixes)) {
        return { ok: false, error: (0, exports.getHookSessionKeyPrefixError)(allowedPrefixes) };
    }
    return { ok: true, value: generated };
}
function normalizeHookDispatchSessionKey(params) {
    const trimmed = (0, string_coerce_js_1.normalizeOptionalString)(params.sessionKey) ?? "";
    if (!trimmed || !params.targetAgentId) {
        return trimmed;
    }
    const parsed = (0, session_key_js_1.parseAgentSessionKey)(trimmed);
    if (!parsed) {
        return trimmed;
    }
    const targetAgentId = (0, session_key_js_1.normalizeAgentId)(params.targetAgentId);
    return `agent:${targetAgentId}:${parsed.rest}`;
}
function normalizeAgentPayload(payload) {
    const message = (0, string_coerce_js_1.normalizeOptionalString)(payload.message) ?? "";
    if (!message) {
        return { ok: false, error: "message required" };
    }
    const nameRaw = payload.name;
    const name = (0, string_coerce_js_1.normalizeOptionalString)(nameRaw) ?? "Hook";
    const agentIdRaw = payload.agentId;
    const agentId = (0, string_coerce_js_1.normalizeOptionalString)(agentIdRaw);
    const idempotencyKey = resolveOptionalHookIdempotencyKey(payload.idempotencyKey);
    const wakeMode = payload.wakeMode === "next-heartbeat" ? "next-heartbeat" : "now";
    const sessionKeyRaw = payload.sessionKey;
    const sessionKey = (0, string_coerce_js_1.normalizeOptionalString)(sessionKeyRaw);
    const channel = resolveHookChannel(payload.channel);
    if (!channel) {
        return { ok: false, error: (0, exports.getHookChannelError)() };
    }
    const toRaw = payload.to;
    const to = (0, string_coerce_js_1.normalizeOptionalString)(toRaw);
    const modelRaw = payload.model;
    const model = (0, string_coerce_js_1.normalizeOptionalString)(modelRaw);
    if (modelRaw !== undefined && !model) {
        return { ok: false, error: "model required" };
    }
    const deliver = resolveHookDeliver(payload.deliver);
    const thinkingRaw = payload.thinking;
    const thinking = (0, string_coerce_js_1.normalizeOptionalString)(thinkingRaw);
    const timeoutRaw = payload.timeoutSeconds;
    const timeoutSeconds = typeof timeoutRaw === "number" && Number.isFinite(timeoutRaw) && timeoutRaw > 0
        ? Math.floor(timeoutRaw)
        : undefined;
    return {
        ok: true,
        value: {
            message,
            name,
            agentId,
            idempotencyKey,
            wakeMode,
            sessionKey,
            deliver,
            channel,
            to,
            model,
            thinking,
            timeoutSeconds,
        },
    };
}
