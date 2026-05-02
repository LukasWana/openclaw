"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.clearSessionTranscriptKeyCacheForTests = clearSessionTranscriptKeyCacheForTests;
exports.resolveSessionKeyForTranscriptFile = resolveSessionKeyForTranscriptFile;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const config_js_1 = require("../config/config.js");
const session_key_js_1 = require("../routing/session-key.js");
const session_id_resolution_js_1 = require("../sessions/session-id-resolution.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const session_utils_js_1 = require("./session-utils.js");
const TRANSCRIPT_SESSION_KEY_CACHE = new Map();
const TRANSCRIPT_SESSION_KEY_CACHE_MAX = 256;
function resolveTranscriptPathForComparison(value) {
    const trimmed = (0, string_coerce_js_1.normalizeOptionalString)(value);
    if (!trimmed) {
        return undefined;
    }
    const resolved = node_path_1.default.resolve(trimmed);
    try {
        return node_fs_1.default.realpathSync(resolved);
    }
    catch {
        return resolved;
    }
}
function sessionKeyMatchesTranscriptPath(params) {
    const entry = params.store[params.key];
    if (!entry?.sessionId) {
        return false;
    }
    const target = (0, session_utils_js_1.resolveGatewaySessionStoreTarget)({
        cfg: params.cfg,
        key: params.key,
        scanLegacyKeys: false,
        store: params.store,
    });
    const sessionAgentId = (0, session_key_js_1.normalizeAgentId)(target.agentId);
    return (0, session_utils_js_1.resolveSessionTranscriptCandidates)(entry.sessionId, target.storePath, entry.sessionFile, sessionAgentId).some((candidate) => resolveTranscriptPathForComparison(candidate) === params.targetPath);
}
function clearSessionTranscriptKeyCacheForTests() {
    TRANSCRIPT_SESSION_KEY_CACHE.clear();
}
function resolveSessionKeyForTranscriptFile(sessionFile) {
    const targetPath = resolveTranscriptPathForComparison(sessionFile);
    if (!targetPath) {
        return undefined;
    }
    const cfg = (0, config_js_1.loadConfig)();
    const { store } = (0, session_utils_js_1.loadCombinedSessionStoreForGateway)(cfg);
    const cachedKey = TRANSCRIPT_SESSION_KEY_CACHE.get(targetPath);
    if (cachedKey &&
        sessionKeyMatchesTranscriptPath({
            cfg,
            store,
            key: cachedKey,
            targetPath,
        })) {
        return cachedKey;
    }
    const matchingEntries = [];
    for (const [key, entry] of Object.entries(store)) {
        if (!entry?.sessionId || key === cachedKey) {
            continue;
        }
        if (sessionKeyMatchesTranscriptPath({
            cfg,
            store,
            key,
            targetPath,
        })) {
            matchingEntries.push([key, entry]);
        }
    }
    if (matchingEntries.length > 0) {
        const matchesBySessionId = new Map();
        for (const entry of matchingEntries) {
            const sessionId = entry[1].sessionId;
            if (!sessionId) {
                continue;
            }
            const group = matchesBySessionId.get(sessionId);
            if (group) {
                group.push(entry);
            }
            else {
                matchesBySessionId.set(sessionId, [entry]);
            }
        }
        const resolvedMatches = Array.from(matchesBySessionId.entries())
            .map(([sessionId, matches]) => {
            const resolvedKey = (0, session_id_resolution_js_1.resolvePreferredSessionKeyForSessionIdMatches)(matches, sessionId) ?? matches[0]?.[0];
            const resolvedEntry = resolvedKey
                ? matches.find(([key]) => key === resolvedKey)?.[1]
                : undefined;
            return resolvedKey && resolvedEntry
                ? {
                    key: resolvedKey,
                    updatedAt: resolvedEntry.updatedAt ?? 0,
                }
                : undefined;
        })
            .filter((match) => match !== undefined);
        const sortedResolvedMatches = [...resolvedMatches].toSorted((a, b) => b.updatedAt - a.updatedAt);
        const [freshestMatch, secondFreshestMatch] = sortedResolvedMatches;
        const resolvedKey = resolvedMatches.length === 1
            ? freshestMatch?.key
            : (freshestMatch?.updatedAt ?? 0) > (secondFreshestMatch?.updatedAt ?? 0)
                ? freshestMatch?.key
                : undefined;
        if (resolvedKey) {
            // Evict oldest-inserted entry when cache exceeds size cap (FIFO bound).
            if (!TRANSCRIPT_SESSION_KEY_CACHE.has(targetPath) &&
                TRANSCRIPT_SESSION_KEY_CACHE.size >= TRANSCRIPT_SESSION_KEY_CACHE_MAX) {
                const oldest = TRANSCRIPT_SESSION_KEY_CACHE.keys().next().value;
                if (oldest !== undefined) {
                    TRANSCRIPT_SESSION_KEY_CACHE.delete(oldest);
                }
            }
            TRANSCRIPT_SESSION_KEY_CACHE.set(targetPath, resolvedKey);
            return resolvedKey;
        }
    }
    TRANSCRIPT_SESSION_KEY_CACHE.delete(targetPath);
    return undefined;
}
