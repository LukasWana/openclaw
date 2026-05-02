"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.readConfiguredLogTail = readConfiguredLogTail;
const promises_1 = __importDefault(require("node:fs/promises"));
const node_path_1 = __importDefault(require("node:path"));
const logging_js_1 = require("../logging.js");
const utils_js_1 = require("../utils.js");
const redact_js_1 = require("./redact.js");
const DEFAULT_LIMIT = 500;
const DEFAULT_MAX_BYTES = 250000;
const MAX_LIMIT = 5000;
const MAX_BYTES = 1000000;
const ROLLING_LOG_RE = /^openclaw-\d{4}-\d{2}-\d{2}\.log$/;
function isRollingLogFile(file) {
    return ROLLING_LOG_RE.test(node_path_1.default.basename(file));
}
async function resolveLogFile(file) {
    const stat = await promises_1.default.stat(file).catch(() => null);
    if (stat) {
        return file;
    }
    if (!isRollingLogFile(file)) {
        return file;
    }
    const dir = node_path_1.default.dirname(file);
    const entries = await promises_1.default.readdir(dir, { withFileTypes: true }).catch(() => null);
    if (!entries) {
        return file;
    }
    const candidates = await Promise.all(entries
        .filter((entry) => entry.isFile() && ROLLING_LOG_RE.test(entry.name))
        .map(async (entry) => {
        const fullPath = node_path_1.default.join(dir, entry.name);
        const fileStat = await promises_1.default.stat(fullPath).catch(() => null);
        return fileStat ? { path: fullPath, mtimeMs: fileStat.mtimeMs } : null;
    }));
    const sorted = candidates
        .filter((entry) => Boolean(entry))
        .toSorted((a, b) => b.mtimeMs - a.mtimeMs);
    return sorted[0]?.path ?? file;
}
async function readLogSlice(params) {
    const stat = await promises_1.default.stat(params.file).catch(() => null);
    if (!stat) {
        return {
            cursor: 0,
            size: 0,
            lines: [],
            truncated: false,
            reset: false,
        };
    }
    const size = stat.size;
    const maxBytes = (0, utils_js_1.clamp)(params.maxBytes, 1, MAX_BYTES);
    const limit = (0, utils_js_1.clamp)(params.limit, 1, MAX_LIMIT);
    let cursor = typeof params.cursor === "number" && Number.isFinite(params.cursor)
        ? Math.max(0, Math.floor(params.cursor))
        : undefined;
    let reset = false;
    let truncated = false;
    let start = 0;
    if (cursor != null) {
        if (cursor > size) {
            reset = true;
            start = Math.max(0, size - maxBytes);
            truncated = start > 0;
        }
        else {
            start = cursor;
            if (size - start > maxBytes) {
                reset = true;
                truncated = true;
                start = Math.max(0, size - maxBytes);
            }
        }
    }
    else {
        start = Math.max(0, size - maxBytes);
        truncated = start > 0;
    }
    if (size === 0 || size <= start) {
        return {
            cursor: size,
            size,
            lines: [],
            truncated,
            reset,
        };
    }
    const handle = await promises_1.default.open(params.file, "r");
    try {
        let prefix = "";
        if (start > 0) {
            const prefixBuf = Buffer.alloc(1);
            const prefixRead = await handle.read(prefixBuf, 0, 1, start - 1);
            prefix = prefixBuf.toString("utf8", 0, prefixRead.bytesRead);
        }
        const length = Math.max(0, size - start);
        const buffer = Buffer.alloc(length);
        const readResult = await handle.read(buffer, 0, length, start);
        const text = buffer.toString("utf8", 0, readResult.bytesRead);
        let lines = text.split("\n");
        if (start > 0 && prefix !== "\n") {
            lines = lines.slice(1);
        }
        if (lines.length > 0 && lines[lines.length - 1] === "") {
            lines = lines.slice(0, -1);
        }
        if (lines.length > limit) {
            lines = lines.slice(lines.length - limit);
        }
        cursor = size;
        return {
            cursor,
            size,
            lines,
            truncated,
            reset,
        };
    }
    finally {
        await handle.close();
    }
}
async function readConfiguredLogTail(params) {
    const file = await resolveLogFile((0, logging_js_1.getResolvedLoggerSettings)().file);
    const result = await readLogSlice({
        file,
        cursor: params?.cursor,
        limit: params?.limit ?? DEFAULT_LIMIT,
        maxBytes: params?.maxBytes ?? DEFAULT_MAX_BYTES,
    });
    const redaction = (0, redact_js_1.resolveRedactOptions)();
    return {
        file,
        ...result,
        lines: (0, redact_js_1.redactSensitiveLines)(result.lines, redaction),
    };
}
