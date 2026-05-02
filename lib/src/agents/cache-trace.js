"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.createCacheTrace = createCacheTrace;
const node_crypto_1 = __importDefault(require("node:crypto"));
const node_path_1 = __importDefault(require("node:path"));
const paths_js_1 = require("../config/paths.js");
const utils_js_1 = require("../utils.js");
const boolean_js_1 = require("../utils/boolean.js");
const safe_json_js_1 = require("../utils/safe-json.js");
const payload_redaction_js_1 = require("./payload-redaction.js");
const queued_file_writer_js_1 = require("./queued-file-writer.js");
const trace_base_js_1 = require("./trace-base.js");
const writers = new Map();
function resolveCacheTraceConfig(params) {
    const env = params.env ?? process.env;
    const config = params.cfg?.diagnostics?.cacheTrace;
    const envEnabled = (0, boolean_js_1.parseBooleanValue)(env.OPENCLAW_CACHE_TRACE);
    const enabled = envEnabled ?? config?.enabled ?? false;
    const fileOverride = config?.filePath?.trim() || env.OPENCLAW_CACHE_TRACE_FILE?.trim();
    const filePath = fileOverride
        ? (0, utils_js_1.resolveUserPath)(fileOverride)
        : node_path_1.default.join((0, paths_js_1.resolveStateDir)(env), "logs", "cache-trace.jsonl");
    const includeMessages = (0, boolean_js_1.parseBooleanValue)(env.OPENCLAW_CACHE_TRACE_MESSAGES) ?? config?.includeMessages;
    const includePrompt = (0, boolean_js_1.parseBooleanValue)(env.OPENCLAW_CACHE_TRACE_PROMPT) ?? config?.includePrompt;
    const includeSystem = (0, boolean_js_1.parseBooleanValue)(env.OPENCLAW_CACHE_TRACE_SYSTEM) ?? config?.includeSystem;
    return {
        enabled,
        filePath,
        includeMessages: includeMessages ?? true,
        includePrompt: includePrompt ?? true,
        includeSystem: includeSystem ?? true,
    };
}
function getWriter(filePath) {
    return (0, queued_file_writer_js_1.getQueuedFileWriter)(writers, filePath);
}
function stableStringify(value, seen = new WeakSet()) {
    if (value === null || value === undefined) {
        return String(value);
    }
    if (typeof value === "number" && !Number.isFinite(value)) {
        return JSON.stringify(String(value));
    }
    if (typeof value === "bigint") {
        return JSON.stringify(value.toString());
    }
    if (typeof value !== "object") {
        return JSON.stringify(value) ?? "null";
    }
    if (seen.has(value)) {
        return JSON.stringify("[Circular]");
    }
    seen.add(value);
    if (value instanceof Error) {
        return stableStringify({
            name: value.name,
            message: value.message,
            stack: value.stack,
        }, seen);
    }
    if (value instanceof Uint8Array) {
        return stableStringify({
            type: "Uint8Array",
            data: Buffer.from(value).toString("base64"),
        }, seen);
    }
    if (Array.isArray(value)) {
        const serializedEntries = [];
        for (const entry of value) {
            serializedEntries.push(stableStringify(entry, seen));
        }
        return `[${serializedEntries.join(",")}]`;
    }
    const record = value;
    const serializedFields = [];
    for (const key of Object.keys(record).toSorted()) {
        serializedFields.push(`${JSON.stringify(key)}:${stableStringify(record[key], seen)}`);
    }
    return `{${serializedFields.join(",")}}`;
}
function digest(value) {
    const serialized = stableStringify(value);
    return node_crypto_1.default.createHash("sha256").update(serialized).digest("hex");
}
function summarizeMessages(messages) {
    const messageFingerprints = messages.map((msg) => digest(msg));
    return {
        messageCount: messages.length,
        messageRoles: messages.map((msg) => msg.role),
        messageFingerprints,
        messagesDigest: digest(messageFingerprints.join("|")),
    };
}
function createCacheTrace(params) {
    const cfg = resolveCacheTraceConfig(params);
    if (!cfg.enabled) {
        return null;
    }
    const writer = params.writer ?? getWriter(cfg.filePath);
    let seq = 0;
    const base = (0, trace_base_js_1.buildAgentTraceBase)(params);
    const recordStage = (stage, payload = {}) => {
        const event = {
            ...base,
            ts: new Date().toISOString(),
            seq: (seq += 1),
            stage,
        };
        if (payload.prompt !== undefined && cfg.includePrompt) {
            event.prompt = payload.prompt;
        }
        if (payload.system !== undefined && cfg.includeSystem) {
            event.system = (0, payload_redaction_js_1.sanitizeDiagnosticPayload)(payload.system);
            event.systemDigest = digest(payload.system);
        }
        if (payload.options) {
            event.options = (0, payload_redaction_js_1.sanitizeDiagnosticPayload)(payload.options);
        }
        if (payload.model) {
            event.model = (0, payload_redaction_js_1.sanitizeDiagnosticPayload)(payload.model);
        }
        const messages = payload.messages;
        if (Array.isArray(messages)) {
            const summary = summarizeMessages(messages);
            event.messageCount = summary.messageCount;
            event.messageRoles = summary.messageRoles;
            event.messageFingerprints = summary.messageFingerprints;
            event.messagesDigest = summary.messagesDigest;
            if (cfg.includeMessages) {
                event.messages = (0, payload_redaction_js_1.sanitizeDiagnosticPayload)(messages);
            }
        }
        if (payload.note) {
            event.note = payload.note;
        }
        if (payload.error) {
            event.error = payload.error;
        }
        const line = (0, safe_json_js_1.safeJsonStringify)(event);
        if (!line) {
            return;
        }
        writer.write(`${line}\n`);
    };
    const wrapStreamFn = (streamFn) => {
        const wrapped = (model, context, options) => {
            const traceContext = context;
            recordStage("stream:context", {
                model: {
                    id: model?.id,
                    provider: model?.provider,
                    api: model?.api,
                },
                system: traceContext.systemPrompt ?? traceContext.system,
                messages: traceContext.messages ?? [],
                options: (options ?? {}),
            });
            return streamFn(model, context, options);
        };
        return wrapped;
    };
    return {
        enabled: true,
        filePath: cfg.filePath,
        recordStage,
        wrapStreamFn,
    };
}
