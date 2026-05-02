"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveSessionKeyFromResolveParams = resolveSessionKeyFromResolveParams;
const sessions_js_1 = require("../config/sessions.js");
const session_label_js_1 = require("../sessions/session-label.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const index_js_1 = require("./protocol/index.js");
const session_utils_js_1 = require("./session-utils.js");
function resolveSessionVisibilityFilterOptions(p) {
    return {
        includeGlobal: p.includeGlobal === true,
        includeUnknown: p.includeUnknown === true,
        spawnedBy: p.spawnedBy,
        agentId: p.agentId,
    };
}
function noSessionFoundResult(key) {
    return {
        ok: false,
        error: (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, `No session found: ${key}`),
    };
}
function isResolvedSessionKeyVisible(params) {
    if (typeof params.p.spawnedBy !== "string" || params.p.spawnedBy.trim().length === 0) {
        return true;
    }
    return (0, session_utils_js_1.listSessionsFromStore)({
        cfg: params.cfg,
        storePath: params.storePath,
        store: params.store,
        opts: resolveSessionVisibilityFilterOptions(params.p),
    }).sessions.some((session) => session.key === params.key);
}
async function resolveSessionKeyFromResolveParams(params) {
    const { cfg, p } = params;
    const key = (0, string_coerce_js_1.normalizeOptionalString)(p.key) ?? "";
    const hasKey = key.length > 0;
    const sessionId = (0, string_coerce_js_1.normalizeOptionalString)(p.sessionId) ?? "";
    const hasSessionId = sessionId.length > 0;
    const hasLabel = ((0, string_coerce_js_1.normalizeOptionalString)(p.label) ?? "").length > 0;
    const selectionCount = [hasKey, hasSessionId, hasLabel].filter(Boolean).length;
    if (selectionCount > 1) {
        return {
            ok: false,
            error: (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, "Provide either key, sessionId, or label (not multiple)"),
        };
    }
    if (selectionCount === 0) {
        return {
            ok: false,
            error: (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, "Either key, sessionId, or label is required"),
        };
    }
    if (hasKey) {
        const target = (0, session_utils_js_1.resolveGatewaySessionStoreTarget)({ cfg, key });
        const store = (0, sessions_js_1.loadSessionStore)(target.storePath);
        if (store[target.canonicalKey]) {
            if (!isResolvedSessionKeyVisible({
                cfg,
                p,
                storePath: target.storePath,
                store,
                key: target.canonicalKey,
            })) {
                return noSessionFoundResult(key);
            }
            return { ok: true, key: target.canonicalKey };
        }
        const legacyKey = target.storeKeys.find((candidate) => store[candidate]);
        if (!legacyKey) {
            return noSessionFoundResult(key);
        }
        await (0, sessions_js_1.updateSessionStore)(target.storePath, (s) => {
            const { primaryKey } = (0, session_utils_js_1.migrateAndPruneGatewaySessionStoreKey)({ cfg, key, store: s });
            if (!s[primaryKey] && s[legacyKey]) {
                s[primaryKey] = s[legacyKey];
            }
        });
        if (!isResolvedSessionKeyVisible({
            cfg,
            p,
            storePath: target.storePath,
            store: (0, sessions_js_1.loadSessionStore)(target.storePath),
            key: target.canonicalKey,
        })) {
            return noSessionFoundResult(key);
        }
        return { ok: true, key: target.canonicalKey };
    }
    if (hasSessionId) {
        const { storePath, store } = (0, session_utils_js_1.loadCombinedSessionStoreForGateway)(cfg);
        const list = (0, session_utils_js_1.listSessionsFromStore)({
            cfg,
            storePath,
            store,
            opts: {
                includeGlobal: p.includeGlobal === true,
                includeUnknown: p.includeUnknown === true,
                spawnedBy: p.spawnedBy,
                agentId: p.agentId,
            },
        });
        const matches = list.sessions.filter((session) => session.sessionId === sessionId || session.key === sessionId);
        if (matches.length === 0) {
            return {
                ok: false,
                error: (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, `No session found: ${sessionId}`),
            };
        }
        if (matches.length > 1) {
            const keys = matches.map((session) => session.key).join(", ");
            return {
                ok: false,
                error: (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, `Multiple sessions found for sessionId: ${sessionId} (${keys})`),
            };
        }
        return { ok: true, key: matches[0].key };
    }
    const parsedLabel = (0, session_label_js_1.parseSessionLabel)(p.label);
    if (!parsedLabel.ok) {
        return {
            ok: false,
            error: (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, parsedLabel.error),
        };
    }
    const { storePath, store } = (0, session_utils_js_1.loadCombinedSessionStoreForGateway)(cfg);
    const list = (0, session_utils_js_1.listSessionsFromStore)({
        cfg,
        storePath,
        store,
        opts: {
            includeGlobal: p.includeGlobal === true,
            includeUnknown: p.includeUnknown === true,
            label: parsedLabel.label,
            agentId: p.agentId,
            spawnedBy: p.spawnedBy,
            limit: 2,
        },
    });
    if (list.sessions.length === 0) {
        return {
            ok: false,
            error: (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, `No session found with label: ${parsedLabel.label}`),
        };
    }
    if (list.sessions.length > 1) {
        const keys = list.sessions.map((s) => s.key).join(", ");
        return {
            ok: false,
            error: (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, `Multiple sessions found with label: ${parsedLabel.label} (${keys})`),
        };
    }
    return { ok: true, key: list.sessions[0].key };
}
