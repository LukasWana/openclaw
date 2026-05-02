"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveAgentIdFromSessionKey = exports.resolveDefaultAgentId = exports.resolveAgentWorkspaceDir = exports.resolveAgentDir = exports.resolveAgentContextLimits = exports.resolveAgentConfig = exports.listAgentIds = exports.listAgentEntries = void 0;
exports.resolveSessionAgentIds = resolveSessionAgentIds;
exports.resolveSessionAgentId = resolveSessionAgentId;
exports.resolveAgentExecutionContract = resolveAgentExecutionContract;
exports.resolveAgentSkillsFilter = resolveAgentSkillsFilter;
exports.resolveAgentExplicitModelPrimary = resolveAgentExplicitModelPrimary;
exports.resolveAgentEffectiveModelPrimary = resolveAgentEffectiveModelPrimary;
exports.resolveAgentModelPrimary = resolveAgentModelPrimary;
exports.resolveAgentModelFallbacksOverride = resolveAgentModelFallbacksOverride;
exports.resolveFallbackAgentId = resolveFallbackAgentId;
exports.resolveRunModelFallbacksOverride = resolveRunModelFallbacksOverride;
exports.hasConfiguredModelFallbacks = hasConfiguredModelFallbacks;
exports.resolveEffectiveModelFallbacks = resolveEffectiveModelFallbacks;
exports.resolveAgentIdsByWorkspacePath = resolveAgentIdsByWorkspacePath;
exports.resolveAgentIdByWorkspacePath = resolveAgentIdByWorkspacePath;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const model_input_js_1 = require("../config/model-input.js");
const session_key_js_1 = require("../routing/session-key.js");
Object.defineProperty(exports, "resolveAgentIdFromSessionKey", { enumerable: true, get: function () { return session_key_js_1.resolveAgentIdFromSessionKey; } });
const string_coerce_js_1 = require("../shared/string-coerce.js");
const utils_js_1 = require("../utils.js");
const agent_scope_config_js_1 = require("./agent-scope-config.js");
const agent_filter_js_1 = require("./skills/agent-filter.js");
var agent_scope_config_js_2 = require("./agent-scope-config.js");
Object.defineProperty(exports, "listAgentEntries", { enumerable: true, get: function () { return agent_scope_config_js_2.listAgentEntries; } });
Object.defineProperty(exports, "listAgentIds", { enumerable: true, get: function () { return agent_scope_config_js_2.listAgentIds; } });
Object.defineProperty(exports, "resolveAgentConfig", { enumerable: true, get: function () { return agent_scope_config_js_2.resolveAgentConfig; } });
Object.defineProperty(exports, "resolveAgentContextLimits", { enumerable: true, get: function () { return agent_scope_config_js_2.resolveAgentContextLimits; } });
Object.defineProperty(exports, "resolveAgentDir", { enumerable: true, get: function () { return agent_scope_config_js_2.resolveAgentDir; } });
Object.defineProperty(exports, "resolveAgentWorkspaceDir", { enumerable: true, get: function () { return agent_scope_config_js_2.resolveAgentWorkspaceDir; } });
Object.defineProperty(exports, "resolveDefaultAgentId", { enumerable: true, get: function () { return agent_scope_config_js_2.resolveDefaultAgentId; } });
/** Strip null bytes from paths to prevent ENOTDIR errors. */
function stripNullBytes(s) {
    // eslint-disable-next-line no-control-regex
    return s.replace(/\0/g, "");
}
function resolveSessionAgentIds(params) {
    const defaultAgentId = (0, agent_scope_config_js_1.resolveDefaultAgentId)(params.config ?? {});
    const explicitAgentIdRaw = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(params.agentId);
    const explicitAgentId = explicitAgentIdRaw ? (0, session_key_js_1.normalizeAgentId)(explicitAgentIdRaw) : null;
    const sessionKey = params.sessionKey?.trim();
    const normalizedSessionKey = sessionKey ? (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(sessionKey) : undefined;
    const parsed = normalizedSessionKey ? (0, session_key_js_1.parseAgentSessionKey)(normalizedSessionKey) : null;
    const sessionAgentId = explicitAgentId ?? (parsed?.agentId ? (0, session_key_js_1.normalizeAgentId)(parsed.agentId) : defaultAgentId);
    return { defaultAgentId, sessionAgentId };
}
function resolveSessionAgentId(params) {
    return resolveSessionAgentIds(params).sessionAgentId;
}
function resolveAgentExecutionContract(cfg, agentId) {
    const defaultContract = cfg?.agents?.defaults?.embeddedPi?.executionContract;
    if (!cfg || !agentId) {
        return defaultContract;
    }
    const agentContract = (0, agent_scope_config_js_1.resolveAgentConfig)(cfg, agentId)?.embeddedPi?.executionContract;
    return agentContract ?? defaultContract;
}
function resolveAgentSkillsFilter(cfg, agentId) {
    return (0, agent_filter_js_1.resolveEffectiveAgentSkillFilter)(cfg, agentId);
}
function resolveAgentExplicitModelPrimary(cfg, agentId) {
    const raw = (0, agent_scope_config_js_1.resolveAgentConfig)(cfg, agentId)?.model;
    return (0, string_coerce_js_1.resolvePrimaryStringValue)(raw);
}
function resolveAgentEffectiveModelPrimary(cfg, agentId) {
    return (resolveAgentExplicitModelPrimary(cfg, agentId) ??
        (0, string_coerce_js_1.resolvePrimaryStringValue)(cfg.agents?.defaults?.model));
}
// Backward-compatible alias. Prefer explicit/effective helpers at new call sites.
function resolveAgentModelPrimary(cfg, agentId) {
    return resolveAgentExplicitModelPrimary(cfg, agentId);
}
function resolveAgentModelFallbacksOverride(cfg, agentId) {
    const raw = (0, agent_scope_config_js_1.resolveAgentConfig)(cfg, agentId)?.model;
    if (!raw || typeof raw === "string") {
        return undefined;
    }
    // Important: treat an explicitly provided empty array as an override to disable global fallbacks.
    if (!Object.hasOwn(raw, "fallbacks")) {
        return undefined;
    }
    return Array.isArray(raw.fallbacks) ? raw.fallbacks : undefined;
}
function resolveFallbackAgentId(params) {
    const explicitAgentId = (0, string_coerce_js_1.normalizeOptionalString)(params.agentId) ?? "";
    if (explicitAgentId) {
        return (0, session_key_js_1.normalizeAgentId)(explicitAgentId);
    }
    return (0, session_key_js_1.resolveAgentIdFromSessionKey)(params.sessionKey);
}
function resolveRunModelFallbacksOverride(params) {
    if (!params.cfg) {
        return undefined;
    }
    return resolveAgentModelFallbacksOverride(params.cfg, resolveFallbackAgentId({ agentId: params.agentId, sessionKey: params.sessionKey }));
}
function hasConfiguredModelFallbacks(params) {
    const fallbacksOverride = resolveRunModelFallbacksOverride(params);
    const defaultFallbacks = (0, model_input_js_1.resolveAgentModelFallbackValues)(params.cfg?.agents?.defaults?.model);
    return (fallbacksOverride ?? defaultFallbacks).length > 0;
}
function resolveEffectiveModelFallbacks(params) {
    const agentFallbacksOverride = resolveAgentModelFallbacksOverride(params.cfg, params.agentId);
    if (!params.hasSessionModelOverride) {
        return agentFallbacksOverride;
    }
    const defaultFallbacks = (0, model_input_js_1.resolveAgentModelFallbackValues)(params.cfg.agents?.defaults?.model);
    return agentFallbacksOverride ?? defaultFallbacks;
}
function normalizePathForComparison(input) {
    const resolved = node_path_1.default.resolve(stripNullBytes((0, utils_js_1.resolveUserPath)(input)));
    let normalized = resolved;
    // Prefer realpath when available to normalize aliases/symlinks (for example /tmp -> /private/tmp)
    // and canonical path case without forcing case-folding on case-sensitive macOS volumes.
    try {
        normalized = node_fs_1.default.realpathSync.native(resolved);
    }
    catch {
        // Keep lexical path for non-existent directories.
    }
    if (process.platform === "win32") {
        return (0, string_coerce_js_1.lowercasePreservingWhitespace)(normalized);
    }
    return normalized;
}
function isPathWithinRoot(candidatePath, rootPath) {
    const relative = node_path_1.default.relative(rootPath, candidatePath);
    return relative === "" || (!relative.startsWith("..") && !node_path_1.default.isAbsolute(relative));
}
function resolveAgentIdsByWorkspacePath(cfg, workspacePath) {
    const normalizedWorkspacePath = normalizePathForComparison(workspacePath);
    const ids = (0, agent_scope_config_js_1.listAgentIds)(cfg);
    const matches = [];
    for (let index = 0; index < ids.length; index += 1) {
        const id = ids[index];
        const workspaceDir = normalizePathForComparison((0, agent_scope_config_js_1.resolveAgentWorkspaceDir)(cfg, id));
        if (!isPathWithinRoot(normalizedWorkspacePath, workspaceDir)) {
            continue;
        }
        matches.push({ id, workspaceDir, order: index });
    }
    matches.sort((left, right) => {
        const workspaceLengthDelta = right.workspaceDir.length - left.workspaceDir.length;
        if (workspaceLengthDelta !== 0) {
            return workspaceLengthDelta;
        }
        return left.order - right.order;
    });
    return matches.map((entry) => entry.id);
}
function resolveAgentIdByWorkspacePath(cfg, workspacePath) {
    return resolveAgentIdsByWorkspacePath(cfg, workspacePath)[0];
}
