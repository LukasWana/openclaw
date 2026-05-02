"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.DEFAULT_BOOTSTRAP_PROMPT_TRUNCATION_WARNING_MODE = exports.DEFAULT_BOOTSTRAP_TOTAL_MAX_CHARS = exports.DEFAULT_BOOTSTRAP_MAX_CHARS = void 0;
exports.stripThoughtSignatures = stripThoughtSignatures;
exports.resolveBootstrapMaxChars = resolveBootstrapMaxChars;
exports.resolveBootstrapTotalMaxChars = resolveBootstrapTotalMaxChars;
exports.resolveBootstrapPromptTruncationWarningMode = resolveBootstrapPromptTruncationWarningMode;
exports.ensureSessionHeader = ensureSessionHeader;
exports.buildBootstrapContextFiles = buildBootstrapContextFiles;
exports.sanitizeGoogleTurnOrdering = sanitizeGoogleTurnOrdering;
const promises_1 = __importDefault(require("node:fs/promises"));
const node_path_1 = __importDefault(require("node:path"));
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const utils_js_1 = require("../../utils.js");
function isBase64Signature(value) {
    const trimmed = value.trim();
    if (!trimmed) {
        return false;
    }
    const compact = trimmed.replace(/\s+/g, "");
    if (!/^[A-Za-z0-9+/=_-]+$/.test(compact)) {
        return false;
    }
    const isUrl = compact.includes("-") || compact.includes("_");
    try {
        const buf = Buffer.from(compact, isUrl ? "base64url" : "base64");
        if (buf.length === 0) {
            return false;
        }
        const encoded = buf.toString(isUrl ? "base64url" : "base64");
        const normalize = (input) => input.replace(/=+$/g, "");
        return normalize(encoded) === normalize(compact);
    }
    catch {
        return false;
    }
}
/**
 * Strips Claude-style thought_signature fields from content blocks.
 *
 * Gemini expects thought signatures as base64-encoded bytes, but Claude stores message ids
 * like "msg_abc123...". We only strip "msg_*" to preserve any provider-valid signatures.
 */
function stripThoughtSignatures(content, options) {
    if (!Array.isArray(content)) {
        return content;
    }
    const allowBase64Only = options?.allowBase64Only ?? false;
    const includeCamelCase = options?.includeCamelCase ?? false;
    const shouldStripSignature = (value) => {
        if (!allowBase64Only) {
            return typeof value === "string" && value.startsWith("msg_");
        }
        return typeof value !== "string" || !isBase64Signature(value);
    };
    return content.map((block) => {
        if (!block || typeof block !== "object") {
            return block;
        }
        const rec = block;
        const stripSnake = shouldStripSignature(rec.thought_signature);
        const stripCamel = includeCamelCase ? shouldStripSignature(rec.thoughtSignature) : false;
        if (!stripSnake && !stripCamel) {
            return block;
        }
        const next = { ...rec };
        if (stripSnake) {
            delete next.thought_signature;
        }
        if (stripCamel) {
            delete next.thoughtSignature;
        }
        return next;
    });
}
exports.DEFAULT_BOOTSTRAP_MAX_CHARS = 12000;
exports.DEFAULT_BOOTSTRAP_TOTAL_MAX_CHARS = 60000;
exports.DEFAULT_BOOTSTRAP_PROMPT_TRUNCATION_WARNING_MODE = "once";
const MIN_BOOTSTRAP_FILE_BUDGET_CHARS = 64;
const BOOTSTRAP_HEAD_RATIO = 0.7;
const BOOTSTRAP_TAIL_RATIO = 0.2;
function resolveBootstrapMaxChars(cfg) {
    const raw = cfg?.agents?.defaults?.bootstrapMaxChars;
    if (typeof raw === "number" && Number.isFinite(raw) && raw > 0) {
        return Math.floor(raw);
    }
    return exports.DEFAULT_BOOTSTRAP_MAX_CHARS;
}
function resolveBootstrapTotalMaxChars(cfg) {
    const raw = cfg?.agents?.defaults?.bootstrapTotalMaxChars;
    if (typeof raw === "number" && Number.isFinite(raw) && raw > 0) {
        return Math.floor(raw);
    }
    return exports.DEFAULT_BOOTSTRAP_TOTAL_MAX_CHARS;
}
function resolveBootstrapPromptTruncationWarningMode(cfg) {
    const raw = cfg?.agents?.defaults?.bootstrapPromptTruncationWarning;
    if (raw === "off" || raw === "once" || raw === "always") {
        return raw;
    }
    return exports.DEFAULT_BOOTSTRAP_PROMPT_TRUNCATION_WARNING_MODE;
}
function trimBootstrapContent(content, fileName, maxChars) {
    const trimmed = content.trimEnd();
    if (trimmed.length <= maxChars) {
        return {
            content: trimmed,
            truncated: false,
            maxChars,
            originalLength: trimmed.length,
        };
    }
    const headChars = Math.floor(maxChars * BOOTSTRAP_HEAD_RATIO);
    const tailChars = Math.floor(maxChars * BOOTSTRAP_TAIL_RATIO);
    const head = trimmed.slice(0, headChars);
    const tail = trimmed.slice(-tailChars);
    const marker = [
        "",
        `[...truncated, read ${fileName} for full content...]`,
        `…(truncated ${fileName}: kept ${headChars}+${tailChars} chars of ${trimmed.length})…`,
        "",
    ].join("\n");
    const contentWithMarker = [head, marker, tail].join("\n");
    return {
        content: contentWithMarker,
        truncated: true,
        maxChars,
        originalLength: trimmed.length,
    };
}
function clampToBudget(content, budget) {
    if (budget <= 0) {
        return "";
    }
    if (content.length <= budget) {
        return content;
    }
    if (budget <= 3) {
        return (0, utils_js_1.truncateUtf16Safe)(content, budget);
    }
    const safe = budget - 1;
    return `${(0, utils_js_1.truncateUtf16Safe)(content, safe)}…`;
}
async function ensureSessionHeader(params) {
    const file = params.sessionFile;
    try {
        await promises_1.default.stat(file);
        return;
    }
    catch {
        // create
    }
    await promises_1.default.mkdir(node_path_1.default.dirname(file), { recursive: true, mode: 0o700 });
    const sessionVersion = 2;
    const entry = {
        type: "session",
        version: sessionVersion,
        id: params.sessionId,
        timestamp: new Date().toISOString(),
        cwd: params.cwd,
    };
    await promises_1.default.writeFile(file, `${JSON.stringify(entry)}\n`, {
        encoding: "utf-8",
        mode: 0o600,
    });
}
function buildBootstrapContextFiles(files, opts) {
    const maxChars = opts?.maxChars ?? exports.DEFAULT_BOOTSTRAP_MAX_CHARS;
    const totalMaxChars = Math.max(1, Math.floor(opts?.totalMaxChars ?? Math.max(maxChars, exports.DEFAULT_BOOTSTRAP_TOTAL_MAX_CHARS)));
    let remainingTotalChars = totalMaxChars;
    const result = [];
    for (const file of files) {
        if (remainingTotalChars <= 0) {
            break;
        }
        const pathValue = (0, string_coerce_js_1.normalizeOptionalString)(file.path) ?? "";
        if (!pathValue) {
            opts?.warn?.(`skipping bootstrap file "${file.name}" — missing or invalid "path" field (hook may have used "filePath" instead)`);
            continue;
        }
        if (file.missing) {
            const missingText = `[MISSING] Expected at: ${pathValue}`;
            const cappedMissingText = clampToBudget(missingText, remainingTotalChars);
            if (!cappedMissingText) {
                break;
            }
            remainingTotalChars = Math.max(0, remainingTotalChars - cappedMissingText.length);
            result.push({
                path: pathValue,
                content: cappedMissingText,
            });
            continue;
        }
        if (remainingTotalChars < MIN_BOOTSTRAP_FILE_BUDGET_CHARS) {
            opts?.warn?.(`remaining bootstrap budget is ${remainingTotalChars} chars (<${MIN_BOOTSTRAP_FILE_BUDGET_CHARS}); skipping additional bootstrap files`);
            break;
        }
        const fileMaxChars = Math.max(1, Math.min(maxChars, remainingTotalChars));
        const trimmed = trimBootstrapContent(file.content ?? "", file.name, fileMaxChars);
        const contentWithinBudget = clampToBudget(trimmed.content, remainingTotalChars);
        if (!contentWithinBudget) {
            continue;
        }
        if (trimmed.truncated || contentWithinBudget.length < trimmed.content.length) {
            opts?.warn?.(`workspace bootstrap file ${file.name} is ${trimmed.originalLength} chars (limit ${trimmed.maxChars}); truncating in injected context`);
        }
        remainingTotalChars = Math.max(0, remainingTotalChars - contentWithinBudget.length);
        result.push({
            path: pathValue,
            content: contentWithinBudget,
        });
    }
    return result;
}
function sanitizeGoogleTurnOrdering(messages) {
    const GOOGLE_TURN_ORDER_BOOTSTRAP_TEXT = "(session bootstrap)";
    const first = messages[0];
    const role = first?.role;
    const content = first?.content;
    if (role === "user" &&
        typeof content === "string" &&
        content.trim() === GOOGLE_TURN_ORDER_BOOTSTRAP_TEXT) {
        return messages;
    }
    if (role !== "assistant") {
        return messages;
    }
    // Cloud Code Assist rejects histories that begin with a model turn (tool call or text).
    // Prepend a tiny synthetic user turn so the rest of the transcript can be used.
    const bootstrap = {
        role: "user",
        content: GOOGLE_TURN_ORDER_BOOTSTRAP_TEXT,
        timestamp: Date.now(),
    };
    return [bootstrap, ...messages];
}
