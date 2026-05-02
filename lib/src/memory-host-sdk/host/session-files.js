"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizeSessionTranscriptPathForComparison = normalizeSessionTranscriptPathForComparison;
exports.loadDreamingNarrativeTranscriptPathSetForSessionsDir = loadDreamingNarrativeTranscriptPathSetForSessionsDir;
exports.loadDreamingNarrativeTranscriptPathSetForAgent = loadDreamingNarrativeTranscriptPathSetForAgent;
exports.listSessionFilesForAgent = listSessionFilesForAgent;
exports.sessionPathForFile = sessionPathForFile;
exports.extractSessionText = extractSessionText;
exports.buildSessionEntry = buildSessionEntry;
const promises_1 = __importDefault(require("node:fs/promises"));
const node_path_1 = __importDefault(require("node:path"));
const strip_inbound_meta_js_1 = require("../../auto-reply/reply/strip-inbound-meta.js");
const artifacts_js_1 = require("../../config/sessions/artifacts.js");
const paths_js_1 = require("../../config/sessions/paths.js");
const store_load_js_1 = require("../../config/sessions/store-load.js");
const redact_js_1 = require("../../logging/redact.js");
const subsystem_js_1 = require("../../logging/subsystem.js");
const internal_js_1 = require("./internal.js");
const log = (0, subsystem_js_1.createSubsystemLogger)("memory");
const DREAMING_NARRATIVE_RUN_PREFIX = "dreaming-narrative-";
function isDreamingNarrativeBootstrapRecord(record) {
    if (!record || typeof record !== "object" || Array.isArray(record)) {
        return false;
    }
    const candidate = record;
    if (candidate.type !== "custom" ||
        candidate.customType !== "openclaw:bootstrap-context:full" ||
        !candidate.data ||
        typeof candidate.data !== "object" ||
        Array.isArray(candidate.data)) {
        return false;
    }
    const runId = candidate.data.runId;
    return typeof runId === "string" && runId.startsWith(DREAMING_NARRATIVE_RUN_PREFIX);
}
function hasDreamingNarrativeRunId(value) {
    return typeof value === "string" && value.startsWith(DREAMING_NARRATIVE_RUN_PREFIX);
}
function isDreamingNarrativeGeneratedRecord(record) {
    if (isDreamingNarrativeBootstrapRecord(record)) {
        return true;
    }
    if (!record || typeof record !== "object" || Array.isArray(record)) {
        return false;
    }
    const candidate = record;
    if (hasDreamingNarrativeRunId(candidate.runId) ||
        hasDreamingNarrativeRunId(candidate.sessionKey)) {
        return true;
    }
    if (!candidate.data || typeof candidate.data !== "object" || Array.isArray(candidate.data)) {
        return false;
    }
    const nested = candidate.data;
    return hasDreamingNarrativeRunId(nested.runId) || hasDreamingNarrativeRunId(nested.sessionKey);
}
function isDreamingNarrativeSessionStoreKey(sessionKey) {
    const trimmed = sessionKey.trim();
    if (!trimmed) {
        return false;
    }
    const firstSeparator = trimmed.indexOf(":");
    if (firstSeparator < 0) {
        return trimmed.startsWith(DREAMING_NARRATIVE_RUN_PREFIX);
    }
    const secondSeparator = trimmed.indexOf(":", firstSeparator + 1);
    const sessionSegment = secondSeparator < 0 ? trimmed : trimmed.slice(secondSeparator + 1);
    return sessionSegment.startsWith(DREAMING_NARRATIVE_RUN_PREFIX);
}
function normalizeComparablePath(pathname) {
    const resolved = node_path_1.default.resolve(pathname);
    return process.platform === "win32" ? resolved.toLowerCase() : resolved;
}
function normalizeSessionTranscriptPathForComparison(pathname) {
    return normalizeComparablePath(pathname);
}
function resolveSessionStoreTranscriptPath(sessionsDir, entry) {
    if (typeof entry?.sessionFile === "string" && entry.sessionFile.trim().length > 0) {
        const sessionFile = entry.sessionFile.trim();
        const resolved = node_path_1.default.isAbsolute(sessionFile)
            ? sessionFile
            : node_path_1.default.resolve(sessionsDir, sessionFile);
        return normalizeComparablePath(resolved);
    }
    if (typeof entry?.sessionId === "string" && entry.sessionId.trim().length > 0) {
        return normalizeComparablePath(node_path_1.default.join(sessionsDir, `${entry.sessionId.trim()}.jsonl`));
    }
    return null;
}
function loadDreamingNarrativeTranscriptPathSetForSessionsDir(sessionsDir) {
    const storePath = node_path_1.default.join(sessionsDir, "sessions.json");
    const store = (0, store_load_js_1.loadSessionStore)(storePath);
    const dreamingTranscriptPaths = new Set();
    for (const [sessionKey, entry] of Object.entries(store)) {
        if (!isDreamingNarrativeSessionStoreKey(sessionKey)) {
            continue;
        }
        const transcriptPath = resolveSessionStoreTranscriptPath(sessionsDir, entry);
        if (transcriptPath) {
            dreamingTranscriptPaths.add(transcriptPath);
        }
    }
    return dreamingTranscriptPaths;
}
function loadDreamingNarrativeTranscriptPathSetForAgent(agentId) {
    return loadDreamingNarrativeTranscriptPathSetForSessionsDir((0, paths_js_1.resolveSessionTranscriptsDirForAgent)(agentId));
}
function isDreamingNarrativeTranscriptFromSessionStore(absPath) {
    const sessionsDir = node_path_1.default.dirname(absPath);
    const normalizedAbsPath = normalizeComparablePath(absPath);
    const dreamingTranscriptPaths = loadDreamingNarrativeTranscriptPathSetForSessionsDir(sessionsDir);
    return dreamingTranscriptPaths.has(normalizedAbsPath);
}
async function listSessionFilesForAgent(agentId) {
    const dir = (0, paths_js_1.resolveSessionTranscriptsDirForAgent)(agentId);
    try {
        const entries = await promises_1.default.readdir(dir, { withFileTypes: true });
        return entries
            .filter((entry) => entry.isFile())
            .map((entry) => entry.name)
            .filter((name) => (0, artifacts_js_1.isUsageCountedSessionTranscriptFileName)(name))
            .map((name) => node_path_1.default.join(dir, name));
    }
    catch {
        return [];
    }
}
function sessionPathForFile(absPath) {
    return node_path_1.default.join("sessions", node_path_1.default.basename(absPath)).replace(/\\/g, "/");
}
function normalizeSessionText(value) {
    return value
        .replace(/\s*\n+\s*/g, " ")
        .replace(/\s+/g, " ")
        .trim();
}
function collectRawSessionText(content) {
    if (typeof content === "string") {
        return content;
    }
    if (!Array.isArray(content)) {
        return null;
    }
    const parts = [];
    for (const block of content) {
        if (!block || typeof block !== "object") {
            continue;
        }
        const record = block;
        if (record.type === "text" && typeof record.text === "string") {
            parts.push(record.text);
        }
    }
    return parts.length > 0 ? parts.join("\n") : null;
}
/**
 * Strip OpenClaw-injected inbound metadata envelopes from a raw text block.
 *
 * User-role messages arriving from external channels (Telegram, Discord,
 * Slack, …) are stored with a multi-line prefix containing Conversation info,
 * Sender info, and other AI-facing metadata blocks. These envelopes must be
 * removed BEFORE normalization, because `stripInboundMetadata` relies on
 * newline structure and fenced `json` code fences to locate sentinels; once
 * `normalizeSessionText` collapses newlines into spaces, stripping is
 * impossible.
 *
 * See: https://github.com/openclaw/openclaw/issues/63921
 */
function stripInboundMetadataForUserRole(text, role) {
    if (role !== "user") {
        return text;
    }
    return (0, strip_inbound_meta_js_1.stripInboundMetadata)(text);
}
function extractSessionText(content, role = "assistant") {
    const rawText = collectRawSessionText(content);
    if (rawText === null) {
        return null;
    }
    const stripped = stripInboundMetadataForUserRole(rawText, role);
    const normalized = normalizeSessionText(stripped);
    return normalized ? normalized : null;
}
function parseSessionTimestampMs(record, message) {
    const candidates = [message.timestamp, record.timestamp];
    for (const value of candidates) {
        if (typeof value === "number" && Number.isFinite(value)) {
            const ms = value > 0 && value < 1e11 ? value * 1000 : value;
            if (Number.isFinite(ms) && ms > 0) {
                return ms;
            }
        }
        if (typeof value === "string") {
            const parsed = Date.parse(value);
            if (Number.isFinite(parsed) && parsed > 0) {
                return parsed;
            }
        }
    }
    return 0;
}
async function buildSessionEntry(absPath, opts = {}) {
    try {
        const stat = await promises_1.default.stat(absPath);
        const raw = await promises_1.default.readFile(absPath, "utf-8");
        const lines = raw.split("\n");
        const collected = [];
        const lineMap = [];
        const messageTimestampsMs = [];
        let generatedByDreamingNarrative = opts.generatedByDreamingNarrative ?? isDreamingNarrativeTranscriptFromSessionStore(absPath);
        for (let jsonlIdx = 0; jsonlIdx < lines.length; jsonlIdx++) {
            const line = lines[jsonlIdx];
            if (!line.trim()) {
                continue;
            }
            let record;
            try {
                record = JSON.parse(line);
            }
            catch {
                continue;
            }
            if (!generatedByDreamingNarrative && isDreamingNarrativeGeneratedRecord(record)) {
                generatedByDreamingNarrative = true;
            }
            if (!record ||
                typeof record !== "object" ||
                record.type !== "message") {
                continue;
            }
            const message = record.message;
            if (!message || typeof message.role !== "string") {
                continue;
            }
            if (message.role !== "user" && message.role !== "assistant") {
                continue;
            }
            const text = extractSessionText(message.content, message.role);
            if (!text) {
                continue;
            }
            if (generatedByDreamingNarrative) {
                continue;
            }
            const safe = (0, redact_js_1.redactSensitiveText)(text, { mode: "tools" });
            const label = message.role === "user" ? "User" : "Assistant";
            collected.push(`${label}: ${safe}`);
            lineMap.push(jsonlIdx + 1);
            messageTimestampsMs.push(parseSessionTimestampMs(record, message));
        }
        const content = collected.join("\n");
        return {
            path: sessionPathForFile(absPath),
            absPath,
            mtimeMs: stat.mtimeMs,
            size: stat.size,
            hash: (0, internal_js_1.hashText)(content + "\n" + lineMap.join(",") + "\n" + messageTimestampsMs.join(",")),
            content,
            lineMap,
            messageTimestampsMs,
            ...(generatedByDreamingNarrative ? { generatedByDreamingNarrative: true } : {}),
        };
    }
    catch (err) {
        log.debug(`Failed reading session file ${absPath}: ${String(err)}`);
        return null;
    }
}
