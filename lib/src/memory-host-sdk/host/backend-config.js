"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveMemoryBackendConfig = resolveMemoryBackendConfig;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const agent_scope_js_1 = require("../../agents/agent-scope.js");
const parse_duration_js_1 = require("../../cli/parse-duration.js");
const session_key_js_1 = require("../../routing/session-key.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const utils_js_1 = require("../../utils.js");
const shell_argv_js_1 = require("../../utils/shell-argv.js");
const DEFAULT_BACKEND = "builtin";
const DEFAULT_CITATIONS = "auto";
const DEFAULT_QMD_INTERVAL = "5m";
const DEFAULT_QMD_DEBOUNCE_MS = 15000;
const DEFAULT_QMD_TIMEOUT_MS = 4000;
// Defaulting to `query` can be extremely slow on CPU-only systems (query expansion + rerank).
// Prefer a faster mode for interactive use; users can opt into `query` for best recall.
const DEFAULT_QMD_SEARCH_MODE = "search";
const DEFAULT_QMD_EMBED_INTERVAL = "60m";
const DEFAULT_QMD_COMMAND_TIMEOUT_MS = 30000;
const DEFAULT_QMD_UPDATE_TIMEOUT_MS = 120000;
const DEFAULT_QMD_EMBED_TIMEOUT_MS = 120000;
const DEFAULT_QMD_LIMITS = {
    maxResults: 4,
    maxSnippetChars: 450,
    maxInjectedChars: 2200,
    timeoutMs: DEFAULT_QMD_TIMEOUT_MS,
};
const DEFAULT_QMD_MCPORTER = {
    enabled: false,
    serverName: "qmd",
    startDaemon: true,
};
const DEFAULT_QMD_SCOPE = {
    default: "deny",
    rules: [
        {
            action: "allow",
            match: { chatType: "direct" },
        },
        {
            action: "allow",
            match: { chatType: "channel" },
        },
    ],
};
function sanitizeName(input) {
    const lower = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(input).replace(/[^a-z0-9-]+/g, "-");
    const trimmed = lower.replace(/^-+|-+$/g, "");
    return trimmed || "collection";
}
function scopeCollectionBase(base, agentId) {
    return `${base}-${sanitizeName(agentId)}`;
}
function canonicalizePathForContainment(rawPath) {
    const resolved = node_path_1.default.resolve(rawPath);
    let current = resolved;
    const suffix = [];
    while (true) {
        try {
            const canonical = node_path_1.default.normalize(node_fs_1.default.realpathSync.native(current));
            return node_path_1.default.normalize(node_path_1.default.join(canonical, ...suffix));
        }
        catch {
            const parent = node_path_1.default.dirname(current);
            if (parent === current) {
                return node_path_1.default.normalize(resolved);
            }
            suffix.unshift(node_path_1.default.basename(current));
            current = parent;
        }
    }
}
function isPathInsideRoot(candidatePath, rootPath) {
    const relative = node_path_1.default.relative(canonicalizePathForContainment(rootPath), canonicalizePathForContainment(candidatePath));
    return relative === "" || (!relative.startsWith("..") && !node_path_1.default.isAbsolute(relative));
}
function ensureUniqueName(base, existing) {
    let name = sanitizeName(base);
    if (!existing.has(name)) {
        existing.add(name);
        return name;
    }
    let suffix = 2;
    while (existing.has(`${name}-${suffix}`)) {
        suffix += 1;
    }
    const unique = `${name}-${suffix}`;
    existing.add(unique);
    return unique;
}
function resolvePath(raw, workspaceDir) {
    const trimmed = raw.trim();
    if (!trimmed) {
        throw new Error("path required");
    }
    if (trimmed.startsWith("~") || node_path_1.default.isAbsolute(trimmed)) {
        return node_path_1.default.normalize((0, utils_js_1.resolveUserPath)(trimmed));
    }
    return node_path_1.default.normalize(node_path_1.default.resolve(workspaceDir, trimmed));
}
function resolveIntervalMs(raw) {
    const value = raw?.trim();
    if (!value) {
        return (0, parse_duration_js_1.parseDurationMs)(DEFAULT_QMD_INTERVAL, { defaultUnit: "m" });
    }
    try {
        return (0, parse_duration_js_1.parseDurationMs)(value, { defaultUnit: "m" });
    }
    catch {
        return (0, parse_duration_js_1.parseDurationMs)(DEFAULT_QMD_INTERVAL, { defaultUnit: "m" });
    }
}
function resolveEmbedIntervalMs(raw) {
    const value = raw?.trim();
    if (!value) {
        return (0, parse_duration_js_1.parseDurationMs)(DEFAULT_QMD_EMBED_INTERVAL, { defaultUnit: "m" });
    }
    try {
        return (0, parse_duration_js_1.parseDurationMs)(value, { defaultUnit: "m" });
    }
    catch {
        return (0, parse_duration_js_1.parseDurationMs)(DEFAULT_QMD_EMBED_INTERVAL, { defaultUnit: "m" });
    }
}
function resolveDebounceMs(raw) {
    if (typeof raw === "number" && Number.isFinite(raw) && raw >= 0) {
        return Math.floor(raw);
    }
    return DEFAULT_QMD_DEBOUNCE_MS;
}
function resolveTimeoutMs(raw, fallback) {
    if (typeof raw === "number" && Number.isFinite(raw) && raw > 0) {
        return Math.floor(raw);
    }
    return fallback;
}
function resolveLimits(raw) {
    const parsed = { ...DEFAULT_QMD_LIMITS };
    if (raw?.maxResults && raw.maxResults > 0) {
        parsed.maxResults = Math.floor(raw.maxResults);
    }
    if (raw?.maxSnippetChars && raw.maxSnippetChars > 0) {
        parsed.maxSnippetChars = Math.floor(raw.maxSnippetChars);
    }
    if (raw?.maxInjectedChars && raw.maxInjectedChars > 0) {
        parsed.maxInjectedChars = Math.floor(raw.maxInjectedChars);
    }
    if (raw?.timeoutMs && raw.timeoutMs > 0) {
        parsed.timeoutMs = Math.floor(raw.timeoutMs);
    }
    return parsed;
}
function resolveSearchMode(raw) {
    if (raw === "search" || raw === "vsearch" || raw === "query") {
        return raw;
    }
    return DEFAULT_QMD_SEARCH_MODE;
}
function resolveSearchTool(raw) {
    const value = raw?.trim();
    return value ? value : undefined;
}
function resolveSessionConfig(cfg, workspaceDir) {
    const enabled = Boolean(cfg?.enabled);
    const exportDirRaw = cfg?.exportDir?.trim();
    const exportDir = exportDirRaw ? resolvePath(exportDirRaw, workspaceDir) : undefined;
    const retentionDays = cfg?.retentionDays && cfg.retentionDays > 0 ? Math.floor(cfg.retentionDays) : undefined;
    return {
        enabled,
        exportDir,
        retentionDays,
    };
}
function resolveCustomPaths(rawPaths, workspaceDir, existing, agentId) {
    if (!rawPaths?.length) {
        return [];
    }
    const collections = [];
    const seenRoots = new Set();
    rawPaths.forEach((entry, index) => {
        const trimmedPath = (0, string_coerce_js_1.normalizeOptionalString)(entry?.path);
        if (!trimmedPath) {
            return;
        }
        let resolved;
        try {
            resolved = resolvePath(trimmedPath, workspaceDir);
        }
        catch {
            return;
        }
        const pattern = (0, string_coerce_js_1.normalizeOptionalString)(entry.pattern) || "**/*.md";
        const dedupeKey = `${resolved}\u0000${pattern}`;
        if (seenRoots.has(dedupeKey)) {
            return;
        }
        seenRoots.add(dedupeKey);
        const explicitName = entry.name?.trim();
        const baseName = explicitName && !isPathInsideRoot(resolved, workspaceDir)
            ? explicitName
            : scopeCollectionBase(explicitName || `custom-${index + 1}`, agentId);
        const name = ensureUniqueName(baseName, existing);
        collections.push({
            name,
            path: resolved,
            pattern,
            kind: "custom",
        });
    });
    return collections;
}
function resolveMcporterConfig(raw) {
    const parsed = { ...DEFAULT_QMD_MCPORTER };
    if (!raw) {
        return parsed;
    }
    if (raw.enabled !== undefined) {
        parsed.enabled = raw.enabled;
    }
    if (typeof raw.serverName === "string" && raw.serverName.trim()) {
        parsed.serverName = raw.serverName.trim();
    }
    if (raw.startDaemon !== undefined) {
        parsed.startDaemon = raw.startDaemon;
    }
    // When enabled, default startDaemon to true.
    if (parsed.enabled && raw.startDaemon === undefined) {
        parsed.startDaemon = true;
    }
    return parsed;
}
function resolveDefaultCollections(include, workspaceDir, existing, agentId) {
    if (!include) {
        return [];
    }
    const entries = [
        { path: workspaceDir, pattern: "MEMORY.md", base: "memory-root" },
        { path: node_path_1.default.join(workspaceDir, "memory"), pattern: "**/*.md", base: "memory-dir" },
    ];
    return entries.map((entry) => ({
        name: ensureUniqueName(scopeCollectionBase(entry.base, agentId), existing),
        path: entry.path,
        pattern: entry.pattern,
        kind: "memory",
    }));
}
function resolveMemoryBackendConfig(params) {
    const normalizedAgentId = (0, session_key_js_1.normalizeAgentId)(params.agentId);
    const backend = params.cfg.memory?.backend ?? DEFAULT_BACKEND;
    const citations = params.cfg.memory?.citations ?? DEFAULT_CITATIONS;
    if (backend !== "qmd") {
        return { backend: "builtin", citations };
    }
    const workspaceDir = (0, agent_scope_js_1.resolveAgentWorkspaceDir)(params.cfg, normalizedAgentId);
    const qmdCfg = params.cfg.memory?.qmd;
    const includeDefaultMemory = qmdCfg?.includeDefaultMemory !== false;
    const nameSet = new Set();
    const agentEntry = params.cfg.agents?.list?.find((entry) => (0, session_key_js_1.normalizeAgentId)(entry?.id) === normalizedAgentId);
    const mergedExtraPaths = [
        ...(params.cfg.agents?.defaults?.memorySearch?.extraPaths ?? []),
        ...(agentEntry?.memorySearch?.extraPaths ?? []),
    ]
        .filter((value) => typeof value === "string")
        .map((value) => value.trim())
        .filter(Boolean);
    const dedupedExtraPaths = Array.from(new Set(mergedExtraPaths));
    const searchExtraPaths = dedupedExtraPaths.map((pathValue) => ({ path: pathValue }));
    const mergedExtraCollections = [
        ...(params.cfg.agents?.defaults?.memorySearch?.qmd?.extraCollections ?? []),
        ...(agentEntry?.memorySearch?.qmd?.extraCollections ?? []),
    ].filter((value) => value !== null && typeof value === "object" && typeof value.path === "string");
    // Combine QMD-specific paths with extraPaths and per-agent cross-agent collections.
    const allQmdPaths = [
        ...(qmdCfg?.paths ?? []),
        ...searchExtraPaths,
        ...mergedExtraCollections,
    ];
    const collections = [
        ...resolveDefaultCollections(includeDefaultMemory, workspaceDir, nameSet, normalizedAgentId),
        ...resolveCustomPaths(allQmdPaths, workspaceDir, nameSet, normalizedAgentId),
    ];
    const rawCommand = (0, string_coerce_js_1.normalizeOptionalString)(qmdCfg?.command) || "qmd";
    const parsedCommand = (0, shell_argv_js_1.splitShellArgs)(rawCommand);
    const command = parsedCommand?.[0] || rawCommand.split(/\s+/)[0] || "qmd";
    const resolved = {
        command,
        mcporter: resolveMcporterConfig(qmdCfg?.mcporter),
        searchMode: resolveSearchMode(qmdCfg?.searchMode),
        searchTool: resolveSearchTool(qmdCfg?.searchTool),
        collections,
        includeDefaultMemory,
        sessions: resolveSessionConfig(qmdCfg?.sessions, workspaceDir),
        update: {
            intervalMs: resolveIntervalMs(qmdCfg?.update?.interval),
            debounceMs: resolveDebounceMs(qmdCfg?.update?.debounceMs),
            onBoot: qmdCfg?.update?.onBoot !== false,
            waitForBootSync: qmdCfg?.update?.waitForBootSync === true,
            embedIntervalMs: resolveEmbedIntervalMs(qmdCfg?.update?.embedInterval),
            commandTimeoutMs: resolveTimeoutMs(qmdCfg?.update?.commandTimeoutMs, DEFAULT_QMD_COMMAND_TIMEOUT_MS),
            updateTimeoutMs: resolveTimeoutMs(qmdCfg?.update?.updateTimeoutMs, DEFAULT_QMD_UPDATE_TIMEOUT_MS),
            embedTimeoutMs: resolveTimeoutMs(qmdCfg?.update?.embedTimeoutMs, DEFAULT_QMD_EMBED_TIMEOUT_MS),
        },
        limits: resolveLimits(qmdCfg?.limits),
        scope: qmdCfg?.scope ?? DEFAULT_QMD_SCOPE,
    };
    return {
        backend: "qmd",
        citations,
        qmd: resolved,
    };
}
