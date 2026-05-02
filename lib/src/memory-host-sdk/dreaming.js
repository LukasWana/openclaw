"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveMemoryCorePluginConfig = exports.DEFAULT_MEMORY_DREAMING_BUDGET = exports.DEFAULT_MEMORY_DREAMING_THINKING = exports.DEFAULT_MEMORY_DREAMING_SPEED = exports.DEFAULT_MEMORY_REM_DREAMING_MIN_PATTERN_STRENGTH = exports.DEFAULT_MEMORY_REM_DREAMING_LIMIT = exports.DEFAULT_MEMORY_REM_DREAMING_LOOKBACK_DAYS = exports.DEFAULT_MEMORY_REM_DREAMING_CRON_EXPR = exports.DEFAULT_MEMORY_DEEP_DREAMING_RECOVERY_AUTO_WRITE_MIN_CONFIDENCE = exports.DEFAULT_MEMORY_DEEP_DREAMING_RECOVERY_MIN_CONFIDENCE = exports.DEFAULT_MEMORY_DEEP_DREAMING_RECOVERY_MAX_CANDIDATES = exports.DEFAULT_MEMORY_DEEP_DREAMING_RECOVERY_LOOKBACK_DAYS = exports.DEFAULT_MEMORY_DEEP_DREAMING_RECOVERY_TRIGGER_BELOW_HEALTH = exports.DEFAULT_MEMORY_DEEP_DREAMING_RECOVERY_ENABLED = exports.DEFAULT_MEMORY_DEEP_DREAMING_MAX_AGE_DAYS = exports.DEFAULT_MEMORY_DEEP_DREAMING_RECENCY_HALF_LIFE_DAYS = exports.DEFAULT_MEMORY_DEEP_DREAMING_MIN_UNIQUE_QUERIES = exports.DEFAULT_MEMORY_DEEP_DREAMING_MIN_RECALL_COUNT = exports.DEFAULT_MEMORY_DEEP_DREAMING_MIN_SCORE = exports.DEFAULT_MEMORY_DEEP_DREAMING_LIMIT = exports.DEFAULT_MEMORY_DEEP_DREAMING_CRON_EXPR = exports.DEFAULT_MEMORY_LIGHT_DREAMING_DEDUPE_SIMILARITY = exports.DEFAULT_MEMORY_LIGHT_DREAMING_LIMIT = exports.DEFAULT_MEMORY_LIGHT_DREAMING_LOOKBACK_DAYS = exports.DEFAULT_MEMORY_LIGHT_DREAMING_CRON_EXPR = exports.DEFAULT_MEMORY_DREAMING_PLUGIN_ID = exports.DEFAULT_MEMORY_DREAMING_FREQUENCY = exports.DEFAULT_MEMORY_DREAMING_SEPARATE_REPORTS = exports.DEFAULT_MEMORY_DREAMING_STORAGE_MODE = exports.DEFAULT_MEMORY_DREAMING_VERBOSE_LOGGING = exports.DEFAULT_MEMORY_DREAMING_TIMEZONE = exports.DEFAULT_MEMORY_DREAMING_ENABLED = void 0;
exports.resolveMemoryDreamingPluginId = resolveMemoryDreamingPluginId;
exports.resolveMemoryDreamingPluginConfig = resolveMemoryDreamingPluginConfig;
exports.resolveMemoryDreamingConfig = resolveMemoryDreamingConfig;
exports.resolveMemoryDeepDreamingConfig = resolveMemoryDeepDreamingConfig;
exports.resolveMemoryLightDreamingConfig = resolveMemoryLightDreamingConfig;
exports.resolveMemoryRemDreamingConfig = resolveMemoryRemDreamingConfig;
exports.formatMemoryDreamingDay = formatMemoryDreamingDay;
exports.isSameMemoryDreamingDay = isSameMemoryDreamingDay;
exports.resolveMemoryDreamingWorkspaces = resolveMemoryDreamingWorkspaces;
const node_path_1 = __importDefault(require("node:path"));
const agent_scope_js_1 = require("../agents/agent-scope.js");
const record_coerce_js_1 = require("../shared/record-coerce.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
exports.DEFAULT_MEMORY_DREAMING_ENABLED = false;
exports.DEFAULT_MEMORY_DREAMING_TIMEZONE = undefined;
exports.DEFAULT_MEMORY_DREAMING_VERBOSE_LOGGING = false;
exports.DEFAULT_MEMORY_DREAMING_STORAGE_MODE = "separate";
exports.DEFAULT_MEMORY_DREAMING_SEPARATE_REPORTS = false;
exports.DEFAULT_MEMORY_DREAMING_FREQUENCY = "0 3 * * *";
exports.DEFAULT_MEMORY_DREAMING_PLUGIN_ID = "memory-core";
exports.DEFAULT_MEMORY_LIGHT_DREAMING_CRON_EXPR = "0 */6 * * *";
exports.DEFAULT_MEMORY_LIGHT_DREAMING_LOOKBACK_DAYS = 2;
exports.DEFAULT_MEMORY_LIGHT_DREAMING_LIMIT = 100;
exports.DEFAULT_MEMORY_LIGHT_DREAMING_DEDUPE_SIMILARITY = 0.9;
exports.DEFAULT_MEMORY_DEEP_DREAMING_CRON_EXPR = "0 3 * * *";
exports.DEFAULT_MEMORY_DEEP_DREAMING_LIMIT = 10;
exports.DEFAULT_MEMORY_DEEP_DREAMING_MIN_SCORE = 0.8;
exports.DEFAULT_MEMORY_DEEP_DREAMING_MIN_RECALL_COUNT = 3;
exports.DEFAULT_MEMORY_DEEP_DREAMING_MIN_UNIQUE_QUERIES = 3;
exports.DEFAULT_MEMORY_DEEP_DREAMING_RECENCY_HALF_LIFE_DAYS = 14;
exports.DEFAULT_MEMORY_DEEP_DREAMING_MAX_AGE_DAYS = 30;
exports.DEFAULT_MEMORY_DEEP_DREAMING_RECOVERY_ENABLED = true;
exports.DEFAULT_MEMORY_DEEP_DREAMING_RECOVERY_TRIGGER_BELOW_HEALTH = 0.35;
exports.DEFAULT_MEMORY_DEEP_DREAMING_RECOVERY_LOOKBACK_DAYS = 30;
exports.DEFAULT_MEMORY_DEEP_DREAMING_RECOVERY_MAX_CANDIDATES = 20;
exports.DEFAULT_MEMORY_DEEP_DREAMING_RECOVERY_MIN_CONFIDENCE = 0.9;
exports.DEFAULT_MEMORY_DEEP_DREAMING_RECOVERY_AUTO_WRITE_MIN_CONFIDENCE = 0.97;
exports.DEFAULT_MEMORY_REM_DREAMING_CRON_EXPR = "0 5 * * 0";
exports.DEFAULT_MEMORY_REM_DREAMING_LOOKBACK_DAYS = 7;
exports.DEFAULT_MEMORY_REM_DREAMING_LIMIT = 10;
exports.DEFAULT_MEMORY_REM_DREAMING_MIN_PATTERN_STRENGTH = 0.75;
exports.DEFAULT_MEMORY_DREAMING_SPEED = "balanced";
exports.DEFAULT_MEMORY_DREAMING_THINKING = "medium";
exports.DEFAULT_MEMORY_DREAMING_BUDGET = "medium";
const DEFAULT_MEMORY_LIGHT_DREAMING_SOURCES = [
    "daily",
    "sessions",
    "recall",
];
const DEFAULT_MEMORY_DEEP_DREAMING_SOURCES = [
    "daily",
    "memory",
    "sessions",
    "logs",
    "recall",
];
const DEFAULT_MEMORY_REM_DREAMING_SOURCES = ["memory", "daily", "deep"];
function normalizeTrimmedString(value) {
    if (typeof value !== "string") {
        return undefined;
    }
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : undefined;
}
function normalizeNonNegativeInt(value, fallback) {
    const normalized = (0, string_coerce_js_1.normalizeStringifiedOptionalString)(value);
    if (typeof value === "string" && !normalized) {
        return fallback;
    }
    const num = typeof value === "string" ? Number(normalized) : Number(value);
    if (!Number.isFinite(num)) {
        return fallback;
    }
    const floored = Math.floor(num);
    if (floored < 0) {
        return fallback;
    }
    return floored;
}
function normalizeOptionalPositiveInt(value) {
    if (value === undefined || value === null) {
        return undefined;
    }
    const normalized = (0, string_coerce_js_1.normalizeStringifiedOptionalString)(value);
    if (typeof value === "string" && !normalized) {
        return undefined;
    }
    const num = typeof value === "string" ? Number(normalized) : Number(value);
    if (!Number.isFinite(num)) {
        return undefined;
    }
    const floored = Math.floor(num);
    if (floored <= 0) {
        return undefined;
    }
    return floored;
}
function normalizeBoolean(value, fallback) {
    if (typeof value === "boolean") {
        return value;
    }
    if (typeof value === "string") {
        const normalized = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(value);
        if (normalized === "true") {
            return true;
        }
        if (normalized === "false") {
            return false;
        }
    }
    return fallback;
}
function normalizeScore(value, fallback) {
    const normalized = (0, string_coerce_js_1.normalizeStringifiedOptionalString)(value);
    if (typeof value === "string" && !normalized) {
        return fallback;
    }
    const num = typeof value === "string" ? Number(normalized) : Number(value);
    if (!Number.isFinite(num) || num < 0 || num > 1) {
        return fallback;
    }
    return num;
}
function normalizeSimilarity(value, fallback) {
    return normalizeScore(value, fallback);
}
function normalizeStringArray(value, allowed, fallback) {
    if (!Array.isArray(value)) {
        return [...fallback];
    }
    const allowedSet = new Set(allowed);
    const normalized = [];
    for (const entry of value) {
        const normalizedEntry = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(entry);
        if (!normalizedEntry || !allowedSet.has(normalizedEntry)) {
            continue;
        }
        if (!normalized.includes(normalizedEntry)) {
            normalized.push(normalizedEntry);
        }
    }
    return normalized.length > 0 ? normalized : [...fallback];
}
function normalizeStorageMode(value) {
    const normalized = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(value);
    if (normalized === "inline" || normalized === "separate" || normalized === "both") {
        return normalized;
    }
    return exports.DEFAULT_MEMORY_DREAMING_STORAGE_MODE;
}
function normalizeSpeed(value) {
    const normalized = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(value);
    if (normalized === "fast" || normalized === "balanced" || normalized === "slow") {
        return normalized;
    }
    return undefined;
}
function normalizeThinking(value) {
    const normalized = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(value);
    if (normalized === "low" || normalized === "medium" || normalized === "high") {
        return normalized;
    }
    return undefined;
}
function normalizeBudget(value) {
    const normalized = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(value);
    if (normalized === "cheap" || normalized === "medium" || normalized === "expensive") {
        return normalized;
    }
    return undefined;
}
function resolveExecutionConfig(value, fallback) {
    const record = (0, record_coerce_js_1.asNullableRecord)(value);
    const maxOutputTokens = normalizeOptionalPositiveInt(record?.maxOutputTokens);
    const timeoutMs = normalizeOptionalPositiveInt(record?.timeoutMs);
    const temperatureRaw = record?.temperature;
    const temperature = typeof temperatureRaw === "number" && Number.isFinite(temperatureRaw) && temperatureRaw >= 0
        ? Math.min(2, temperatureRaw)
        : undefined;
    return {
        speed: normalizeSpeed(record?.speed) ?? fallback.speed,
        thinking: normalizeThinking(record?.thinking) ?? fallback.thinking,
        budget: normalizeBudget(record?.budget) ?? fallback.budget,
        ...(normalizeTrimmedString(record?.model)
            ? { model: normalizeTrimmedString(record?.model) }
            : {}),
        ...(typeof maxOutputTokens === "number" ? { maxOutputTokens } : {}),
        ...(typeof temperature === "number" ? { temperature } : {}),
        ...(typeof timeoutMs === "number" ? { timeoutMs } : {}),
    };
}
function normalizePathForComparison(input) {
    const normalized = node_path_1.default.resolve(input);
    return process.platform === "win32" ? (0, string_coerce_js_1.lowercasePreservingWhitespace)(normalized) : normalized;
}
function formatLocalIsoDay(epochMs) {
    const date = new Date(epochMs);
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
}
function resolveMemoryDreamingPluginId(cfg) {
    const root = (0, record_coerce_js_1.asNullableRecord)(cfg);
    const plugins = (0, record_coerce_js_1.asNullableRecord)(root?.plugins);
    const slots = (0, record_coerce_js_1.asNullableRecord)(plugins?.slots);
    const configuredSlot = normalizeTrimmedString(slots?.memory);
    if (configuredSlot && (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(configuredSlot) !== "none") {
        return configuredSlot;
    }
    return exports.DEFAULT_MEMORY_DREAMING_PLUGIN_ID;
}
function resolveMemoryDreamingPluginConfig(cfg) {
    const root = (0, record_coerce_js_1.asNullableRecord)(cfg);
    const plugins = (0, record_coerce_js_1.asNullableRecord)(root?.plugins);
    const entries = (0, record_coerce_js_1.asNullableRecord)(plugins?.entries);
    const pluginId = resolveMemoryDreamingPluginId(cfg);
    const memoryPlugin = (0, record_coerce_js_1.asNullableRecord)(entries?.[pluginId]);
    return (0, record_coerce_js_1.asNullableRecord)(memoryPlugin?.config) ?? undefined;
}
// Keep the legacy helper name exported until downstream memory plugins migrate.
exports.resolveMemoryCorePluginConfig = resolveMemoryDreamingPluginConfig;
function resolveMemoryDreamingConfig(params) {
    const dreaming = (0, record_coerce_js_1.asNullableRecord)(params.pluginConfig?.dreaming);
    const frequency = normalizeTrimmedString(dreaming?.frequency) ?? exports.DEFAULT_MEMORY_DREAMING_FREQUENCY;
    const timezone = normalizeTrimmedString(dreaming?.timezone) ??
        normalizeTrimmedString(params.cfg?.agents?.defaults?.userTimezone) ??
        exports.DEFAULT_MEMORY_DREAMING_TIMEZONE;
    const storage = (0, record_coerce_js_1.asNullableRecord)(dreaming?.storage);
    const execution = (0, record_coerce_js_1.asNullableRecord)(dreaming?.execution);
    const phases = (0, record_coerce_js_1.asNullableRecord)(dreaming?.phases);
    const defaultExecution = resolveExecutionConfig(execution?.defaults, {
        speed: exports.DEFAULT_MEMORY_DREAMING_SPEED,
        thinking: exports.DEFAULT_MEMORY_DREAMING_THINKING,
        budget: exports.DEFAULT_MEMORY_DREAMING_BUDGET,
    });
    const light = (0, record_coerce_js_1.asNullableRecord)(phases?.light);
    const deep = (0, record_coerce_js_1.asNullableRecord)(phases?.deep);
    const rem = (0, record_coerce_js_1.asNullableRecord)(phases?.rem);
    const deepRecovery = (0, record_coerce_js_1.asNullableRecord)(deep?.recovery);
    const maxAgeDays = normalizeOptionalPositiveInt(deep?.maxAgeDays);
    return {
        enabled: normalizeBoolean(dreaming?.enabled, exports.DEFAULT_MEMORY_DREAMING_ENABLED),
        frequency,
        ...(timezone ? { timezone } : {}),
        verboseLogging: normalizeBoolean(dreaming?.verboseLogging, exports.DEFAULT_MEMORY_DREAMING_VERBOSE_LOGGING),
        storage: {
            mode: normalizeStorageMode(storage?.mode),
            separateReports: normalizeBoolean(storage?.separateReports, exports.DEFAULT_MEMORY_DREAMING_SEPARATE_REPORTS),
        },
        execution: {
            defaults: defaultExecution,
        },
        phases: {
            light: {
                enabled: normalizeBoolean(light?.enabled, true),
                cron: frequency,
                lookbackDays: normalizeNonNegativeInt(light?.lookbackDays, exports.DEFAULT_MEMORY_LIGHT_DREAMING_LOOKBACK_DAYS),
                limit: normalizeNonNegativeInt(light?.limit, exports.DEFAULT_MEMORY_LIGHT_DREAMING_LIMIT),
                dedupeSimilarity: normalizeSimilarity(light?.dedupeSimilarity, exports.DEFAULT_MEMORY_LIGHT_DREAMING_DEDUPE_SIMILARITY),
                sources: normalizeStringArray(light?.sources, ["daily", "sessions", "recall"], DEFAULT_MEMORY_LIGHT_DREAMING_SOURCES),
                execution: resolveExecutionConfig(light?.execution, {
                    ...defaultExecution,
                    speed: "fast",
                    thinking: "low",
                    budget: "cheap",
                }),
            },
            deep: {
                enabled: normalizeBoolean(deep?.enabled, true),
                cron: frequency,
                limit: normalizeNonNegativeInt(deep?.limit, exports.DEFAULT_MEMORY_DEEP_DREAMING_LIMIT),
                minScore: normalizeScore(deep?.minScore, exports.DEFAULT_MEMORY_DEEP_DREAMING_MIN_SCORE),
                minRecallCount: normalizeNonNegativeInt(deep?.minRecallCount, exports.DEFAULT_MEMORY_DEEP_DREAMING_MIN_RECALL_COUNT),
                minUniqueQueries: normalizeNonNegativeInt(deep?.minUniqueQueries, exports.DEFAULT_MEMORY_DEEP_DREAMING_MIN_UNIQUE_QUERIES),
                recencyHalfLifeDays: normalizeNonNegativeInt(deep?.recencyHalfLifeDays, exports.DEFAULT_MEMORY_DEEP_DREAMING_RECENCY_HALF_LIFE_DAYS),
                ...(typeof maxAgeDays === "number"
                    ? { maxAgeDays }
                    : typeof exports.DEFAULT_MEMORY_DEEP_DREAMING_MAX_AGE_DAYS === "number"
                        ? { maxAgeDays: exports.DEFAULT_MEMORY_DEEP_DREAMING_MAX_AGE_DAYS }
                        : {}),
                sources: normalizeStringArray(deep?.sources, ["daily", "memory", "sessions", "logs", "recall"], DEFAULT_MEMORY_DEEP_DREAMING_SOURCES),
                recovery: {
                    enabled: normalizeBoolean(deepRecovery?.enabled, exports.DEFAULT_MEMORY_DEEP_DREAMING_RECOVERY_ENABLED),
                    triggerBelowHealth: normalizeScore(deepRecovery?.triggerBelowHealth, exports.DEFAULT_MEMORY_DEEP_DREAMING_RECOVERY_TRIGGER_BELOW_HEALTH),
                    lookbackDays: normalizeNonNegativeInt(deepRecovery?.lookbackDays, exports.DEFAULT_MEMORY_DEEP_DREAMING_RECOVERY_LOOKBACK_DAYS),
                    maxRecoveredCandidates: normalizeNonNegativeInt(deepRecovery?.maxRecoveredCandidates, exports.DEFAULT_MEMORY_DEEP_DREAMING_RECOVERY_MAX_CANDIDATES),
                    minRecoveryConfidence: normalizeScore(deepRecovery?.minRecoveryConfidence, exports.DEFAULT_MEMORY_DEEP_DREAMING_RECOVERY_MIN_CONFIDENCE),
                    autoWriteMinConfidence: normalizeScore(deepRecovery?.autoWriteMinConfidence, exports.DEFAULT_MEMORY_DEEP_DREAMING_RECOVERY_AUTO_WRITE_MIN_CONFIDENCE),
                },
                execution: resolveExecutionConfig(deep?.execution, {
                    ...defaultExecution,
                    speed: "balanced",
                    thinking: "high",
                    budget: "medium",
                }),
            },
            rem: {
                enabled: normalizeBoolean(rem?.enabled, true),
                cron: frequency,
                lookbackDays: normalizeNonNegativeInt(rem?.lookbackDays, exports.DEFAULT_MEMORY_REM_DREAMING_LOOKBACK_DAYS),
                limit: normalizeNonNegativeInt(rem?.limit, exports.DEFAULT_MEMORY_REM_DREAMING_LIMIT),
                minPatternStrength: normalizeScore(rem?.minPatternStrength, exports.DEFAULT_MEMORY_REM_DREAMING_MIN_PATTERN_STRENGTH),
                sources: normalizeStringArray(rem?.sources, ["memory", "daily", "deep"], DEFAULT_MEMORY_REM_DREAMING_SOURCES),
                execution: resolveExecutionConfig(rem?.execution, {
                    ...defaultExecution,
                    speed: "slow",
                    thinking: "high",
                    budget: "expensive",
                }),
            },
        },
    };
}
function resolveMemoryDeepDreamingConfig(params) {
    const resolved = resolveMemoryDreamingConfig(params);
    return {
        ...resolved.phases.deep,
        enabled: resolved.enabled && resolved.phases.deep.enabled,
        ...(resolved.timezone ? { timezone: resolved.timezone } : {}),
        verboseLogging: resolved.verboseLogging,
        storage: resolved.storage,
    };
}
function resolveMemoryLightDreamingConfig(params) {
    const resolved = resolveMemoryDreamingConfig(params);
    return {
        ...resolved.phases.light,
        enabled: resolved.enabled && resolved.phases.light.enabled,
        ...(resolved.timezone ? { timezone: resolved.timezone } : {}),
        verboseLogging: resolved.verboseLogging,
        storage: resolved.storage,
    };
}
function resolveMemoryRemDreamingConfig(params) {
    const resolved = resolveMemoryDreamingConfig(params);
    return {
        ...resolved.phases.rem,
        enabled: resolved.enabled && resolved.phases.rem.enabled,
        ...(resolved.timezone ? { timezone: resolved.timezone } : {}),
        verboseLogging: resolved.verboseLogging,
        storage: resolved.storage,
    };
}
function formatMemoryDreamingDay(epochMs, timezone) {
    if (!timezone) {
        return formatLocalIsoDay(epochMs);
    }
    try {
        const parts = new Intl.DateTimeFormat("en-CA", {
            timeZone: timezone,
            year: "numeric",
            month: "2-digit",
            day: "2-digit",
        }).formatToParts(new Date(epochMs));
        const values = new Map(parts.map((part) => [part.type, part.value]));
        const year = values.get("year");
        const month = values.get("month");
        const day = values.get("day");
        if (year && month && day) {
            return `${year}-${month}-${day}`;
        }
    }
    catch {
        // Fall back to host-local day for invalid or unsupported timezones.
    }
    return formatLocalIsoDay(epochMs);
}
function isSameMemoryDreamingDay(firstEpochMs, secondEpochMs, timezone) {
    return (formatMemoryDreamingDay(firstEpochMs, timezone) ===
        formatMemoryDreamingDay(secondEpochMs, timezone));
}
function resolveMemoryDreamingWorkspaces(cfg) {
    const configured = Array.isArray(cfg.agents?.list) ? cfg.agents.list : [];
    const agentIds = [];
    const seenAgents = new Set();
    for (const entry of configured) {
        if (!entry || typeof entry !== "object" || typeof entry.id !== "string") {
            continue;
        }
        const id = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(entry.id);
        if (!id || seenAgents.has(id)) {
            continue;
        }
        seenAgents.add(id);
        agentIds.push(id);
    }
    if (agentIds.length === 0) {
        agentIds.push((0, agent_scope_js_1.resolveDefaultAgentId)(cfg));
    }
    const byWorkspace = new Map();
    for (const agentId of agentIds) {
        const workspaceDir = (0, agent_scope_js_1.resolveAgentWorkspaceDir)(cfg, agentId)?.trim();
        if (!workspaceDir) {
            continue;
        }
        const key = normalizePathForComparison(workspaceDir);
        const existing = byWorkspace.get(key);
        if (existing) {
            existing.agentIds.push(agentId);
            continue;
        }
        byWorkspace.set(key, { workspaceDir, agentIds: [agentId] });
    }
    return [...byWorkspace.values()];
}
