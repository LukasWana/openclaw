"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.DEFAULT_CRON_RUN_LOG_KEEP_LINES = exports.DEFAULT_CRON_RUN_LOG_MAX_BYTES = void 0;
exports.resolveCronRunLogPath = resolveCronRunLogPath;
exports.resolveCronRunLogPruneOptions = resolveCronRunLogPruneOptions;
exports.getPendingCronRunLogWriteCountForTests = getPendingCronRunLogWriteCountForTests;
exports.appendCronRunLog = appendCronRunLog;
exports.readCronRunLogEntries = readCronRunLogEntries;
exports.readCronRunLogEntriesPage = readCronRunLogEntriesPage;
exports.readCronRunLogEntriesPageAll = readCronRunLogEntriesPageAll;
const promises_1 = __importDefault(require("node:fs/promises"));
const node_path_1 = __importDefault(require("node:path"));
const parse_bytes_js_1 = require("../cli/parse-bytes.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
function assertSafeCronRunLogJobId(jobId) {
    const trimmed = jobId.trim();
    if (!trimmed) {
        throw new Error("invalid cron run log job id");
    }
    if (trimmed.includes("/") || trimmed.includes("\\") || trimmed.includes("\0")) {
        throw new Error("invalid cron run log job id");
    }
    return trimmed;
}
function resolveCronRunLogPath(params) {
    const storePath = node_path_1.default.resolve(params.storePath);
    const dir = node_path_1.default.dirname(storePath);
    const runsDir = node_path_1.default.resolve(dir, "runs");
    const safeJobId = assertSafeCronRunLogJobId(params.jobId);
    const resolvedPath = node_path_1.default.resolve(runsDir, `${safeJobId}.jsonl`);
    if (!resolvedPath.startsWith(`${runsDir}${node_path_1.default.sep}`)) {
        throw new Error("invalid cron run log job id");
    }
    return resolvedPath;
}
const writesByPath = new Map();
async function setSecureFileMode(filePath) {
    await promises_1.default.chmod(filePath, 0o600).catch(() => undefined);
}
exports.DEFAULT_CRON_RUN_LOG_MAX_BYTES = 2000000;
exports.DEFAULT_CRON_RUN_LOG_KEEP_LINES = 2000;
function resolveCronRunLogPruneOptions(cfg) {
    let maxBytes = exports.DEFAULT_CRON_RUN_LOG_MAX_BYTES;
    if (cfg?.maxBytes !== undefined) {
        try {
            const configuredMaxBytes = (0, string_coerce_js_1.normalizeStringifiedOptionalString)(cfg.maxBytes);
            if (configuredMaxBytes) {
                maxBytes = (0, parse_bytes_js_1.parseByteSize)(configuredMaxBytes, { defaultUnit: "b" });
            }
        }
        catch {
            maxBytes = exports.DEFAULT_CRON_RUN_LOG_MAX_BYTES;
        }
    }
    let keepLines = exports.DEFAULT_CRON_RUN_LOG_KEEP_LINES;
    if (typeof cfg?.keepLines === "number" && Number.isFinite(cfg.keepLines) && cfg.keepLines > 0) {
        keepLines = Math.floor(cfg.keepLines);
    }
    return { maxBytes, keepLines };
}
function getPendingCronRunLogWriteCountForTests() {
    return writesByPath.size;
}
async function drainPendingWrite(filePath) {
    const resolved = node_path_1.default.resolve(filePath);
    const pending = writesByPath.get(resolved);
    if (pending) {
        await pending.catch(() => undefined);
    }
}
async function pruneIfNeeded(filePath, opts) {
    const stat = await promises_1.default.stat(filePath).catch(() => null);
    if (!stat || stat.size <= opts.maxBytes) {
        return;
    }
    const raw = await promises_1.default.readFile(filePath, "utf-8").catch(() => "");
    const lines = raw
        .split("\n")
        .map((l) => l.trim())
        .filter(Boolean);
    const kept = lines.slice(Math.max(0, lines.length - opts.keepLines));
    const { randomBytes } = await Promise.resolve().then(() => __importStar(require("node:crypto")));
    const tmp = `${filePath}.${process.pid}.${randomBytes(8).toString("hex")}.tmp`;
    await promises_1.default.writeFile(tmp, `${kept.join("\n")}\n`, { encoding: "utf-8", mode: 0o600 });
    await setSecureFileMode(tmp);
    await promises_1.default.rename(tmp, filePath);
    await setSecureFileMode(filePath);
}
async function appendCronRunLog(filePath, entry, opts) {
    const resolved = node_path_1.default.resolve(filePath);
    const prev = writesByPath.get(resolved) ?? Promise.resolve();
    const next = prev
        .catch(() => undefined)
        .then(async () => {
        const runDir = node_path_1.default.dirname(resolved);
        await promises_1.default.mkdir(runDir, { recursive: true, mode: 0o700 });
        await promises_1.default.chmod(runDir, 0o700).catch(() => undefined);
        await promises_1.default.appendFile(resolved, `${JSON.stringify(entry)}\n`, {
            encoding: "utf-8",
            mode: 0o600,
        });
        await setSecureFileMode(resolved);
        await pruneIfNeeded(resolved, {
            maxBytes: opts?.maxBytes ?? exports.DEFAULT_CRON_RUN_LOG_MAX_BYTES,
            keepLines: opts?.keepLines ?? exports.DEFAULT_CRON_RUN_LOG_KEEP_LINES,
        });
    });
    writesByPath.set(resolved, next);
    try {
        await next;
    }
    finally {
        if (writesByPath.get(resolved) === next) {
            writesByPath.delete(resolved);
        }
    }
}
async function readCronRunLogEntries(filePath, opts) {
    await drainPendingWrite(filePath);
    const limit = Math.max(1, Math.min(5000, Math.floor(opts?.limit ?? 200)));
    const page = await readCronRunLogEntriesPage(filePath, {
        jobId: opts?.jobId,
        limit,
        offset: 0,
        status: "all",
        sortDir: "desc",
    });
    return page.entries.toReversed();
}
function normalizeRunStatusFilter(status) {
    if (status === "ok" || status === "error" || status === "skipped" || status === "all") {
        return status;
    }
    return "all";
}
function normalizeRunStatuses(opts) {
    if (Array.isArray(opts?.statuses) && opts.statuses.length > 0) {
        const filtered = opts.statuses.filter((status) => status === "ok" || status === "error" || status === "skipped");
        if (filtered.length > 0) {
            return Array.from(new Set(filtered));
        }
    }
    const status = normalizeRunStatusFilter(opts?.status);
    if (status === "all") {
        return null;
    }
    return [status];
}
function normalizeDeliveryStatuses(opts) {
    if (Array.isArray(opts?.deliveryStatuses) && opts.deliveryStatuses.length > 0) {
        const filtered = opts.deliveryStatuses.filter((status) => status === "delivered" ||
            status === "not-delivered" ||
            status === "unknown" ||
            status === "not-requested");
        if (filtered.length > 0) {
            return Array.from(new Set(filtered));
        }
    }
    if (opts?.deliveryStatus === "delivered" ||
        opts?.deliveryStatus === "not-delivered" ||
        opts?.deliveryStatus === "unknown" ||
        opts?.deliveryStatus === "not-requested") {
        return [opts.deliveryStatus];
    }
    return null;
}
function parseAllRunLogEntries(raw, opts) {
    const jobId = (0, string_coerce_js_1.normalizeOptionalString)(opts?.jobId);
    if (!raw.trim()) {
        return [];
    }
    const parsed = [];
    const lines = raw.split("\n");
    for (let i = 0; i < lines.length; i++) {
        const line = lines[i]?.trim();
        if (!line) {
            continue;
        }
        try {
            const obj = JSON.parse(line);
            if (!obj || typeof obj !== "object") {
                continue;
            }
            if (obj.action !== "finished") {
                continue;
            }
            if (typeof obj.jobId !== "string" || obj.jobId.trim().length === 0) {
                continue;
            }
            if (typeof obj.ts !== "number" || !Number.isFinite(obj.ts)) {
                continue;
            }
            if (jobId && obj.jobId !== jobId) {
                continue;
            }
            const usage = obj.usage && typeof obj.usage === "object"
                ? obj.usage
                : undefined;
            const entry = {
                ts: obj.ts,
                jobId: obj.jobId,
                action: "finished",
                status: obj.status,
                error: obj.error,
                summary: obj.summary,
                runAtMs: obj.runAtMs,
                durationMs: obj.durationMs,
                nextRunAtMs: obj.nextRunAtMs,
                model: typeof obj.model === "string" && obj.model.trim() ? obj.model : undefined,
                provider: typeof obj.provider === "string" && obj.provider.trim() ? obj.provider : undefined,
                usage: usage
                    ? {
                        input_tokens: typeof usage.input_tokens === "number" ? usage.input_tokens : undefined,
                        output_tokens: typeof usage.output_tokens === "number" ? usage.output_tokens : undefined,
                        total_tokens: typeof usage.total_tokens === "number" ? usage.total_tokens : undefined,
                        cache_read_tokens: typeof usage.cache_read_tokens === "number" ? usage.cache_read_tokens : undefined,
                        cache_write_tokens: typeof usage.cache_write_tokens === "number" ? usage.cache_write_tokens : undefined,
                    }
                    : undefined,
            };
            if (typeof obj.delivered === "boolean") {
                entry.delivered = obj.delivered;
            }
            if (obj.deliveryStatus === "delivered" ||
                obj.deliveryStatus === "not-delivered" ||
                obj.deliveryStatus === "unknown" ||
                obj.deliveryStatus === "not-requested") {
                entry.deliveryStatus = obj.deliveryStatus;
            }
            if (typeof obj.deliveryError === "string") {
                entry.deliveryError = obj.deliveryError;
            }
            if (typeof obj.sessionId === "string" && obj.sessionId.trim().length > 0) {
                entry.sessionId = obj.sessionId;
            }
            if (typeof obj.sessionKey === "string" && obj.sessionKey.trim().length > 0) {
                entry.sessionKey = obj.sessionKey;
            }
            parsed.push(entry);
        }
        catch {
            // ignore invalid lines
        }
    }
    return parsed;
}
function filterRunLogEntries(entries, opts) {
    return entries.filter((entry) => {
        if (opts.statuses && (!entry.status || !opts.statuses.includes(entry.status))) {
            return false;
        }
        if (opts.deliveryStatuses) {
            const deliveryStatus = entry.deliveryStatus ?? "not-requested";
            if (!opts.deliveryStatuses.includes(deliveryStatus)) {
                return false;
            }
        }
        if (!opts.query) {
            return true;
        }
        return (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(opts.queryTextForEntry(entry)).includes(opts.query);
    });
}
async function readCronRunLogEntriesPage(filePath, opts) {
    await drainPendingWrite(filePath);
    const limit = Math.max(1, Math.min(200, Math.floor(opts?.limit ?? 50)));
    const raw = await promises_1.default.readFile(node_path_1.default.resolve(filePath), "utf-8").catch(() => "");
    const statuses = normalizeRunStatuses(opts);
    const deliveryStatuses = normalizeDeliveryStatuses(opts);
    const query = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(opts?.query);
    const sortDir = opts?.sortDir === "asc" ? "asc" : "desc";
    const all = parseAllRunLogEntries(raw, { jobId: opts?.jobId });
    const filtered = filterRunLogEntries(all, {
        statuses,
        deliveryStatuses,
        query,
        queryTextForEntry: (entry) => [entry.summary ?? "", entry.error ?? "", entry.jobId].join(" "),
    });
    const sorted = sortDir === "asc"
        ? filtered.toSorted((a, b) => a.ts - b.ts)
        : filtered.toSorted((a, b) => b.ts - a.ts);
    const total = sorted.length;
    const offset = Math.max(0, Math.min(total, Math.floor(opts?.offset ?? 0)));
    const entries = sorted.slice(offset, offset + limit);
    const nextOffset = offset + entries.length;
    return {
        entries,
        total,
        offset,
        limit,
        hasMore: nextOffset < total,
        nextOffset: nextOffset < total ? nextOffset : null,
    };
}
async function readCronRunLogEntriesPageAll(opts) {
    const limit = Math.max(1, Math.min(200, Math.floor(opts.limit ?? 50)));
    const statuses = normalizeRunStatuses(opts);
    const deliveryStatuses = normalizeDeliveryStatuses(opts);
    const query = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(opts.query);
    const sortDir = opts.sortDir === "asc" ? "asc" : "desc";
    const runsDir = node_path_1.default.resolve(node_path_1.default.dirname(node_path_1.default.resolve(opts.storePath)), "runs");
    const files = await promises_1.default.readdir(runsDir, { withFileTypes: true }).catch(() => []);
    const jsonlFiles = files
        .filter((entry) => entry.isFile() && entry.name.endsWith(".jsonl"))
        .map((entry) => node_path_1.default.join(runsDir, entry.name));
    if (jsonlFiles.length === 0) {
        return {
            entries: [],
            total: 0,
            offset: 0,
            limit,
            hasMore: false,
            nextOffset: null,
        };
    }
    await Promise.all(jsonlFiles.map((f) => drainPendingWrite(f)));
    const chunks = await Promise.all(jsonlFiles.map(async (filePath) => {
        const raw = await promises_1.default.readFile(filePath, "utf-8").catch(() => "");
        return parseAllRunLogEntries(raw);
    }));
    const all = chunks.flat();
    const filtered = filterRunLogEntries(all, {
        statuses,
        deliveryStatuses,
        query,
        queryTextForEntry: (entry) => {
            const jobName = opts.jobNameById?.[entry.jobId] ?? "";
            return [entry.summary ?? "", entry.error ?? "", entry.jobId, jobName].join(" ");
        },
    });
    const sorted = sortDir === "asc"
        ? filtered.toSorted((a, b) => a.ts - b.ts)
        : filtered.toSorted((a, b) => b.ts - a.ts);
    const total = sorted.length;
    const offset = Math.max(0, Math.min(total, Math.floor(opts.offset ?? 0)));
    const entries = sorted.slice(offset, offset + limit);
    if (opts.jobNameById) {
        for (const entry of entries) {
            const jobName = opts.jobNameById[entry.jobId];
            if (jobName) {
                entry.jobName = jobName;
            }
        }
    }
    const nextOffset = offset + entries.length;
    return {
        entries,
        total,
        offset,
        limit,
        hasMore: nextOffset < total,
        nextOffset: nextOffset < total ? nextOffset : null,
    };
}
