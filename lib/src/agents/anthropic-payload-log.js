"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.createAnthropicPayloadLogger = createAnthropicPayloadLogger;
const node_crypto_1 = __importDefault(require("node:crypto"));
const node_path_1 = __importDefault(require("node:path"));
const paths_js_1 = require("../config/paths.js");
const subsystem_js_1 = require("../logging/subsystem.js");
const utils_js_1 = require("../utils.js");
const boolean_js_1 = require("../utils/boolean.js");
const safe_json_js_1 = require("../utils/safe-json.js");
const payload_redaction_js_1 = require("./payload-redaction.js");
const queued_file_writer_js_1 = require("./queued-file-writer.js");
const writers = new Map();
const log = (0, subsystem_js_1.createSubsystemLogger)("agent/anthropic-payload");
function resolvePayloadLogConfig(env) {
    const enabled = (0, boolean_js_1.parseBooleanValue)(env.OPENCLAW_ANTHROPIC_PAYLOAD_LOG) ?? false;
    const fileOverride = env.OPENCLAW_ANTHROPIC_PAYLOAD_LOG_FILE?.trim();
    const filePath = fileOverride
        ? (0, utils_js_1.resolveUserPath)(fileOverride)
        : node_path_1.default.join((0, paths_js_1.resolveStateDir)(env), "logs", "anthropic-payload.jsonl");
    return { enabled, filePath };
}
function getWriter(filePath) {
    return (0, queued_file_writer_js_1.getQueuedFileWriter)(writers, filePath);
}
function formatError(error) {
    if (error instanceof Error) {
        return error.message;
    }
    if (typeof error === "string") {
        return error;
    }
    if (typeof error === "number" || typeof error === "boolean" || typeof error === "bigint") {
        return String(error);
    }
    if (error && typeof error === "object") {
        return (0, safe_json_js_1.safeJsonStringify)(error) ?? "unknown error";
    }
    return undefined;
}
function digest(value) {
    const serialized = (0, safe_json_js_1.safeJsonStringify)(value);
    if (!serialized) {
        return undefined;
    }
    return node_crypto_1.default.createHash("sha256").update(serialized).digest("hex");
}
function isAnthropicModel(model) {
    return model?.api === "anthropic-messages";
}
function findLastAssistantUsage(messages) {
    for (let i = messages.length - 1; i >= 0; i -= 1) {
        const msg = messages[i];
        if (msg?.role === "assistant" && msg.usage && typeof msg.usage === "object") {
            return msg.usage;
        }
    }
    return null;
}
function createAnthropicPayloadLogger(params) {
    const env = params.env ?? process.env;
    const cfg = resolvePayloadLogConfig(env);
    if (!cfg.enabled) {
        return null;
    }
    const writer = params.writer ?? getWriter(cfg.filePath);
    const base = {
        runId: params.runId,
        sessionId: params.sessionId,
        sessionKey: params.sessionKey,
        provider: params.provider,
        modelId: params.modelId,
        modelApi: params.modelApi,
        workspaceDir: params.workspaceDir,
    };
    const record = (event) => {
        const line = (0, safe_json_js_1.safeJsonStringify)(event);
        if (!line) {
            return;
        }
        writer.write(`${line}\n`);
    };
    const wrapStreamFn = (streamFn) => {
        const wrapped = (model, context, options) => {
            if (!isAnthropicModel(model)) {
                return streamFn(model, context, options);
            }
            const nextOnPayload = (payload) => {
                const redactedPayload = (0, payload_redaction_js_1.sanitizeDiagnosticPayload)(payload);
                record({
                    ...base,
                    ts: new Date().toISOString(),
                    stage: "request",
                    payload: redactedPayload,
                    payloadDigest: digest(redactedPayload),
                });
                return options?.onPayload?.(payload, model);
            };
            return streamFn(model, context, {
                ...options,
                onPayload: nextOnPayload,
            });
        };
        return wrapped;
    };
    const recordUsage = (messages, error) => {
        const usage = findLastAssistantUsage(messages);
        const errorMessage = formatError(error);
        if (!usage) {
            if (errorMessage) {
                record({
                    ...base,
                    ts: new Date().toISOString(),
                    stage: "usage",
                    error: errorMessage,
                });
            }
            return;
        }
        record({
            ...base,
            ts: new Date().toISOString(),
            stage: "usage",
            usage,
            error: errorMessage,
        });
        log.info("anthropic usage", {
            runId: params.runId,
            sessionId: params.sessionId,
            usage,
        });
    };
    log.info("anthropic payload logger enabled", { filePath: writer.filePath });
    return { enabled: true, wrapStreamFn, recordUsage };
}
