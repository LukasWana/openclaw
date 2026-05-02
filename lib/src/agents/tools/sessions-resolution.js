"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.__testing = exports.normalizeOptionalKey = exports.looksLikeSessionId = void 0;
exports.resolveMainSessionAlias = resolveMainSessionAlias;
exports.resolveDisplaySessionKey = resolveDisplaySessionKey;
exports.resolveInternalSessionKey = resolveInternalSessionKey;
exports.listSpawnedSessionKeys = listSpawnedSessionKeys;
exports.isRequesterSpawnedSessionVisible = isRequesterSpawnedSessionVisible;
exports.shouldVerifyRequesterSpawnedSessionVisibility = shouldVerifyRequesterSpawnedSessionVisibility;
exports.isResolvedSessionVisibleToRequester = isResolvedSessionVisibleToRequester;
exports.looksLikeSessionKey = looksLikeSessionKey;
exports.shouldResolveSessionIdInput = shouldResolveSessionIdInput;
exports.resolveSessionReference = resolveSessionReference;
exports.resolveVisibleSessionReference = resolveVisibleSessionReference;
const call_js_1 = require("../../gateway/call.js");
const errors_js_1 = require("../../infra/errors.js");
const session_key_js_1 = require("../../routing/session-key.js");
const session_id_js_1 = require("../../sessions/session-id.js");
Object.defineProperty(exports, "looksLikeSessionId", { enumerable: true, get: function () { return session_id_js_1.looksLikeSessionId; } });
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const defaultSessionsResolutionDeps = {
    callGateway: call_js_1.callGateway,
};
let sessionsResolutionDeps = defaultSessionsResolutionDeps;
function resolveMainSessionAlias(cfg) {
    const mainKey = (0, session_key_js_1.normalizeMainKey)(cfg.session?.mainKey);
    const scope = cfg.session?.scope ?? "per-sender";
    const alias = scope === "global" ? "global" : mainKey;
    return { mainKey, alias, scope };
}
function resolveDisplaySessionKey(params) {
    if (params.key === params.alias) {
        return "main";
    }
    if (params.key === params.mainKey) {
        return "main";
    }
    return params.key;
}
function resolveInternalSessionKey(params) {
    if (params.key === "current") {
        return params.requesterInternalKey ?? params.key;
    }
    if (params.key === "main") {
        return params.alias;
    }
    return params.key;
}
async function listSpawnedSessionKeys(params) {
    const limit = typeof params.limit === "number" && Number.isFinite(params.limit)
        ? Math.max(1, Math.floor(params.limit))
        : undefined;
    try {
        const list = await sessionsResolutionDeps.callGateway({
            method: "sessions.list",
            params: {
                includeGlobal: false,
                includeUnknown: false,
                ...(limit !== undefined ? { limit } : {}),
                spawnedBy: params.requesterSessionKey,
            },
        });
        const sessions = Array.isArray(list?.sessions) ? list.sessions : [];
        const keys = sessions.map((entry) => (0, string_coerce_js_1.normalizeOptionalString)(entry?.key) ?? "").filter(Boolean);
        return new Set(keys);
    }
    catch {
        return new Set();
    }
}
async function isRequesterSpawnedSessionVisible(params) {
    if (params.requesterSessionKey === params.targetSessionKey) {
        return true;
    }
    try {
        const resolved = await sessionsResolutionDeps.callGateway({
            method: "sessions.resolve",
            params: {
                key: params.targetSessionKey,
                spawnedBy: params.requesterSessionKey,
            },
        });
        if (typeof resolved?.key === "string" && resolved.key.trim() === params.targetSessionKey) {
            return true;
        }
    }
    catch {
        // Fall back to the spawned-session listing path below.
    }
    const keys = await listSpawnedSessionKeys({
        requesterSessionKey: params.requesterSessionKey,
        limit: params.limit,
    });
    return keys.has(params.targetSessionKey);
}
function shouldVerifyRequesterSpawnedSessionVisibility(params) {
    return (params.restrictToSpawned &&
        !params.resolvedViaSessionId &&
        params.requesterSessionKey !== params.targetSessionKey);
}
async function isResolvedSessionVisibleToRequester(params) {
    if (!shouldVerifyRequesterSpawnedSessionVisibility({
        requesterSessionKey: params.requesterSessionKey,
        targetSessionKey: params.targetSessionKey,
        restrictToSpawned: params.restrictToSpawned,
        resolvedViaSessionId: params.resolvedViaSessionId,
    })) {
        return true;
    }
    return await isRequesterSpawnedSessionVisible({
        requesterSessionKey: params.requesterSessionKey,
        targetSessionKey: params.targetSessionKey,
        limit: params.limit,
    });
}
function looksLikeSessionKey(value) {
    const raw = (0, string_coerce_js_1.normalizeOptionalString)(value) ?? "";
    if (!raw) {
        return false;
    }
    // These are canonical key shapes that should never be treated as sessionIds.
    if (raw === "main" || raw === "global" || raw === "unknown" || raw === "current") {
        return true;
    }
    if ((0, session_key_js_1.isAcpSessionKey)(raw)) {
        return true;
    }
    if (raw.startsWith("agent:")) {
        return true;
    }
    if (raw.startsWith("cron:") || raw.startsWith("hook:")) {
        return true;
    }
    if (raw.startsWith("node-") || raw.startsWith("node:")) {
        return true;
    }
    if (raw.includes(":group:") || raw.includes(":channel:")) {
        return true;
    }
    return false;
}
function shouldResolveSessionIdInput(value) {
    // Treat anything that doesn't look like a well-formed key as a sessionId candidate.
    return (0, session_id_js_1.looksLikeSessionId)(value) || !looksLikeSessionKey(value);
}
function buildResolvedSessionReference(params) {
    return {
        ok: true,
        key: params.key,
        displayKey: resolveDisplaySessionKey({
            key: params.key,
            alias: params.alias,
            mainKey: params.mainKey,
        }),
        resolvedViaSessionId: params.resolvedViaSessionId,
    };
}
function buildSessionIdResolveParams(params) {
    return {
        sessionId: params.sessionId,
        spawnedBy: params.restrictToSpawned ? params.requesterInternalKey : undefined,
        includeGlobal: !params.restrictToSpawned,
        includeUnknown: !params.restrictToSpawned,
    };
}
async function callGatewayResolveSessionId(params) {
    const result = await sessionsResolutionDeps.callGateway({
        method: "sessions.resolve",
        params: buildSessionIdResolveParams(params),
    });
    const key = (0, string_coerce_js_1.normalizeOptionalString)(result?.key) ?? "";
    if (!key) {
        throw new Error(`Session not found: ${params.sessionId} (use the full sessionKey from sessions_list)`);
    }
    return key;
}
async function resolveSessionKeyFromSessionId(params) {
    try {
        // Resolve via gateway so we respect store routing and visibility rules.
        const key = await callGatewayResolveSessionId(params);
        return buildResolvedSessionReference({
            key,
            alias: params.alias,
            mainKey: params.mainKey,
            resolvedViaSessionId: true,
        });
    }
    catch (err) {
        if (params.restrictToSpawned) {
            return {
                ok: false,
                status: "forbidden",
                error: `Session not visible from this sandboxed agent session: ${params.sessionId}`,
            };
        }
        const message = (0, errors_js_1.formatErrorMessage)(err);
        return {
            ok: false,
            status: "error",
            error: message ||
                `Session not found: ${params.sessionId} (use the full sessionKey from sessions_list)`,
        };
    }
}
async function resolveSessionKeyFromKey(params) {
    try {
        // Try key-based resolution first so non-standard keys keep working.
        const result = await sessionsResolutionDeps.callGateway({
            method: "sessions.resolve",
            params: {
                key: params.key,
                spawnedBy: params.restrictToSpawned ? params.requesterInternalKey : undefined,
            },
        });
        const key = (0, string_coerce_js_1.normalizeOptionalString)(result?.key) ?? "";
        if (!key) {
            return null;
        }
        return buildResolvedSessionReference({
            key,
            alias: params.alias,
            mainKey: params.mainKey,
            resolvedViaSessionId: false,
        });
    }
    catch {
        return null;
    }
}
async function tryResolveSessionKeyFromSessionId(params) {
    try {
        const key = await callGatewayResolveSessionId(params);
        return buildResolvedSessionReference({
            key,
            alias: params.alias,
            mainKey: params.mainKey,
            resolvedViaSessionId: true,
        });
    }
    catch {
        return null;
    }
}
async function resolveSessionReferenceByKeyOrSessionId(params) {
    if (!params.skipKeyLookup) {
        // Prefer key resolution to avoid misclassifying custom keys as sessionIds.
        const resolvedByKey = await resolveSessionKeyFromKey({
            key: params.raw,
            alias: params.alias,
            mainKey: params.mainKey,
            requesterInternalKey: params.requesterInternalKey,
            restrictToSpawned: params.restrictToSpawned,
        });
        if (resolvedByKey) {
            return resolvedByKey;
        }
    }
    if (!(params.forceSessionIdLookup || shouldResolveSessionIdInput(params.raw))) {
        return null;
    }
    if (params.allowUnresolvedSessionId) {
        return await tryResolveSessionKeyFromSessionId({
            sessionId: params.raw,
            alias: params.alias,
            mainKey: params.mainKey,
            requesterInternalKey: params.requesterInternalKey,
            restrictToSpawned: params.restrictToSpawned,
        });
    }
    return await resolveSessionKeyFromSessionId({
        sessionId: params.raw,
        alias: params.alias,
        mainKey: params.mainKey,
        requesterInternalKey: params.requesterInternalKey,
        restrictToSpawned: params.restrictToSpawned,
    });
}
async function resolveSessionReference(params) {
    const rawInput = params.sessionKey.trim();
    if (rawInput === "current") {
        const resolvedCurrent = await resolveSessionReferenceByKeyOrSessionId({
            raw: rawInput,
            alias: params.alias,
            mainKey: params.mainKey,
            requesterInternalKey: params.requesterInternalKey,
            restrictToSpawned: params.restrictToSpawned,
            allowUnresolvedSessionId: true,
            skipKeyLookup: params.restrictToSpawned,
            forceSessionIdLookup: true,
        });
        if (resolvedCurrent) {
            return resolvedCurrent;
        }
    }
    const raw = rawInput === "current" && params.requesterInternalKey ? params.requesterInternalKey : rawInput;
    if (shouldResolveSessionIdInput(raw)) {
        const resolvedByGateway = await resolveSessionReferenceByKeyOrSessionId({
            raw,
            alias: params.alias,
            mainKey: params.mainKey,
            requesterInternalKey: params.requesterInternalKey,
            restrictToSpawned: params.restrictToSpawned,
            allowUnresolvedSessionId: false,
        });
        if (resolvedByGateway) {
            return resolvedByGateway;
        }
    }
    const resolvedKey = resolveInternalSessionKey({
        key: raw,
        alias: params.alias,
        mainKey: params.mainKey,
        requesterInternalKey: params.requesterInternalKey,
    });
    const displayKey = resolveDisplaySessionKey({
        key: resolvedKey,
        alias: params.alias,
        mainKey: params.mainKey,
    });
    return { ok: true, key: resolvedKey, displayKey, resolvedViaSessionId: false };
}
async function resolveVisibleSessionReference(params) {
    const resolvedKey = params.resolvedSession.key;
    const displayKey = params.resolvedSession.displayKey;
    const visible = await isResolvedSessionVisibleToRequester({
        requesterSessionKey: params.requesterSessionKey,
        targetSessionKey: resolvedKey,
        restrictToSpawned: params.restrictToSpawned,
        resolvedViaSessionId: params.resolvedSession.resolvedViaSessionId,
    });
    if (!visible) {
        return {
            ok: false,
            status: "forbidden",
            error: `Session not visible from this sandboxed agent session: ${params.visibilitySessionKey}`,
            displayKey,
        };
    }
    return { ok: true, key: resolvedKey, displayKey };
}
exports.normalizeOptionalKey = string_coerce_js_1.normalizeOptionalString;
exports.__testing = {
    setDepsForTest(overrides) {
        sessionsResolutionDeps = overrides
            ? {
                ...defaultSessionsResolutionDeps,
                ...overrides,
            }
            : defaultSessionsResolutionDeps;
    },
};
