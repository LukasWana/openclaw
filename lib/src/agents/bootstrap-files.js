"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.isWorkspaceBootstrapPending = exports.FULL_BOOTSTRAP_COMPLETED_CUSTOM_TYPE = void 0;
exports._resetBootstrapWarningCacheForTest = _resetBootstrapWarningCacheForTest;
exports.resolveContextInjectionMode = resolveContextInjectionMode;
exports.hasCompletedBootstrapTurn = hasCompletedBootstrapTurn;
exports.makeBootstrapWarn = makeBootstrapWarn;
exports.resolveBootstrapFilesForRun = resolveBootstrapFilesForRun;
exports.resolveBootstrapContextForRun = resolveBootstrapContextForRun;
const promises_1 = __importDefault(require("node:fs/promises"));
const string_coerce_js_1 = require("../shared/string-coerce.js");
const agent_scope_js_1 = require("./agent-scope.js");
const bootstrap_cache_js_1 = require("./bootstrap-cache.js");
const bootstrap_hooks_js_1 = require("./bootstrap-hooks.js");
const heartbeat_system_prompt_js_1 = require("./heartbeat-system-prompt.js");
const pi_embedded_helpers_js_1 = require("./pi-embedded-helpers.js");
const workspace_js_1 = require("./workspace.js");
Object.defineProperty(exports, "isWorkspaceBootstrapPending", { enumerable: true, get: function () { return workspace_js_1.isWorkspaceBootstrapPending; } });
const CONTINUATION_SCAN_MAX_TAIL_BYTES = 256 * 1024;
const CONTINUATION_SCAN_MAX_RECORDS = 500;
exports.FULL_BOOTSTRAP_COMPLETED_CUSTOM_TYPE = "openclaw:bootstrap-context:full";
const BOOTSTRAP_WARNING_DEDUPE_LIMIT = 1024;
const seenBootstrapWarnings = new Set();
const bootstrapWarningOrder = [];
function rememberBootstrapWarning(key) {
    if (seenBootstrapWarnings.has(key)) {
        return false;
    }
    if (seenBootstrapWarnings.size >= BOOTSTRAP_WARNING_DEDUPE_LIMIT) {
        const oldest = bootstrapWarningOrder.shift();
        if (oldest) {
            seenBootstrapWarnings.delete(oldest);
        }
    }
    seenBootstrapWarnings.add(key);
    bootstrapWarningOrder.push(key);
    return true;
}
function _resetBootstrapWarningCacheForTest() {
    seenBootstrapWarnings.clear();
    bootstrapWarningOrder.length = 0;
}
function resolveContextInjectionMode(config) {
    return config?.agents?.defaults?.contextInjection ?? "always";
}
async function hasCompletedBootstrapTurn(sessionFile) {
    try {
        const stat = await promises_1.default.lstat(sessionFile);
        if (stat.isSymbolicLink()) {
            return false;
        }
        const fh = await promises_1.default.open(sessionFile, "r");
        try {
            const bytesToRead = Math.min(stat.size, CONTINUATION_SCAN_MAX_TAIL_BYTES);
            if (bytesToRead <= 0) {
                return false;
            }
            const start = stat.size - bytesToRead;
            const buffer = Buffer.allocUnsafe(bytesToRead);
            const { bytesRead } = await fh.read(buffer, 0, bytesToRead, start);
            let text = buffer.toString("utf-8", 0, bytesRead);
            if (start > 0) {
                const firstNewline = text.indexOf("\n");
                if (firstNewline === -1) {
                    return false;
                }
                text = text.slice(firstNewline + 1);
            }
            const records = text
                .split(/\r?\n/u)
                .filter((line) => line.trim().length > 0)
                .slice(-CONTINUATION_SCAN_MAX_RECORDS);
            let compactedAfterLatestAssistant = false;
            for (let i = records.length - 1; i >= 0; i--) {
                const line = records[i];
                if (!line) {
                    continue;
                }
                let entry;
                try {
                    entry = JSON.parse(line);
                }
                catch {
                    continue;
                }
                const record = entry;
                if (record?.type === "compaction") {
                    compactedAfterLatestAssistant = true;
                    continue;
                }
                if (record?.type === "custom" &&
                    record.customType === exports.FULL_BOOTSTRAP_COMPLETED_CUSTOM_TYPE) {
                    return !compactedAfterLatestAssistant;
                }
            }
            return false;
        }
        finally {
            await fh.close();
        }
    }
    catch {
        return false;
    }
}
function makeBootstrapWarn(params) {
    const warn = params.warn;
    if (!warn) {
        return undefined;
    }
    const workspacePrefix = params.workspaceDir ?? "";
    return (message) => {
        const key = `${workspacePrefix}\u0000${params.sessionLabel}\u0000${message}`;
        if (!rememberBootstrapWarning(key)) {
            return;
        }
        warn(`${message} (sessionKey=${params.sessionLabel})`);
    };
}
function sanitizeBootstrapFiles(files, warn) {
    const sanitized = [];
    for (const file of files) {
        const pathValue = (0, string_coerce_js_1.normalizeOptionalString)(file.path) ?? "";
        if (!pathValue) {
            warn?.(`skipping bootstrap file "${file.name}" — missing or invalid "path" field (hook may have used "filePath" instead)`);
            continue;
        }
        sanitized.push({ ...file, path: pathValue });
    }
    return sanitized;
}
function applyContextModeFilter(params) {
    const contextMode = params.contextMode ?? "full";
    const runKind = params.runKind ?? "default";
    if (contextMode !== "lightweight") {
        return params.files;
    }
    if (runKind === "heartbeat") {
        return params.files.filter((file) => file.name === "HEARTBEAT.md");
    }
    // cron/default lightweight mode keeps bootstrap context empty on purpose.
    return [];
}
function shouldExcludeHeartbeatBootstrapFile(params) {
    if (!params.config || params.runKind === "heartbeat") {
        return false;
    }
    const { defaultAgentId, sessionAgentId } = (0, agent_scope_js_1.resolveSessionAgentIds)({
        sessionKey: params.sessionKey ?? params.sessionId,
        config: params.config,
        agentId: params.agentId,
    });
    if (sessionAgentId !== defaultAgentId) {
        return false;
    }
    return !(0, heartbeat_system_prompt_js_1.shouldIncludeHeartbeatGuidanceForSystemPrompt)({
        config: params.config,
        agentId: sessionAgentId,
        defaultAgentId,
    });
}
function filterHeartbeatBootstrapFile(files, excludeHeartbeatBootstrapFile) {
    if (!excludeHeartbeatBootstrapFile) {
        return files;
    }
    return files.filter((file) => file.name !== workspace_js_1.DEFAULT_HEARTBEAT_FILENAME);
}
async function resolveBootstrapFilesForRun(params) {
    const excludeHeartbeatBootstrapFile = shouldExcludeHeartbeatBootstrapFile(params);
    const sessionKey = params.sessionKey ?? params.sessionId;
    const rawFiles = params.sessionKey
        ? await (0, bootstrap_cache_js_1.getOrLoadBootstrapFiles)({
            workspaceDir: params.workspaceDir,
            sessionKey: params.sessionKey,
        })
        : await (0, workspace_js_1.loadWorkspaceBootstrapFiles)(params.workspaceDir);
    const bootstrapFiles = applyContextModeFilter({
        files: (0, workspace_js_1.filterBootstrapFilesForSession)(rawFiles, sessionKey),
        contextMode: params.contextMode,
        runKind: params.runKind,
    });
    const updated = await (0, bootstrap_hooks_js_1.applyBootstrapHookOverrides)({
        files: bootstrapFiles,
        workspaceDir: params.workspaceDir,
        config: params.config,
        sessionKey: params.sessionKey,
        sessionId: params.sessionId,
        agentId: params.agentId,
    });
    return sanitizeBootstrapFiles(filterHeartbeatBootstrapFile(updated, excludeHeartbeatBootstrapFile), params.warn);
}
async function resolveBootstrapContextForRun(params) {
    const bootstrapFiles = await resolveBootstrapFilesForRun(params);
    const contextFiles = (0, pi_embedded_helpers_js_1.buildBootstrapContextFiles)(bootstrapFiles, {
        maxChars: (0, pi_embedded_helpers_js_1.resolveBootstrapMaxChars)(params.config),
        totalMaxChars: (0, pi_embedded_helpers_js_1.resolveBootstrapTotalMaxChars)(params.config),
        warn: params.warn,
    });
    return { bootstrapFiles, contextFiles };
}
