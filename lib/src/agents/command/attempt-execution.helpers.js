"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.sessionFileHasContent = sessionFileHasContent;
exports.resolveFallbackRetryPrompt = resolveFallbackRetryPrompt;
exports.createAcpVisibleTextAccumulator = createAcpVisibleTextAccumulator;
const promises_1 = __importDefault(require("node:fs/promises"));
const node_readline_1 = __importDefault(require("node:readline"));
const tokens_js_1 = require("../../auto-reply/tokens.js");
/** Maximum number of JSONL records to inspect before giving up. */
const SESSION_FILE_MAX_RECORDS = 500;
/**
 * Check whether a session transcript file exists and contains at least one
 * assistant message, indicating that the SessionManager has flushed the
 * initial user+assistant exchange to disk.
 */
async function sessionFileHasContent(sessionFile) {
    if (!sessionFile) {
        return false;
    }
    try {
        // Guard against symlink-following (CWE-400 / arbitrary-file-read vector).
        const stat = await promises_1.default.lstat(sessionFile);
        if (stat.isSymbolicLink()) {
            return false;
        }
        const fh = await promises_1.default.open(sessionFile, "r");
        try {
            const rl = node_readline_1.default.createInterface({ input: fh.createReadStream({ encoding: "utf-8" }) });
            let recordCount = 0;
            for await (const line of rl) {
                if (!line.trim()) {
                    continue;
                }
                recordCount++;
                if (recordCount > SESSION_FILE_MAX_RECORDS) {
                    break;
                }
                let obj;
                try {
                    obj = JSON.parse(line);
                }
                catch {
                    continue;
                }
                const rec = obj;
                if (rec?.type === "message" &&
                    rec.message?.role === "assistant") {
                    return true;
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
function resolveFallbackRetryPrompt(params) {
    if (!params.isFallbackRetry) {
        return params.body;
    }
    if (!params.sessionHasHistory) {
        return params.body;
    }
    // Even with persisted session history, fully replacing the body with a
    // generic "continue where you left off" message strips the original task
    // from the fallback model's view. Agents then have to reconstruct the
    // instruction from history alone, which is fragile and sometimes
    // impossible. Prepend the retry context to the original body instead so
    // the fallback model has both the recovery signal AND the task. (#65760)
    return `[Retry after the previous model attempt failed or timed out]\n\n${params.body}`;
}
function createAcpVisibleTextAccumulator() {
    let pendingSilentPrefix = "";
    let visibleText = "";
    let rawVisibleText = "";
    const startsWithWordChar = (chunk) => /^[\p{L}\p{N}]/u.test(chunk);
    const resolveNextCandidate = (base, chunk) => {
        if (!base) {
            return chunk;
        }
        if ((0, tokens_js_1.isSilentReplyText)(base, tokens_js_1.SILENT_REPLY_TOKEN) &&
            !chunk.startsWith(base) &&
            startsWithWordChar(chunk)) {
            return chunk;
        }
        if (chunk.startsWith(base) && chunk.length > base.length) {
            return chunk;
        }
        return `${base}${chunk}`;
    };
    const mergeVisibleChunk = (base, chunk) => {
        if (!base) {
            return { rawText: chunk, delta: chunk };
        }
        if (chunk.startsWith(base) && chunk.length > base.length) {
            const delta = chunk.slice(base.length);
            return { rawText: chunk, delta };
        }
        return {
            rawText: `${base}${chunk}`,
            delta: chunk,
        };
    };
    return {
        consume(chunk) {
            if (!chunk) {
                return null;
            }
            if (!visibleText) {
                const leadCandidate = resolveNextCandidate(pendingSilentPrefix, chunk);
                const trimmedLeadCandidate = leadCandidate.trim();
                if ((0, tokens_js_1.isSilentReplyText)(trimmedLeadCandidate, tokens_js_1.SILENT_REPLY_TOKEN) ||
                    (0, tokens_js_1.isSilentReplyPrefixText)(trimmedLeadCandidate, tokens_js_1.SILENT_REPLY_TOKEN)) {
                    pendingSilentPrefix = leadCandidate;
                    return null;
                }
                if ((0, tokens_js_1.startsWithSilentToken)(trimmedLeadCandidate, tokens_js_1.SILENT_REPLY_TOKEN)) {
                    const stripped = (0, tokens_js_1.stripLeadingSilentToken)(leadCandidate, tokens_js_1.SILENT_REPLY_TOKEN);
                    if (stripped) {
                        pendingSilentPrefix = "";
                        rawVisibleText = leadCandidate;
                        visibleText = stripped;
                        return { text: stripped, delta: stripped };
                    }
                    pendingSilentPrefix = leadCandidate;
                    return null;
                }
                if (pendingSilentPrefix) {
                    pendingSilentPrefix = "";
                    rawVisibleText = leadCandidate;
                    visibleText = leadCandidate;
                    return {
                        text: visibleText,
                        delta: leadCandidate,
                    };
                }
            }
            const nextVisible = mergeVisibleChunk(rawVisibleText, chunk);
            rawVisibleText = nextVisible.rawText;
            if (!nextVisible.delta) {
                return null;
            }
            visibleText = `${visibleText}${nextVisible.delta}`;
            return { text: visibleText, delta: nextVisible.delta };
        },
        finalize() {
            return visibleText.trim();
        },
        finalizeRaw() {
            return visibleText;
        },
    };
}
