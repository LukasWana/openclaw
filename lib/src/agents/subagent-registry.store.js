"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveSubagentRegistryPath = resolveSubagentRegistryPath;
exports.loadSubagentRegistryFromDisk = loadSubagentRegistryFromDisk;
exports.saveSubagentRegistryToDisk = saveSubagentRegistryToDisk;
const node_os_1 = __importDefault(require("node:os"));
const node_path_1 = __importDefault(require("node:path"));
const paths_js_1 = require("../config/paths.js");
const json_file_js_1 = require("../infra/json-file.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const delivery_context_js_1 = require("../utils/delivery-context.js");
const REGISTRY_VERSION = 2;
function resolveSubagentStateDir(env = process.env) {
    const explicit = env.OPENCLAW_STATE_DIR?.trim();
    if (explicit) {
        return (0, paths_js_1.resolveStateDir)(env);
    }
    if (env.VITEST || env.NODE_ENV === "test") {
        return node_path_1.default.join(node_os_1.default.tmpdir(), "openclaw-test-state", String(process.pid));
    }
    return (0, paths_js_1.resolveStateDir)(env);
}
function resolveSubagentRegistryPath() {
    return node_path_1.default.join(resolveSubagentStateDir(process.env), "subagents", "runs.json");
}
function loadSubagentRegistryFromDisk() {
    const pathname = resolveSubagentRegistryPath();
    const raw = (0, json_file_js_1.loadJsonFile)(pathname);
    if (!raw || typeof raw !== "object") {
        return new Map();
    }
    const record = raw;
    if (record.version !== 1 && record.version !== 2) {
        return new Map();
    }
    const runsRaw = record.runs;
    if (!runsRaw || typeof runsRaw !== "object") {
        return new Map();
    }
    const out = new Map();
    const isLegacy = record.version === 1;
    let migrated = false;
    for (const [runId, entry] of Object.entries(runsRaw)) {
        if (!entry || typeof entry !== "object") {
            continue;
        }
        const typed = entry;
        if (!typed.runId || typeof typed.runId !== "string") {
            continue;
        }
        const legacyCompletedAt = isLegacy && typeof typed.announceCompletedAt === "number"
            ? typed.announceCompletedAt
            : undefined;
        const cleanupCompletedAt = typeof typed.cleanupCompletedAt === "number" ? typed.cleanupCompletedAt : legacyCompletedAt;
        const cleanupHandled = typeof typed.cleanupHandled === "boolean"
            ? typed.cleanupHandled
            : isLegacy
                ? Boolean(typed.announceHandled ?? cleanupCompletedAt)
                : undefined;
        const requesterOrigin = (0, delivery_context_js_1.normalizeDeliveryContext)(typed.requesterOrigin ?? {
            channel: (0, string_coerce_js_1.readStringValue)(typed.requesterChannel),
            accountId: (0, string_coerce_js_1.readStringValue)(typed.requesterAccountId),
        });
        const childSessionKey = (0, string_coerce_js_1.readStringValue)(typed.childSessionKey)?.trim() ?? "";
        const requesterSessionKey = (0, string_coerce_js_1.readStringValue)(typed.requesterSessionKey)?.trim() ?? "";
        const controllerSessionKey = (0, string_coerce_js_1.readStringValue)(typed.controllerSessionKey)?.trim() || requesterSessionKey;
        if (!childSessionKey || !requesterSessionKey) {
            continue;
        }
        const { announceCompletedAt: _announceCompletedAt, announceHandled: _announceHandled, requesterChannel: _channel, requesterAccountId: _accountId, ...rest } = typed;
        out.set(runId, {
            ...rest,
            childSessionKey,
            requesterSessionKey,
            controllerSessionKey,
            requesterOrigin,
            cleanupCompletedAt,
            cleanupHandled,
            spawnMode: typed.spawnMode === "session" ? "session" : "run",
        });
        if (isLegacy) {
            migrated = true;
        }
    }
    if (migrated) {
        try {
            saveSubagentRegistryToDisk(out);
        }
        catch {
            // ignore migration write failures
        }
    }
    return out;
}
function saveSubagentRegistryToDisk(runs) {
    const pathname = resolveSubagentRegistryPath();
    const serialized = {};
    for (const [runId, entry] of runs.entries()) {
        serialized[runId] = entry;
    }
    const out = {
        version: REGISTRY_VERSION,
        runs: serialized,
    };
    (0, json_file_js_1.saveJsonFile)(pathname, out);
}
