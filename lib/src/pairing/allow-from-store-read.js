"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveChannelAllowFromPath = resolveChannelAllowFromPath;
exports.readLegacyChannelAllowFromStoreEntries = readLegacyChannelAllowFromStoreEntries;
exports.readChannelAllowFromStoreEntries = readChannelAllowFromStoreEntries;
exports.readLegacyChannelAllowFromStoreEntriesSync = readLegacyChannelAllowFromStoreEntriesSync;
exports.readChannelAllowFromStoreEntriesSync = readChannelAllowFromStoreEntriesSync;
exports.clearAllowFromStoreReadCacheForTest = clearAllowFromStoreReadCacheForTest;
const node_fs_1 = __importDefault(require("node:fs"));
const node_os_1 = __importDefault(require("node:os"));
const node_path_1 = __importDefault(require("node:path"));
const paths_js_1 = require("../config/paths.js");
const home_dir_js_1 = require("../infra/home-dir.js");
const json_store_js_1 = require("../plugin-sdk/json-store.js");
const session_key_js_1 = require("../routing/session-key.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const allowFromReadCache = new Map();
function resolveCredentialsDir(env = process.env) {
    const stateDir = (0, paths_js_1.resolveStateDir)(env, () => (0, home_dir_js_1.resolveRequiredHomeDir)(env, node_os_1.default.homedir));
    return (0, paths_js_1.resolveOAuthDir)(env, stateDir);
}
function safeChannelKey(channel) {
    const raw = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(String(channel));
    if (!raw) {
        throw new Error("invalid pairing channel");
    }
    const safe = raw.replace(/[\\/:*?"<>|]/g, "_").replace(/\.\./g, "_");
    if (!safe || safe === "_") {
        throw new Error("invalid pairing channel");
    }
    return safe;
}
function safeAccountKey(accountId) {
    const raw = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(accountId);
    if (!raw) {
        throw new Error("invalid pairing account id");
    }
    const safe = raw.replace(/[\\/:*?"<>|]/g, "_").replace(/\.\./g, "_");
    if (!safe || safe === "_") {
        throw new Error("invalid pairing account id");
    }
    return safe;
}
function resolveAllowFromPath(channel, env = process.env, accountId) {
    const base = safeChannelKey(channel);
    const normalizedAccountId = (0, string_coerce_js_1.normalizeOptionalString)(accountId) ?? "";
    if (!normalizedAccountId) {
        return node_path_1.default.join(resolveCredentialsDir(env), `${base}-allowFrom.json`);
    }
    return node_path_1.default.join(resolveCredentialsDir(env), `${base}-${safeAccountKey(normalizedAccountId)}-allowFrom.json`);
}
function dedupePreserveOrder(entries) {
    const seen = new Set();
    const out = [];
    for (const entry of entries) {
        const normalized = (0, string_coerce_js_1.normalizeOptionalString)(entry) ?? "";
        if (!normalized || seen.has(normalized)) {
            continue;
        }
        seen.add(normalized);
        out.push(normalized);
    }
    return out;
}
function normalizeRawAllowFromList(store) {
    const list = Array.isArray(store.allowFrom) ? store.allowFrom : [];
    return dedupePreserveOrder(list.map((entry) => (0, string_coerce_js_1.normalizeOptionalString)(entry) ?? "").filter(Boolean));
}
function cloneAllowFromCacheEntry(entry) {
    return {
        exists: entry.exists,
        mtimeMs: entry.mtimeMs,
        size: entry.size,
        entries: entry.entries.slice(),
    };
}
function setAllowFromReadCache(filePath, entry) {
    allowFromReadCache.set(filePath, cloneAllowFromCacheEntry(entry));
}
function resolveAllowFromReadCacheHit(params) {
    const cached = allowFromReadCache.get(params.filePath);
    if (!cached) {
        return null;
    }
    if (cached.exists !== params.exists) {
        return null;
    }
    if (!params.exists) {
        return cloneAllowFromCacheEntry(cached);
    }
    if (cached.mtimeMs !== params.mtimeMs || cached.size !== params.size) {
        return null;
    }
    return cloneAllowFromCacheEntry(cached);
}
function resolveAllowFromReadCacheOrMissing(filePath, stat) {
    const cached = resolveAllowFromReadCacheHit({
        filePath,
        exists: Boolean(stat),
        mtimeMs: stat?.mtimeMs ?? null,
        size: stat?.size ?? null,
    });
    if (cached) {
        return { entries: cached.entries, exists: cached.exists };
    }
    if (!stat) {
        setAllowFromReadCache(filePath, {
            exists: false,
            mtimeMs: null,
            size: null,
            entries: [],
        });
        return { entries: [], exists: false };
    }
    return null;
}
async function readAllowFromEntriesForPathWithExists(filePath) {
    let stat = null;
    try {
        stat = await node_fs_1.default.promises.stat(filePath);
    }
    catch (err) {
        const code = err.code;
        if (code !== "ENOENT") {
            throw err;
        }
    }
    const cachedOrMissing = resolveAllowFromReadCacheOrMissing(filePath, stat);
    if (cachedOrMissing) {
        return cachedOrMissing;
    }
    if (!stat) {
        return { entries: [], exists: false };
    }
    const { value, exists } = await (0, json_store_js_1.readJsonFileWithFallback)(filePath, {
        version: 1,
        allowFrom: [],
    });
    const entries = normalizeRawAllowFromList(value);
    setAllowFromReadCache(filePath, {
        exists,
        mtimeMs: stat.mtimeMs,
        size: stat.size,
        entries,
    });
    return { entries, exists };
}
function readAllowFromEntriesForPathSyncWithExists(filePath) {
    let stat = null;
    try {
        stat = node_fs_1.default.statSync(filePath);
    }
    catch (err) {
        const code = err.code;
        if (code !== "ENOENT") {
            return { entries: [], exists: false };
        }
    }
    const cachedOrMissing = resolveAllowFromReadCacheOrMissing(filePath, stat);
    if (cachedOrMissing) {
        return cachedOrMissing;
    }
    if (!stat) {
        return { entries: [], exists: false };
    }
    let raw = "";
    try {
        raw = node_fs_1.default.readFileSync(filePath, "utf8");
    }
    catch (err) {
        const code = err.code;
        if (code === "ENOENT") {
            return { entries: [], exists: false };
        }
        return { entries: [], exists: false };
    }
    try {
        const parsed = JSON.parse(raw);
        const entries = normalizeRawAllowFromList(parsed);
        setAllowFromReadCache(filePath, {
            exists: true,
            mtimeMs: stat.mtimeMs,
            size: stat.size,
            entries,
        });
        return { entries, exists: true };
    }
    catch {
        setAllowFromReadCache(filePath, {
            exists: true,
            mtimeMs: stat.mtimeMs,
            size: stat.size,
            entries: [],
        });
        return { entries: [], exists: true };
    }
}
function shouldIncludeLegacyAllowFromEntries(normalizedAccountId) {
    return !normalizedAccountId || normalizedAccountId === session_key_js_1.DEFAULT_ACCOUNT_ID;
}
function resolveAllowFromAccountId(accountId) {
    return (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(accountId) || session_key_js_1.DEFAULT_ACCOUNT_ID;
}
function resolveChannelAllowFromPath(channel, env = process.env, accountId) {
    return resolveAllowFromPath(channel, env, accountId);
}
async function readLegacyChannelAllowFromStoreEntries(channel, env = process.env) {
    const filePath = resolveAllowFromPath(channel, env);
    return (await readAllowFromEntriesForPathWithExists(filePath)).entries;
}
async function readChannelAllowFromStoreEntries(channel, env = process.env, accountId) {
    const resolvedAccountId = resolveAllowFromAccountId(accountId);
    if (!shouldIncludeLegacyAllowFromEntries(resolvedAccountId)) {
        return (await readAllowFromEntriesForPathWithExists(resolveAllowFromPath(channel, env, resolvedAccountId))).entries;
    }
    const scopedEntries = (await readAllowFromEntriesForPathWithExists(resolveAllowFromPath(channel, env, resolvedAccountId))).entries;
    const legacyEntries = (await readAllowFromEntriesForPathWithExists(resolveAllowFromPath(channel, env))).entries;
    return dedupePreserveOrder([...scopedEntries, ...legacyEntries]);
}
function readLegacyChannelAllowFromStoreEntriesSync(channel, env = process.env) {
    return readAllowFromEntriesForPathSyncWithExists(resolveAllowFromPath(channel, env)).entries;
}
function readChannelAllowFromStoreEntriesSync(channel, env = process.env, accountId) {
    const resolvedAccountId = resolveAllowFromAccountId(accountId);
    if (!shouldIncludeLegacyAllowFromEntries(resolvedAccountId)) {
        return readAllowFromEntriesForPathSyncWithExists(resolveAllowFromPath(channel, env, resolvedAccountId)).entries;
    }
    const scopedEntries = readAllowFromEntriesForPathSyncWithExists(resolveAllowFromPath(channel, env, resolvedAccountId)).entries;
    const legacyEntries = readAllowFromEntriesForPathSyncWithExists(resolveAllowFromPath(channel, env)).entries;
    return dedupePreserveOrder([...scopedEntries, ...legacyEntries]);
}
function clearAllowFromStoreReadCacheForTest() {
    allowFromReadCache.clear();
}
