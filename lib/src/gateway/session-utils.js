"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveSessionStoreKey = exports.canonicalizeSpawnedByForAgent = exports.resolveSessionTranscriptCandidates = exports.readSessionMessages = exports.readSessionPreviewItemsFromTranscript = exports.readSessionTitleFieldsFromTranscript = exports.readLatestSessionUsageFromTranscript = exports.readLastMessagePreviewFromTranscript = exports.readFirstUserMessageFromTranscript = exports.capArrayByJsonBytes = exports.attachOpenClawTranscriptMeta = exports.archiveSessionTranscripts = exports.archiveFileOnDisk = void 0;
exports.deriveSessionTitle = deriveSessionTitle;
exports.loadSessionEntry = loadSessionEntry;
exports.resolveFreshestSessionStoreMatchFromStoreKeys = resolveFreshestSessionStoreMatchFromStoreKeys;
exports.resolveFreshestSessionEntryFromStoreKeys = resolveFreshestSessionEntryFromStoreKeys;
exports.findStoreKeysIgnoreCase = findStoreKeysIgnoreCase;
exports.pruneLegacyStoreKeys = pruneLegacyStoreKeys;
exports.migrateAndPruneGatewaySessionStoreKey = migrateAndPruneGatewaySessionStoreKey;
exports.classifySessionKey = classifySessionKey;
exports.parseGroupKey = parseGroupKey;
exports.listAgentsForGateway = listAgentsForGateway;
exports.resolveGatewaySessionStoreTarget = resolveGatewaySessionStoreTarget;
exports.loadCombinedSessionStoreForGateway = loadCombinedSessionStoreForGateway;
exports.getSessionDefaults = getSessionDefaults;
exports.resolveSessionModelRef = resolveSessionModelRef;
exports.resolveGatewayModelSupportsImages = resolveGatewayModelSupportsImages;
exports.resolveSessionModelIdentityRef = resolveSessionModelIdentityRef;
exports.buildGatewaySessionRow = buildGatewaySessionRow;
exports.loadGatewaySessionRow = loadGatewaySessionRow;
exports.listSessionsFromStore = listSessionsFromStore;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const agent_scope_js_1 = require("../agents/agent-scope.js");
const context_js_1 = require("../agents/context.js");
const defaults_js_1 = require("../agents/defaults.js");
const model_selection_js_1 = require("../agents/model-selection.js");
const subagent_registry_read_js_1 = require("../agents/subagent-registry-read.js");
const config_js_1 = require("../config/config.js");
const model_input_js_1 = require("../config/model-input.js");
const paths_js_1 = require("../config/paths.js");
const sessions_js_1 = require("../config/sessions.js");
const boundary_file_read_js_1 = require("../infra/boundary-file-read.js");
const session_key_js_1 = require("../routing/session-key.js");
const session_key_utils_js_1 = require("../sessions/session-key-utils.js");
const avatar_policy_js_1 = require("../shared/avatar-policy.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const delivery_context_shared_js_1 = require("../utils/delivery-context.shared.js");
const usage_format_js_1 = require("../utils/usage-format.js");
const session_store_key_js_1 = require("./session-store-key.js");
const session_utils_fs_js_1 = require("./session-utils.fs.js");
var session_utils_fs_js_2 = require("./session-utils.fs.js");
Object.defineProperty(exports, "archiveFileOnDisk", { enumerable: true, get: function () { return session_utils_fs_js_2.archiveFileOnDisk; } });
Object.defineProperty(exports, "archiveSessionTranscripts", { enumerable: true, get: function () { return session_utils_fs_js_2.archiveSessionTranscripts; } });
Object.defineProperty(exports, "attachOpenClawTranscriptMeta", { enumerable: true, get: function () { return session_utils_fs_js_2.attachOpenClawTranscriptMeta; } });
Object.defineProperty(exports, "capArrayByJsonBytes", { enumerable: true, get: function () { return session_utils_fs_js_2.capArrayByJsonBytes; } });
Object.defineProperty(exports, "readFirstUserMessageFromTranscript", { enumerable: true, get: function () { return session_utils_fs_js_2.readFirstUserMessageFromTranscript; } });
Object.defineProperty(exports, "readLastMessagePreviewFromTranscript", { enumerable: true, get: function () { return session_utils_fs_js_2.readLastMessagePreviewFromTranscript; } });
Object.defineProperty(exports, "readLatestSessionUsageFromTranscript", { enumerable: true, get: function () { return session_utils_fs_js_2.readLatestSessionUsageFromTranscript; } });
Object.defineProperty(exports, "readSessionTitleFieldsFromTranscript", { enumerable: true, get: function () { return session_utils_fs_js_2.readSessionTitleFieldsFromTranscript; } });
Object.defineProperty(exports, "readSessionPreviewItemsFromTranscript", { enumerable: true, get: function () { return session_utils_fs_js_2.readSessionPreviewItemsFromTranscript; } });
Object.defineProperty(exports, "readSessionMessages", { enumerable: true, get: function () { return session_utils_fs_js_2.readSessionMessages; } });
Object.defineProperty(exports, "resolveSessionTranscriptCandidates", { enumerable: true, get: function () { return session_utils_fs_js_2.resolveSessionTranscriptCandidates; } });
var session_store_key_js_2 = require("./session-store-key.js");
Object.defineProperty(exports, "canonicalizeSpawnedByForAgent", { enumerable: true, get: function () { return session_store_key_js_2.canonicalizeSpawnedByForAgent; } });
Object.defineProperty(exports, "resolveSessionStoreKey", { enumerable: true, get: function () { return session_store_key_js_2.resolveSessionStoreKey; } });
const DERIVED_TITLE_MAX_LEN = 60;
function tryResolveExistingPath(value) {
    try {
        return node_fs_1.default.realpathSync(value);
    }
    catch {
        return null;
    }
}
function resolveIdentityAvatarUrl(cfg, agentId, avatar) {
    if (!avatar) {
        return undefined;
    }
    const trimmed = (0, string_coerce_js_1.normalizeOptionalString)(avatar) ?? "";
    if (!trimmed) {
        return undefined;
    }
    if ((0, avatar_policy_js_1.isAvatarDataUrl)(trimmed) || (0, avatar_policy_js_1.isAvatarHttpUrl)(trimmed)) {
        return trimmed;
    }
    if (!(0, avatar_policy_js_1.isWorkspaceRelativeAvatarPath)(trimmed)) {
        return undefined;
    }
    const workspaceDir = (0, agent_scope_js_1.resolveAgentWorkspaceDir)(cfg, agentId);
    const workspaceRoot = tryResolveExistingPath(workspaceDir) ?? node_path_1.default.resolve(workspaceDir);
    const resolvedCandidate = node_path_1.default.resolve(workspaceRoot, trimmed);
    if (!(0, avatar_policy_js_1.isPathWithinRoot)(workspaceRoot, resolvedCandidate)) {
        return undefined;
    }
    try {
        const opened = (0, boundary_file_read_js_1.openBoundaryFileSync)({
            absolutePath: resolvedCandidate,
            rootPath: workspaceRoot,
            rootRealPath: workspaceRoot,
            boundaryLabel: "workspace root",
            maxBytes: avatar_policy_js_1.AVATAR_MAX_BYTES,
            skipLexicalRootCheck: true,
        });
        if (!opened.ok) {
            return undefined;
        }
        try {
            const buffer = node_fs_1.default.readFileSync(opened.fd);
            const mime = (0, avatar_policy_js_1.resolveAvatarMime)(resolvedCandidate);
            return `data:${mime};base64,${buffer.toString("base64")}`;
        }
        finally {
            node_fs_1.default.closeSync(opened.fd);
        }
    }
    catch {
        return undefined;
    }
}
function formatSessionIdPrefix(sessionId, updatedAt) {
    const prefix = sessionId.slice(0, 8);
    if (updatedAt && updatedAt > 0) {
        const d = new Date(updatedAt);
        const date = d.toISOString().slice(0, 10);
        return `${prefix} (${date})`;
    }
    return prefix;
}
function truncateTitle(text, maxLen) {
    if (text.length <= maxLen) {
        return text;
    }
    const cut = text.slice(0, maxLen - 1);
    const lastSpace = cut.lastIndexOf(" ");
    if (lastSpace > maxLen * 0.6) {
        return cut.slice(0, lastSpace) + "…";
    }
    return cut + "…";
}
function deriveSessionTitle(entry, firstUserMessage) {
    if (!entry) {
        return undefined;
    }
    if ((0, string_coerce_js_1.normalizeOptionalString)(entry.displayName)) {
        return (0, string_coerce_js_1.normalizeOptionalString)(entry.displayName);
    }
    if ((0, string_coerce_js_1.normalizeOptionalString)(entry.subject)) {
        return (0, string_coerce_js_1.normalizeOptionalString)(entry.subject);
    }
    if (firstUserMessage?.trim()) {
        const normalized = firstUserMessage.replace(/\s+/g, " ").trim();
        return truncateTitle(normalized, DERIVED_TITLE_MAX_LEN);
    }
    if (entry.sessionId) {
        return formatSessionIdPrefix(entry.sessionId, entry.updatedAt);
    }
    return undefined;
}
function resolveSessionRuntimeMs(run, now) {
    return (0, subagent_registry_read_js_1.getSubagentSessionRuntimeMs)(run, now);
}
function resolvePositiveNumber(value) {
    return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : undefined;
}
function resolveNonNegativeNumber(value) {
    return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : undefined;
}
function resolveLatestCompactionCheckpoint(entry) {
    const checkpoints = entry?.compactionCheckpoints;
    if (!Array.isArray(checkpoints) || checkpoints.length === 0) {
        return undefined;
    }
    return checkpoints.reduce((latest, checkpoint) => !latest || checkpoint.createdAt > latest.createdAt ? checkpoint : latest);
}
function resolveEstimatedSessionCostUsd(params) {
    const explicitCostUsd = resolveNonNegativeNumber(params.explicitCostUsd ?? params.entry?.estimatedCostUsd);
    if (explicitCostUsd !== undefined) {
        return explicitCostUsd;
    }
    const input = resolvePositiveNumber(params.entry?.inputTokens);
    const output = resolvePositiveNumber(params.entry?.outputTokens);
    const cacheRead = resolvePositiveNumber(params.entry?.cacheRead);
    const cacheWrite = resolvePositiveNumber(params.entry?.cacheWrite);
    if (input === undefined &&
        output === undefined &&
        cacheRead === undefined &&
        cacheWrite === undefined) {
        return undefined;
    }
    const cost = (0, usage_format_js_1.resolveModelCostConfig)({
        provider: params.provider,
        model: params.model,
        config: params.cfg,
    });
    if (!cost) {
        return undefined;
    }
    const estimated = (0, usage_format_js_1.estimateUsageCost)({
        usage: {
            ...(input !== undefined ? { input } : {}),
            ...(output !== undefined ? { output } : {}),
            ...(cacheRead !== undefined ? { cacheRead } : {}),
            ...(cacheWrite !== undefined ? { cacheWrite } : {}),
        },
        cost,
    });
    return resolveNonNegativeNumber(estimated);
}
function resolveChildSessionKeys(controllerSessionKey, store) {
    const childSessionKeys = new Set();
    for (const entry of (0, subagent_registry_read_js_1.listSubagentRunsForController)(controllerSessionKey)) {
        const childSessionKey = (0, string_coerce_js_1.normalizeOptionalString)(entry.childSessionKey);
        if (!childSessionKey) {
            continue;
        }
        const latest = (0, subagent_registry_read_js_1.getSessionDisplaySubagentRunByChildSessionKey)(childSessionKey);
        const latestControllerSessionKey = (0, string_coerce_js_1.normalizeOptionalString)(latest?.controllerSessionKey) ||
            (0, string_coerce_js_1.normalizeOptionalString)(latest?.requesterSessionKey);
        if (latestControllerSessionKey !== controllerSessionKey) {
            continue;
        }
        childSessionKeys.add(childSessionKey);
    }
    for (const [key, entry] of Object.entries(store)) {
        if (!entry || key === controllerSessionKey) {
            continue;
        }
        const spawnedBy = (0, string_coerce_js_1.normalizeOptionalString)(entry.spawnedBy);
        const parentSessionKey = (0, string_coerce_js_1.normalizeOptionalString)(entry.parentSessionKey);
        if (spawnedBy !== controllerSessionKey && parentSessionKey !== controllerSessionKey) {
            continue;
        }
        const latest = (0, subagent_registry_read_js_1.getSessionDisplaySubagentRunByChildSessionKey)(key);
        if (latest) {
            const latestControllerSessionKey = (0, string_coerce_js_1.normalizeOptionalString)(latest.controllerSessionKey) ||
                (0, string_coerce_js_1.normalizeOptionalString)(latest.requesterSessionKey);
            if (latestControllerSessionKey !== controllerSessionKey) {
                continue;
            }
        }
        childSessionKeys.add(key);
    }
    const childSessions = Array.from(childSessionKeys);
    return childSessions.length > 0 ? childSessions : undefined;
}
function resolveTranscriptUsageFallback(params) {
    const entry = params.entry;
    if (!entry?.sessionId) {
        return null;
    }
    const parsed = (0, session_key_js_1.parseAgentSessionKey)(params.key);
    const agentId = parsed?.agentId
        ? (0, session_key_js_1.normalizeAgentId)(parsed.agentId)
        : (0, agent_scope_js_1.resolveDefaultAgentId)(params.cfg);
    const snapshot = (0, session_utils_fs_js_1.readLatestSessionUsageFromTranscript)(entry.sessionId, params.storePath, entry.sessionFile, agentId);
    if (!snapshot) {
        return null;
    }
    const modelProvider = snapshot.modelProvider ?? params.fallbackProvider;
    const model = snapshot.model ?? params.fallbackModel;
    const contextTokens = (0, context_js_1.resolveContextTokensForModel)({
        cfg: params.cfg,
        provider: modelProvider,
        model,
        // Gateway/session listing is read-only; don't start async model discovery.
        allowAsyncLoad: false,
    });
    const estimatedCostUsd = resolveEstimatedSessionCostUsd({
        cfg: params.cfg,
        provider: modelProvider,
        model,
        explicitCostUsd: snapshot.costUsd,
        entry: {
            inputTokens: snapshot.inputTokens,
            outputTokens: snapshot.outputTokens,
            cacheRead: snapshot.cacheRead,
            cacheWrite: snapshot.cacheWrite,
        },
    });
    return {
        modelProvider,
        model,
        totalTokens: resolvePositiveNumber(snapshot.totalTokens),
        totalTokensFresh: snapshot.totalTokensFresh === true,
        contextTokens: resolvePositiveNumber(contextTokens),
        estimatedCostUsd,
    };
}
function loadSessionEntry(sessionKey) {
    const cfg = (0, config_js_1.loadConfig)();
    const canonicalKey = (0, session_store_key_js_1.resolveSessionStoreKey)({ cfg, sessionKey });
    const agentId = (0, session_store_key_js_1.resolveSessionStoreAgentId)(cfg, canonicalKey);
    const { storePath, store } = resolveGatewaySessionStoreLookup({
        cfg,
        key: (0, string_coerce_js_1.normalizeOptionalString)(sessionKey) ?? "",
        canonicalKey,
        agentId,
    });
    const target = resolveGatewaySessionStoreTarget({
        cfg,
        key: (0, string_coerce_js_1.normalizeOptionalString)(sessionKey) ?? "",
        store,
    });
    const freshestMatch = resolveFreshestSessionStoreMatchFromStoreKeys(store, target.storeKeys);
    const legacyKey = freshestMatch?.key !== canonicalKey ? freshestMatch?.key : undefined;
    return { cfg, storePath, store, entry: freshestMatch?.entry, canonicalKey, legacyKey };
}
function resolveFreshestSessionStoreMatchFromStoreKeys(store, storeKeys) {
    const matches = storeKeys
        .map((key) => {
        const entry = store[key];
        return entry ? { key, entry } : undefined;
    })
        .filter((match) => match !== undefined);
    if (matches.length === 0) {
        return undefined;
    }
    if (matches.length === 1) {
        return matches[0];
    }
    return [...matches].toSorted((a, b) => (b.entry.updatedAt ?? 0) - (a.entry.updatedAt ?? 0))[0];
}
function resolveFreshestSessionEntryFromStoreKeys(store, storeKeys) {
    return resolveFreshestSessionStoreMatchFromStoreKeys(store, storeKeys)?.entry;
}
function findFreshestStoreMatch(store, ...candidates) {
    const matches = new Map();
    for (const candidate of candidates) {
        const trimmed = (0, string_coerce_js_1.normalizeOptionalString)(candidate) ?? "";
        if (!trimmed) {
            continue;
        }
        const exact = store[trimmed];
        if (exact) {
            matches.set(trimmed, { entry: exact, key: trimmed });
        }
        for (const key of findStoreKeysIgnoreCase(store, trimmed)) {
            const entry = store[key];
            if (entry) {
                matches.set(key, { entry, key });
            }
        }
    }
    if (matches.size === 0) {
        return undefined;
    }
    return [...matches.values()].toSorted((a, b) => (b.entry.updatedAt ?? 0) - (a.entry.updatedAt ?? 0))[0];
}
/**
 * Find all on-disk store keys that match the given key case-insensitively.
 * Returns every key from the store whose lowercased form equals the target's lowercased form.
 */
function findStoreKeysIgnoreCase(store, targetKey) {
    const lowered = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(targetKey);
    const matches = [];
    for (const key of Object.keys(store)) {
        if ((0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(key) === lowered) {
            matches.push(key);
        }
    }
    return matches;
}
/**
 * Remove legacy key variants for one canonical session key.
 * Candidates can include aliases (for example, "agent:ops:main" when canonical is "agent:ops:work").
 */
function pruneLegacyStoreKeys(params) {
    const keysToDelete = new Set();
    for (const candidate of params.candidates) {
        const trimmed = (0, string_coerce_js_1.normalizeOptionalString)(candidate ?? "") ?? "";
        if (!trimmed) {
            continue;
        }
        if (trimmed !== params.canonicalKey) {
            keysToDelete.add(trimmed);
        }
        for (const match of findStoreKeysIgnoreCase(params.store, trimmed)) {
            if (match !== params.canonicalKey) {
                keysToDelete.add(match);
            }
        }
    }
    for (const key of keysToDelete) {
        delete params.store[key];
    }
}
function migrateAndPruneGatewaySessionStoreKey(params) {
    const target = resolveGatewaySessionStoreTarget({
        cfg: params.cfg,
        key: params.key,
        store: params.store,
    });
    const primaryKey = target.canonicalKey;
    const freshestMatch = resolveFreshestSessionStoreMatchFromStoreKeys(params.store, target.storeKeys);
    if (freshestMatch) {
        const currentPrimary = params.store[primaryKey];
        if (!currentPrimary || (freshestMatch.entry.updatedAt ?? 0) > (currentPrimary.updatedAt ?? 0)) {
            params.store[primaryKey] = freshestMatch.entry;
        }
    }
    pruneLegacyStoreKeys({
        store: params.store,
        canonicalKey: primaryKey,
        candidates: target.storeKeys,
    });
    return { target, primaryKey, entry: params.store[primaryKey] };
}
function classifySessionKey(key, entry) {
    if (key === "global") {
        return "global";
    }
    if (key === "unknown") {
        return "unknown";
    }
    if (entry?.chatType === "group" || entry?.chatType === "channel") {
        return "group";
    }
    if (key.includes(":group:") || key.includes(":channel:")) {
        return "group";
    }
    return "direct";
}
function parseGroupKey(key) {
    const agentParsed = (0, session_key_js_1.parseAgentSessionKey)(key);
    const rawKey = agentParsed?.rest ?? key;
    const parts = rawKey.split(":").filter(Boolean);
    if (parts.length >= 3) {
        const [channel, kind, ...rest] = parts;
        if (kind === "group" || kind === "channel") {
            const id = rest.join(":");
            return { channel, kind, id };
        }
    }
    return null;
}
function isStorePathTemplate(store) {
    return typeof store === "string" && store.includes("{agentId}");
}
function listExistingAgentIdsFromDisk() {
    const root = (0, paths_js_1.resolveStateDir)();
    const agentsDir = node_path_1.default.join(root, "agents");
    try {
        const entries = node_fs_1.default.readdirSync(agentsDir, { withFileTypes: true });
        return entries
            .filter((entry) => entry.isDirectory())
            .map((entry) => (0, session_key_js_1.normalizeAgentId)(entry.name))
            .filter(Boolean);
    }
    catch {
        return [];
    }
}
function listConfiguredAgentIds(cfg) {
    const ids = new Set();
    const defaultId = (0, session_key_js_1.normalizeAgentId)((0, agent_scope_js_1.resolveDefaultAgentId)(cfg));
    ids.add(defaultId);
    for (const entry of cfg.agents?.list ?? []) {
        if (entry?.id) {
            ids.add((0, session_key_js_1.normalizeAgentId)(entry.id));
        }
    }
    for (const id of listExistingAgentIdsFromDisk()) {
        ids.add(id);
    }
    const sorted = Array.from(ids).filter(Boolean);
    sorted.sort((a, b) => a.localeCompare(b));
    return sorted.includes(defaultId)
        ? [defaultId, ...sorted.filter((id) => id !== defaultId)]
        : sorted;
}
function normalizeFallbackList(values) {
    const out = [];
    const seen = new Set();
    for (const value of values) {
        const trimmed = value.trim();
        if (!trimmed) {
            continue;
        }
        const key = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(trimmed);
        if (seen.has(key)) {
            continue;
        }
        seen.add(key);
        out.push(trimmed);
    }
    return out;
}
function resolveGatewayAgentModel(cfg, agentId) {
    const primary = (0, agent_scope_js_1.resolveAgentEffectiveModelPrimary)(cfg, agentId)?.trim();
    const fallbackOverride = (0, agent_scope_js_1.resolveAgentModelFallbacksOverride)(cfg, agentId);
    const defaultFallbacks = (0, model_input_js_1.resolveAgentModelFallbackValues)(cfg.agents?.defaults?.model);
    const fallbacks = normalizeFallbackList(fallbackOverride ?? defaultFallbacks);
    if (!primary && fallbacks.length === 0) {
        return undefined;
    }
    return {
        ...(primary ? { primary } : {}),
        ...(fallbacks.length > 0 ? { fallbacks } : {}),
    };
}
function listAgentsForGateway(cfg) {
    const defaultId = (0, session_key_js_1.normalizeAgentId)((0, agent_scope_js_1.resolveDefaultAgentId)(cfg));
    const mainKey = (0, session_key_js_1.normalizeMainKey)(cfg.session?.mainKey);
    const scope = cfg.session?.scope ?? "per-sender";
    const configuredById = new Map();
    for (const entry of cfg.agents?.list ?? []) {
        if (!entry?.id) {
            continue;
        }
        const identity = entry.identity
            ? {
                name: (0, string_coerce_js_1.normalizeOptionalString)(entry.identity.name),
                theme: (0, string_coerce_js_1.normalizeOptionalString)(entry.identity.theme),
                emoji: (0, string_coerce_js_1.normalizeOptionalString)(entry.identity.emoji),
                avatar: (0, string_coerce_js_1.normalizeOptionalString)(entry.identity.avatar),
                avatarUrl: resolveIdentityAvatarUrl(cfg, (0, session_key_js_1.normalizeAgentId)(entry.id), (0, string_coerce_js_1.normalizeOptionalString)(entry.identity.avatar)),
            }
            : undefined;
        configuredById.set((0, session_key_js_1.normalizeAgentId)(entry.id), {
            name: (0, string_coerce_js_1.normalizeOptionalString)(entry.name),
            identity,
        });
    }
    const explicitIds = new Set((cfg.agents?.list ?? [])
        .map((entry) => (entry?.id ? (0, session_key_js_1.normalizeAgentId)(entry.id) : ""))
        .filter(Boolean));
    const allowedIds = explicitIds.size > 0 ? new Set([...explicitIds, defaultId]) : null;
    let agentIds = listConfiguredAgentIds(cfg).filter((id) => allowedIds ? allowedIds.has(id) : true);
    if (mainKey && !agentIds.includes(mainKey) && (!allowedIds || allowedIds.has(mainKey))) {
        agentIds = [...agentIds, mainKey];
    }
    const agents = agentIds.map((id) => {
        const meta = configuredById.get(id);
        const model = resolveGatewayAgentModel(cfg, id);
        return {
            id,
            name: meta?.name,
            identity: meta?.identity,
            workspace: (0, agent_scope_js_1.resolveAgentWorkspaceDir)(cfg, id),
            ...(model ? { model } : {}),
        };
    });
    return { defaultId, mainKey, scope, agents };
}
function buildGatewaySessionStoreScanTargets(params) {
    const targets = new Set();
    if (params.canonicalKey) {
        targets.add(params.canonicalKey);
    }
    if (params.key && params.key !== params.canonicalKey) {
        targets.add(params.key);
    }
    if (params.canonicalKey === "global" || params.canonicalKey === "unknown") {
        return [...targets];
    }
    const agentMainKey = (0, sessions_js_1.resolveAgentMainSessionKey)({ cfg: params.cfg, agentId: params.agentId });
    if (params.canonicalKey === agentMainKey) {
        targets.add(`agent:${params.agentId}:main`);
    }
    return [...targets];
}
function resolveGatewaySessionStoreCandidates(cfg, agentId) {
    const storeConfig = cfg.session?.store;
    const defaultTarget = {
        agentId,
        storePath: (0, sessions_js_1.resolveStorePath)(storeConfig, { agentId }),
    };
    if (!isStorePathTemplate(storeConfig)) {
        return [defaultTarget];
    }
    const targets = new Map();
    targets.set(defaultTarget.storePath, defaultTarget);
    for (const target of (0, sessions_js_1.resolveAllAgentSessionStoreTargetsSync)(cfg)) {
        if (target.agentId === agentId) {
            targets.set(target.storePath, target);
        }
    }
    return [...targets.values()];
}
function resolveGatewaySessionStoreLookup(params) {
    const scanTargets = buildGatewaySessionStoreScanTargets(params);
    const candidates = resolveGatewaySessionStoreCandidates(params.cfg, params.agentId);
    const fallback = candidates[0] ?? {
        agentId: params.agentId,
        storePath: (0, sessions_js_1.resolveStorePath)(params.cfg.session?.store, { agentId: params.agentId }),
    };
    let selectedStorePath = fallback.storePath;
    let selectedStore = params.initialStore ?? (0, sessions_js_1.loadSessionStore)(fallback.storePath);
    let selectedMatch = findFreshestStoreMatch(selectedStore, ...scanTargets);
    let selectedUpdatedAt = selectedMatch?.entry.updatedAt ?? Number.NEGATIVE_INFINITY;
    for (let index = 1; index < candidates.length; index += 1) {
        const candidate = candidates[index];
        if (!candidate) {
            continue;
        }
        const store = (0, sessions_js_1.loadSessionStore)(candidate.storePath);
        const match = findFreshestStoreMatch(store, ...scanTargets);
        if (!match) {
            continue;
        }
        const updatedAt = match.entry.updatedAt ?? 0;
        // Mirror combined-store merge behavior so follow-up mutations target the
        // same backing store that won the listing merge when ids collide.
        if (!selectedMatch || updatedAt >= selectedUpdatedAt) {
            selectedStorePath = candidate.storePath;
            selectedStore = store;
            selectedMatch = match;
            selectedUpdatedAt = updatedAt;
        }
    }
    return {
        storePath: selectedStorePath,
        store: selectedStore,
        match: selectedMatch,
    };
}
function resolveGatewaySessionStoreTarget(params) {
    const key = (0, string_coerce_js_1.normalizeOptionalString)(params.key) ?? "";
    const canonicalKey = (0, session_store_key_js_1.resolveSessionStoreKey)({
        cfg: params.cfg,
        sessionKey: key,
    });
    const agentId = (0, session_store_key_js_1.resolveSessionStoreAgentId)(params.cfg, canonicalKey);
    const { storePath, store } = resolveGatewaySessionStoreLookup({
        cfg: params.cfg,
        key,
        canonicalKey,
        agentId,
        initialStore: params.store,
    });
    if (canonicalKey === "global" || canonicalKey === "unknown") {
        const storeKeys = key && key !== canonicalKey ? [canonicalKey, key] : [key];
        return { agentId, storePath, canonicalKey, storeKeys };
    }
    const storeKeys = new Set();
    storeKeys.add(canonicalKey);
    if (key && key !== canonicalKey) {
        storeKeys.add(key);
    }
    if (params.scanLegacyKeys !== false) {
        // Scan the on-disk store for case variants of every target to find
        // legacy mixed-case entries (e.g. "agent:ops:MAIN" when canonical is "agent:ops:work").
        const scanTargets = buildGatewaySessionStoreScanTargets({
            cfg: params.cfg,
            key,
            canonicalKey,
            agentId,
        });
        for (const seed of scanTargets) {
            for (const legacyKey of findStoreKeysIgnoreCase(store, seed)) {
                storeKeys.add(legacyKey);
            }
        }
    }
    return {
        agentId,
        storePath,
        canonicalKey,
        storeKeys: Array.from(storeKeys),
    };
}
// Merge with existing entry based on latest timestamp to ensure data consistency and avoid overwriting with less complete data.
function mergeSessionEntryIntoCombined(params) {
    const { cfg, combined, entry, agentId, canonicalKey } = params;
    const existing = combined[canonicalKey];
    if (existing && (existing.updatedAt ?? 0) > (entry.updatedAt ?? 0)) {
        combined[canonicalKey] = {
            ...entry,
            ...existing,
            spawnedBy: (0, session_store_key_js_1.canonicalizeSpawnedByForAgent)(cfg, agentId, existing.spawnedBy ?? entry.spawnedBy),
        };
    }
    else {
        combined[canonicalKey] = {
            ...existing,
            ...entry,
            spawnedBy: (0, session_store_key_js_1.canonicalizeSpawnedByForAgent)(cfg, agentId, entry.spawnedBy ?? existing?.spawnedBy),
        };
    }
}
function loadCombinedSessionStoreForGateway(cfg) {
    const storeConfig = cfg.session?.store;
    if (storeConfig && !isStorePathTemplate(storeConfig)) {
        const storePath = (0, sessions_js_1.resolveStorePath)(storeConfig);
        const defaultAgentId = (0, session_key_js_1.normalizeAgentId)((0, agent_scope_js_1.resolveDefaultAgentId)(cfg));
        const store = (0, sessions_js_1.loadSessionStore)(storePath);
        const combined = {};
        for (const [key, entry] of Object.entries(store)) {
            const canonicalKey = (0, session_store_key_js_1.canonicalizeSessionKeyForAgent)(defaultAgentId, key);
            mergeSessionEntryIntoCombined({
                cfg,
                combined,
                entry,
                agentId: defaultAgentId,
                canonicalKey,
            });
        }
        return { storePath, store: combined };
    }
    const targets = (0, sessions_js_1.resolveAllAgentSessionStoreTargetsSync)(cfg);
    const combined = {};
    for (const target of targets) {
        const agentId = target.agentId;
        const storePath = target.storePath;
        const store = (0, sessions_js_1.loadSessionStore)(storePath);
        for (const [key, entry] of Object.entries(store)) {
            const canonicalKey = (0, session_store_key_js_1.canonicalizeSessionKeyForAgent)(agentId, key);
            mergeSessionEntryIntoCombined({
                cfg,
                combined,
                entry,
                agentId,
                canonicalKey,
            });
        }
    }
    const storePath = typeof storeConfig === "string" && storeConfig.trim() ? storeConfig.trim() : "(multiple)";
    return { storePath, store: combined };
}
function getSessionDefaults(cfg) {
    const resolved = (0, model_selection_js_1.resolveConfiguredModelRef)({
        cfg,
        defaultProvider: defaults_js_1.DEFAULT_PROVIDER,
        defaultModel: defaults_js_1.DEFAULT_MODEL,
    });
    const contextTokens = cfg.agents?.defaults?.contextTokens ??
        (0, context_js_1.lookupContextTokens)(resolved.model, { allowAsyncLoad: false }) ??
        defaults_js_1.DEFAULT_CONTEXT_TOKENS;
    return {
        modelProvider: resolved.provider ?? null,
        model: resolved.model ?? null,
        contextTokens: contextTokens ?? null,
    };
}
function resolveSessionModelRef(cfg, entry, agentId) {
    const resolved = agentId
        ? (0, model_selection_js_1.resolveDefaultModelForAgent)({ cfg, agentId })
        : (0, model_selection_js_1.resolveConfiguredModelRef)({
            cfg,
            defaultProvider: defaults_js_1.DEFAULT_PROVIDER,
            defaultModel: defaults_js_1.DEFAULT_MODEL,
        });
    const normalizedOverride = (0, model_selection_js_1.normalizeStoredOverrideModel)({
        providerOverride: entry?.providerOverride,
        modelOverride: entry?.modelOverride,
    });
    const persisted = (0, model_selection_js_1.resolvePersistedSelectedModelRef)({
        defaultProvider: resolved.provider || defaults_js_1.DEFAULT_PROVIDER,
        runtimeProvider: entry?.modelProvider,
        runtimeModel: entry?.model,
        overrideProvider: normalizedOverride.providerOverride,
        overrideModel: normalizedOverride.modelOverride,
    });
    if (persisted) {
        return persisted;
    }
    return resolved;
}
async function resolveGatewayModelSupportsImages(params) {
    if (!params.model) {
        return true;
    }
    try {
        const catalog = await params.loadGatewayModelCatalog();
        const modelEntry = catalog.find((entry) => entry.id === params.model && (!params.provider || entry.provider === params.provider));
        const normalizedProvider = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(params.provider);
        const normalizedCandidates = [
            (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(params.model),
            (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(modelEntry?.name),
        ].filter(Boolean);
        if (modelEntry) {
            if (modelEntry.input?.includes("image")) {
                return true;
            }
            // Legacy safety shim for stale persisted Foundry rows that predate
            // provider-owned capability normalization.
            if (normalizedProvider === "microsoft-foundry" &&
                normalizedCandidates.some((candidate) => candidate.startsWith("gpt-") ||
                    candidate.startsWith("o1") ||
                    candidate.startsWith("o3") ||
                    candidate.startsWith("o4") ||
                    candidate === "computer-use-preview")) {
                return true;
            }
            if (normalizedProvider === "claude-cli" &&
                normalizedCandidates.some((candidate) => candidate === "opus" ||
                    candidate === "sonnet" ||
                    candidate === "haiku" ||
                    candidate.startsWith("claude-"))) {
                return true;
            }
            return false;
        }
        if (normalizedProvider === "claude-cli" &&
            normalizedCandidates.some((candidate) => candidate === "opus" ||
                candidate === "sonnet" ||
                candidate === "haiku" ||
                candidate.startsWith("claude-"))) {
            return true;
        }
        return false;
    }
    catch {
        return false;
    }
}
function resolveSessionModelIdentityRef(cfg, entry, agentId, fallbackModelRef) {
    const runtimeModel = entry?.model?.trim();
    const runtimeProvider = entry?.modelProvider?.trim();
    if (runtimeModel) {
        if (runtimeProvider) {
            return { provider: runtimeProvider, model: runtimeModel };
        }
        const inferredProvider = (0, model_selection_js_1.inferUniqueProviderFromConfiguredModels)({
            cfg,
            model: runtimeModel,
        });
        if (inferredProvider) {
            return { provider: inferredProvider, model: runtimeModel };
        }
        if (runtimeModel.includes("/")) {
            const parsedRuntime = (0, model_selection_js_1.parseModelRef)(runtimeModel, defaults_js_1.DEFAULT_PROVIDER);
            if (parsedRuntime) {
                return { provider: parsedRuntime.provider, model: parsedRuntime.model };
            }
            return { model: runtimeModel };
        }
        return { model: runtimeModel };
    }
    const fallbackRef = fallbackModelRef?.trim();
    if (fallbackRef) {
        const parsedFallback = (0, model_selection_js_1.parseModelRef)(fallbackRef, defaults_js_1.DEFAULT_PROVIDER);
        if (parsedFallback) {
            return { provider: parsedFallback.provider, model: parsedFallback.model };
        }
        const inferredProvider = (0, model_selection_js_1.inferUniqueProviderFromConfiguredModels)({
            cfg,
            model: fallbackRef,
        });
        if (inferredProvider) {
            return { provider: inferredProvider, model: fallbackRef };
        }
        return { model: fallbackRef };
    }
    const resolved = resolveSessionModelRef(cfg, entry, agentId);
    return { provider: resolved.provider, model: resolved.model };
}
function buildGatewaySessionRow(params) {
    const { cfg, storePath, store, key, entry } = params;
    const now = params.now ?? Date.now();
    const updatedAt = entry?.updatedAt ?? null;
    const parsed = parseGroupKey(key);
    const channel = entry?.channel ?? parsed?.channel;
    const subject = entry?.subject;
    const groupChannel = entry?.groupChannel;
    const space = entry?.space;
    const id = parsed?.id;
    const origin = entry?.origin;
    const originLabel = origin?.label;
    const displayName = entry?.displayName ??
        (channel
            ? (0, sessions_js_1.buildGroupDisplayName)({
                provider: channel,
                subject,
                groupChannel,
                space,
                id,
                key,
            })
            : undefined) ??
        entry?.label ??
        originLabel;
    const deliveryFields = (0, delivery_context_shared_js_1.normalizeSessionDeliveryFields)(entry);
    const parsedAgent = (0, session_key_js_1.parseAgentSessionKey)(key);
    const sessionAgentId = (0, session_key_js_1.normalizeAgentId)(parsedAgent?.agentId ?? (0, agent_scope_js_1.resolveDefaultAgentId)(cfg));
    const subagentRun = (0, subagent_registry_read_js_1.getSessionDisplaySubagentRunByChildSessionKey)(key);
    const subagentOwner = (0, string_coerce_js_1.normalizeOptionalString)(subagentRun?.controllerSessionKey) ||
        (0, string_coerce_js_1.normalizeOptionalString)(subagentRun?.requesterSessionKey);
    const subagentStatus = subagentRun ? (0, subagent_registry_read_js_1.resolveSubagentSessionStatus)(subagentRun) : undefined;
    const subagentStartedAt = subagentRun ? (0, subagent_registry_read_js_1.getSubagentSessionStartedAt)(subagentRun) : undefined;
    const subagentEndedAt = subagentRun ? subagentRun.endedAt : undefined;
    const subagentRuntimeMs = subagentRun ? resolveSessionRuntimeMs(subagentRun, now) : undefined;
    const selectedModel = entry?.modelOverride?.trim()
        ? resolveSessionModelRef(cfg, entry, sessionAgentId)
        : null;
    const resolvedModel = resolveSessionModelIdentityRef(cfg, entry, sessionAgentId, subagentRun?.model);
    const runtimeModelPresent = Boolean(entry?.model?.trim()) || Boolean(entry?.modelProvider?.trim());
    const needsTranscriptTotalTokens = resolvePositiveNumber((0, sessions_js_1.resolveFreshSessionTotalTokens)(entry)) === undefined;
    const needsTranscriptContextTokens = resolvePositiveNumber(entry?.contextTokens) === undefined;
    const needsTranscriptEstimatedCostUsd = resolveEstimatedSessionCostUsd({
        cfg,
        provider: resolvedModel.provider,
        model: resolvedModel.model ?? defaults_js_1.DEFAULT_MODEL,
        entry,
    }) === undefined;
    const transcriptUsage = needsTranscriptTotalTokens || needsTranscriptContextTokens || needsTranscriptEstimatedCostUsd
        ? resolveTranscriptUsageFallback({
            cfg,
            key,
            entry,
            storePath,
            fallbackProvider: resolvedModel.provider,
            fallbackModel: resolvedModel.model ?? defaults_js_1.DEFAULT_MODEL,
        })
        : null;
    const preferLiveSubagentModelIdentity = Boolean(subagentRun?.model?.trim()) && subagentStatus === "running";
    const shouldUseTranscriptModelIdentity = runtimeModelPresent &&
        !preferLiveSubagentModelIdentity &&
        (needsTranscriptTotalTokens || needsTranscriptContextTokens);
    const resolvedModelIdentity = {
        provider: resolvedModel.provider,
        model: resolvedModel.model ?? defaults_js_1.DEFAULT_MODEL,
    };
    const modelIdentity = shouldUseTranscriptModelIdentity
        ? {
            provider: transcriptUsage?.modelProvider ?? resolvedModelIdentity.provider,
            model: transcriptUsage?.model ?? resolvedModelIdentity.model,
        }
        : resolvedModelIdentity;
    const { provider: modelProvider, model } = modelIdentity;
    const totalTokens = resolvePositiveNumber((0, sessions_js_1.resolveFreshSessionTotalTokens)(entry)) ??
        resolvePositiveNumber(transcriptUsage?.totalTokens);
    const totalTokensFresh = typeof totalTokens === "number" && Number.isFinite(totalTokens) && totalTokens > 0
        ? true
        : transcriptUsage?.totalTokensFresh === true;
    const childSessions = resolveChildSessionKeys(key, store);
    const latestCompactionCheckpoint = resolveLatestCompactionCheckpoint(entry);
    const estimatedCostUsd = resolveEstimatedSessionCostUsd({
        cfg,
        provider: modelProvider,
        model,
        entry,
    }) ?? resolveNonNegativeNumber(transcriptUsage?.estimatedCostUsd);
    const contextTokens = resolvePositiveNumber(entry?.contextTokens) ??
        resolvePositiveNumber(transcriptUsage?.contextTokens) ??
        resolvePositiveNumber((0, context_js_1.resolveContextTokensForModel)({
            cfg,
            provider: modelProvider,
            model,
            // Gateway/session listing is read-only; don't start async model discovery.
            allowAsyncLoad: false,
        }));
    let derivedTitle;
    let lastMessagePreview;
    if (entry?.sessionId && (params.includeDerivedTitles || params.includeLastMessage)) {
        const fields = (0, session_utils_fs_js_1.readSessionTitleFieldsFromTranscript)(entry.sessionId, storePath, entry.sessionFile, sessionAgentId);
        if (params.includeDerivedTitles) {
            derivedTitle = deriveSessionTitle(entry, fields.firstUserMessage);
        }
        if (params.includeLastMessage && fields.lastMessagePreview) {
            lastMessagePreview = fields.lastMessagePreview;
        }
    }
    return {
        key,
        spawnedBy: subagentOwner || entry?.spawnedBy,
        spawnedWorkspaceDir: entry?.spawnedWorkspaceDir,
        forkedFromParent: entry?.forkedFromParent,
        spawnDepth: entry?.spawnDepth,
        subagentRole: entry?.subagentRole,
        subagentControlScope: entry?.subagentControlScope,
        kind: classifySessionKey(key, entry),
        label: entry?.label,
        displayName,
        derivedTitle,
        lastMessagePreview,
        channel,
        subject,
        groupChannel,
        space,
        chatType: entry?.chatType,
        origin,
        updatedAt,
        sessionId: entry?.sessionId,
        systemSent: entry?.systemSent,
        abortedLastRun: entry?.abortedLastRun,
        thinkingLevel: entry?.thinkingLevel,
        fastMode: entry?.fastMode,
        verboseLevel: entry?.verboseLevel,
        traceLevel: entry?.traceLevel,
        reasoningLevel: entry?.reasoningLevel,
        elevatedLevel: entry?.elevatedLevel,
        sendPolicy: entry?.sendPolicy,
        inputTokens: entry?.inputTokens,
        outputTokens: entry?.outputTokens,
        totalTokens,
        totalTokensFresh,
        estimatedCostUsd,
        status: subagentRun ? subagentStatus : entry?.status,
        startedAt: subagentRun ? subagentStartedAt : entry?.startedAt,
        endedAt: subagentRun ? subagentEndedAt : entry?.endedAt,
        runtimeMs: subagentRun ? subagentRuntimeMs : entry?.runtimeMs,
        parentSessionKey: subagentOwner || entry?.parentSessionKey,
        childSessions,
        responseUsage: entry?.responseUsage,
        modelProvider: selectedModel?.provider ?? modelProvider,
        model: selectedModel?.model ?? model,
        contextTokens,
        deliveryContext: deliveryFields.deliveryContext,
        lastChannel: deliveryFields.lastChannel ?? entry?.lastChannel,
        lastTo: deliveryFields.lastTo ?? entry?.lastTo,
        lastAccountId: deliveryFields.lastAccountId ?? entry?.lastAccountId,
        lastThreadId: deliveryFields.lastThreadId ?? entry?.lastThreadId,
        compactionCheckpointCount: entry?.compactionCheckpoints?.length,
        latestCompactionCheckpoint,
    };
}
function loadGatewaySessionRow(sessionKey, options) {
    const { cfg, storePath, store, entry, canonicalKey } = loadSessionEntry(sessionKey);
    if (!entry) {
        return null;
    }
    return buildGatewaySessionRow({
        cfg,
        storePath,
        store,
        key: canonicalKey,
        entry,
        now: options?.now,
        includeDerivedTitles: options?.includeDerivedTitles,
        includeLastMessage: options?.includeLastMessage,
    });
}
function listSessionsFromStore(params) {
    const { cfg, storePath, store, opts } = params;
    const now = Date.now();
    const includeGlobal = opts.includeGlobal === true;
    const includeUnknown = opts.includeUnknown === true;
    const includeDerivedTitles = opts.includeDerivedTitles === true;
    const includeLastMessage = opts.includeLastMessage === true;
    const spawnedBy = typeof opts.spawnedBy === "string" ? opts.spawnedBy : "";
    const label = (0, string_coerce_js_1.normalizeOptionalString)(opts.label) ?? "";
    const agentId = typeof opts.agentId === "string" ? (0, session_key_js_1.normalizeAgentId)(opts.agentId) : "";
    const search = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(opts.search);
    const activeMinutes = typeof opts.activeMinutes === "number" && Number.isFinite(opts.activeMinutes)
        ? Math.max(1, Math.floor(opts.activeMinutes))
        : undefined;
    let sessions = Object.entries(store)
        .filter(([key]) => {
        if ((0, session_key_utils_js_1.isCronRunSessionKey)(key)) {
            return false;
        }
        if (!includeGlobal && key === "global") {
            return false;
        }
        if (!includeUnknown && key === "unknown") {
            return false;
        }
        if (agentId) {
            if (key === "global" || key === "unknown") {
                return false;
            }
            const parsed = (0, session_key_js_1.parseAgentSessionKey)(key);
            if (!parsed) {
                return false;
            }
            return (0, session_key_js_1.normalizeAgentId)(parsed.agentId) === agentId;
        }
        return true;
    })
        .filter(([key, entry]) => {
        if (!spawnedBy) {
            return true;
        }
        if (key === "unknown" || key === "global") {
            return false;
        }
        const latest = (0, subagent_registry_read_js_1.getSessionDisplaySubagentRunByChildSessionKey)(key);
        if (latest) {
            const latestControllerSessionKey = (0, string_coerce_js_1.normalizeOptionalString)(latest.controllerSessionKey) ||
                (0, string_coerce_js_1.normalizeOptionalString)(latest.requesterSessionKey);
            return latestControllerSessionKey === spawnedBy;
        }
        return entry?.spawnedBy === spawnedBy || entry?.parentSessionKey === spawnedBy;
    })
        .filter(([, entry]) => {
        if (!label) {
            return true;
        }
        return entry?.label === label;
    })
        .map(([key, entry]) => buildGatewaySessionRow({
        cfg,
        storePath,
        store,
        key,
        entry,
        now,
        includeDerivedTitles,
        includeLastMessage,
    }))
        .toSorted((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0));
    if (search) {
        sessions = sessions.filter((s) => {
            const fields = [s.displayName, s.label, s.subject, s.sessionId, s.key];
            return fields.some((f) => typeof f === "string" && (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(f).includes(search));
        });
    }
    if (activeMinutes !== undefined) {
        const cutoff = now - activeMinutes * 60000;
        sessions = sessions.filter((s) => (s.updatedAt ?? 0) >= cutoff);
    }
    if (typeof opts.limit === "number" && Number.isFinite(opts.limit)) {
        const limit = Math.max(1, Math.floor(opts.limit));
        sessions = sessions.slice(0, limit);
    }
    return {
        ts: now,
        path: storePath,
        count: sessions.length,
        defaults: getSessionDefaults(cfg),
        sessions,
    };
}
