"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.SAFE_SESSION_ID_RE = void 0;
exports.resolveSessionTranscriptsDir = resolveSessionTranscriptsDir;
exports.resolveSessionTranscriptsDirForAgent = resolveSessionTranscriptsDirForAgent;
exports.resolveDefaultSessionStorePath = resolveDefaultSessionStorePath;
exports.resolveSessionFilePathOptions = resolveSessionFilePathOptions;
exports.validateSessionId = validateSessionId;
exports.resolveSessionTranscriptPathInDir = resolveSessionTranscriptPathInDir;
exports.resolveSessionTranscriptPath = resolveSessionTranscriptPath;
exports.resolveSessionFilePath = resolveSessionFilePath;
exports.resolveStorePath = resolveStorePath;
exports.resolveAgentsDirFromSessionStorePath = resolveAgentsDirFromSessionStorePath;
const node_fs_1 = __importDefault(require("node:fs"));
const node_os_1 = __importDefault(require("node:os"));
const node_path_1 = __importDefault(require("node:path"));
const home_dir_js_1 = require("../../infra/home-dir.js");
const session_key_js_1 = require("../../routing/session-key.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const paths_js_1 = require("../paths.js");
function resolveAgentSessionsDir(agentId, env = process.env, homedir = () => (0, home_dir_js_1.resolveRequiredHomeDir)(env, node_os_1.default.homedir)) {
    const root = (0, paths_js_1.resolveStateDir)(env, homedir);
    const id = (0, session_key_js_1.normalizeAgentId)(agentId ?? session_key_js_1.DEFAULT_AGENT_ID);
    return node_path_1.default.join(root, "agents", id, "sessions");
}
function resolveSessionTranscriptsDir(env = process.env, homedir = () => (0, home_dir_js_1.resolveRequiredHomeDir)(env, node_os_1.default.homedir)) {
    return resolveAgentSessionsDir(session_key_js_1.DEFAULT_AGENT_ID, env, homedir);
}
function resolveSessionTranscriptsDirForAgent(agentId, env = process.env, homedir = () => (0, home_dir_js_1.resolveRequiredHomeDir)(env, node_os_1.default.homedir)) {
    return resolveAgentSessionsDir(agentId, env, homedir);
}
function resolveDefaultSessionStorePath(agentId) {
    return node_path_1.default.join(resolveAgentSessionsDir(agentId), "sessions.json");
}
const MULTI_STORE_PATH_SENTINEL = "(multiple)";
function resolveSessionFilePathOptions(params) {
    const agentId = params.agentId?.trim();
    const storePath = params.storePath?.trim();
    if (storePath && storePath !== MULTI_STORE_PATH_SENTINEL) {
        const sessionsDir = node_path_1.default.dirname(node_path_1.default.resolve(storePath));
        return agentId ? { sessionsDir, agentId } : { sessionsDir };
    }
    if (agentId) {
        return { agentId };
    }
    return undefined;
}
exports.SAFE_SESSION_ID_RE = /^[a-z0-9][a-z0-9._-]{0,127}$/i;
function validateSessionId(sessionId) {
    const trimmed = sessionId.trim();
    if (!exports.SAFE_SESSION_ID_RE.test(trimmed)) {
        throw new Error(`Invalid session ID: ${sessionId}`);
    }
    return trimmed;
}
function resolveSessionsDir(opts) {
    const sessionsDir = opts?.sessionsDir?.trim();
    if (sessionsDir) {
        return node_path_1.default.resolve(sessionsDir);
    }
    return resolveAgentSessionsDir(opts?.agentId);
}
function resolvePathFromAgentSessionsDir(agentSessionsDir, candidateAbsPath) {
    const agentBase = safeRealpathSync(node_path_1.default.resolve(agentSessionsDir)) ?? node_path_1.default.resolve(agentSessionsDir);
    const realCandidate = safeRealpathSync(candidateAbsPath) ?? candidateAbsPath;
    const relative = node_path_1.default.relative(agentBase, realCandidate);
    if (!relative || relative.startsWith("..") || node_path_1.default.isAbsolute(relative)) {
        return undefined;
    }
    return node_path_1.default.resolve(agentBase, relative);
}
function resolveSiblingAgentSessionsDir(baseSessionsDir, agentId) {
    const resolvedBase = node_path_1.default.resolve(baseSessionsDir);
    if (node_path_1.default.basename(resolvedBase) !== "sessions") {
        return undefined;
    }
    const baseAgentDir = node_path_1.default.dirname(resolvedBase);
    const baseAgentsDir = node_path_1.default.dirname(baseAgentDir);
    if (node_path_1.default.basename(baseAgentsDir) !== "agents") {
        return undefined;
    }
    const rootDir = node_path_1.default.dirname(baseAgentsDir);
    return node_path_1.default.join(rootDir, "agents", (0, session_key_js_1.normalizeAgentId)(agentId), "sessions");
}
function resolveAgentSessionsPathParts(candidateAbsPath) {
    const normalized = node_path_1.default.normalize(node_path_1.default.resolve(candidateAbsPath));
    const parts = normalized.split(node_path_1.default.sep).filter(Boolean);
    const sessionsIndex = parts.lastIndexOf("sessions");
    if (sessionsIndex < 2 || parts[sessionsIndex - 2] !== "agents") {
        return null;
    }
    return { parts, sessionsIndex };
}
function extractAgentIdFromAbsoluteSessionPath(candidateAbsPath) {
    const parsed = resolveAgentSessionsPathParts(candidateAbsPath);
    if (!parsed) {
        return undefined;
    }
    const { parts, sessionsIndex } = parsed;
    const agentId = parts[sessionsIndex - 1];
    return agentId || undefined;
}
function resolveStructuralSessionFallbackPath(candidateAbsPath, expectedAgentId) {
    const parsed = resolveAgentSessionsPathParts(candidateAbsPath);
    if (!parsed) {
        return undefined;
    }
    const { parts, sessionsIndex } = parsed;
    const agentIdPart = parts[sessionsIndex - 1];
    if (!agentIdPart) {
        return undefined;
    }
    const normalizedAgentId = (0, session_key_js_1.normalizeAgentId)(agentIdPart);
    if (normalizedAgentId !== (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(agentIdPart)) {
        return undefined;
    }
    if (normalizedAgentId !== (0, session_key_js_1.normalizeAgentId)(expectedAgentId)) {
        return undefined;
    }
    const relativeSegments = parts.slice(sessionsIndex + 1);
    // Session transcripts are stored as direct files in "sessions/".
    if (relativeSegments.length !== 1) {
        return undefined;
    }
    const fileName = relativeSegments[0];
    if (!fileName || fileName === "." || fileName === "..") {
        return undefined;
    }
    return node_path_1.default.normalize(node_path_1.default.resolve(candidateAbsPath));
}
function safeRealpathSync(filePath) {
    try {
        return node_fs_1.default.realpathSync(filePath);
    }
    catch {
        return undefined;
    }
}
function resolvePathWithinSessionsDir(sessionsDir, candidate, opts) {
    const trimmed = candidate.trim();
    if (!trimmed) {
        throw new Error("Session file path must not be empty");
    }
    const resolvedBase = node_path_1.default.resolve(sessionsDir);
    const realBase = safeRealpathSync(resolvedBase) ?? resolvedBase;
    // Normalize absolute paths that are within the sessions directory.
    // Older versions stored absolute sessionFile paths in sessions.json;
    // convert them to relative so the containment check passes.
    const realTrimmed = node_path_1.default.isAbsolute(trimmed) ? (safeRealpathSync(trimmed) ?? trimmed) : trimmed;
    const normalized = node_path_1.default.isAbsolute(realTrimmed)
        ? node_path_1.default.relative(realBase, realTrimmed)
        : realTrimmed;
    if (normalized.startsWith("..") && node_path_1.default.isAbsolute(realTrimmed)) {
        const tryAgentFallback = (agentId) => {
            const normalizedAgentId = (0, session_key_js_1.normalizeAgentId)(agentId);
            const siblingSessionsDir = resolveSiblingAgentSessionsDir(realBase, normalizedAgentId);
            if (siblingSessionsDir) {
                const siblingResolved = resolvePathFromAgentSessionsDir(siblingSessionsDir, realTrimmed);
                if (siblingResolved) {
                    return siblingResolved;
                }
            }
            return resolvePathFromAgentSessionsDir(resolveAgentSessionsDir(normalizedAgentId), realTrimmed);
        };
        const explicitAgentId = opts?.agentId?.trim();
        if (explicitAgentId) {
            const resolvedFromAgent = tryAgentFallback(explicitAgentId);
            if (resolvedFromAgent) {
                return resolvedFromAgent;
            }
        }
        const extractedAgentId = extractAgentIdFromAbsoluteSessionPath(realTrimmed);
        if (extractedAgentId) {
            const resolvedFromPath = tryAgentFallback(extractedAgentId);
            if (resolvedFromPath) {
                return resolvedFromPath;
            }
            // Cross-root compatibility for older absolute paths:
            // keep only canonical .../agents/<agentId>/sessions/<file> shapes.
            const structuralFallback = resolveStructuralSessionFallbackPath(realTrimmed, extractedAgentId);
            if (structuralFallback) {
                return structuralFallback;
            }
        }
    }
    if (!normalized || normalized.startsWith("..") || node_path_1.default.isAbsolute(normalized)) {
        throw new Error("Session file path must be within sessions directory");
    }
    return node_path_1.default.resolve(realBase, normalized);
}
function resolveSessionTranscriptPathInDir(sessionId, sessionsDir, topicId) {
    const safeSessionId = validateSessionId(sessionId);
    const safeTopicId = typeof topicId === "string"
        ? encodeURIComponent(topicId)
        : typeof topicId === "number"
            ? String(topicId)
            : undefined;
    const fileName = safeTopicId !== undefined
        ? `${safeSessionId}-topic-${safeTopicId}.jsonl`
        : `${safeSessionId}.jsonl`;
    return resolvePathWithinSessionsDir(sessionsDir, fileName);
}
function resolveSessionTranscriptPath(sessionId, agentId, topicId) {
    return resolveSessionTranscriptPathInDir(sessionId, resolveAgentSessionsDir(agentId), topicId);
}
function resolveSessionFilePath(sessionId, entry, opts) {
    const sessionsDir = resolveSessionsDir(opts);
    const candidate = entry?.sessionFile?.trim();
    if (candidate) {
        try {
            return resolvePathWithinSessionsDir(sessionsDir, candidate, { agentId: opts?.agentId });
        }
        catch {
            // Keep handlers alive when persisted metadata is stale/corrupt.
        }
    }
    return resolveSessionTranscriptPathInDir(sessionId, sessionsDir);
}
function resolveStorePath(store, opts) {
    const agentId = (0, session_key_js_1.normalizeAgentId)(opts?.agentId ?? session_key_js_1.DEFAULT_AGENT_ID);
    const env = opts?.env ?? process.env;
    const homedir = () => (0, home_dir_js_1.resolveRequiredHomeDir)(env, node_os_1.default.homedir);
    if (!store) {
        return node_path_1.default.join(resolveAgentSessionsDir(agentId, env, homedir), "sessions.json");
    }
    if (store.includes("{agentId}")) {
        const expanded = store.replaceAll("{agentId}", agentId);
        if (expanded.startsWith("~")) {
            return node_path_1.default.resolve((0, home_dir_js_1.expandHomePrefix)(expanded, {
                home: (0, home_dir_js_1.resolveRequiredHomeDir)(env, homedir),
                env,
                homedir,
            }));
        }
        return node_path_1.default.resolve(expanded);
    }
    if (store.startsWith("~")) {
        return node_path_1.default.resolve((0, home_dir_js_1.expandHomePrefix)(store, {
            home: (0, home_dir_js_1.resolveRequiredHomeDir)(env, homedir),
            env,
            homedir,
        }));
    }
    return node_path_1.default.resolve(store);
}
function resolveAgentsDirFromSessionStorePath(storePath) {
    const candidateAbsPath = node_path_1.default.resolve(storePath);
    if (node_path_1.default.basename(candidateAbsPath) !== "sessions.json") {
        return undefined;
    }
    const sessionsDir = node_path_1.default.dirname(candidateAbsPath);
    if (node_path_1.default.basename(sessionsDir) !== "sessions") {
        return undefined;
    }
    const agentDir = node_path_1.default.dirname(sessionsDir);
    const agentsDir = node_path_1.default.dirname(agentDir);
    if (node_path_1.default.basename(agentsDir) !== "agents") {
        return undefined;
    }
    return agentsDir;
}
