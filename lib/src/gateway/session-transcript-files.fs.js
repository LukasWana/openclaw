"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveSessionTranscriptCandidates = resolveSessionTranscriptCandidates;
exports.archiveFileOnDisk = archiveFileOnDisk;
exports.archiveSessionTranscripts = archiveSessionTranscripts;
exports.archiveSessionTranscriptsDetailed = archiveSessionTranscriptsDetailed;
exports.resolveStableSessionEndTranscript = resolveStableSessionEndTranscript;
exports.cleanupArchivedSessionTranscripts = cleanupArchivedSessionTranscripts;
const node_fs_1 = __importDefault(require("node:fs"));
const node_os_1 = __importDefault(require("node:os"));
const node_path_1 = __importDefault(require("node:path"));
const artifacts_js_1 = require("../config/sessions/artifacts.js");
const paths_js_1 = require("../config/sessions/paths.js");
const home_dir_js_1 = require("../infra/home-dir.js");
function classifySessionTranscriptCandidate(sessionId, sessionFile) {
    const transcriptSessionId = extractGeneratedTranscriptSessionId(sessionFile);
    if (!transcriptSessionId) {
        return "custom";
    }
    return transcriptSessionId === sessionId ? "current" : "stale";
}
function extractGeneratedTranscriptSessionId(sessionFile) {
    const trimmed = sessionFile?.trim();
    if (!trimmed) {
        return undefined;
    }
    const base = node_path_1.default.basename(trimmed);
    if (!base.endsWith(".jsonl")) {
        return undefined;
    }
    const withoutExt = base.slice(0, -".jsonl".length);
    const topicIndex = withoutExt.indexOf("-topic-");
    if (topicIndex > 0) {
        const topicSessionId = withoutExt.slice(0, topicIndex);
        return looksLikeGeneratedSessionId(topicSessionId) ? topicSessionId : undefined;
    }
    const forkMatch = withoutExt.match(/^(\d{4}-\d{2}-\d{2}T[\w-]+(?:Z|[+-]\d{2}(?:-\d{2})?)?)_(.+)$/);
    if (forkMatch?.[2]) {
        return looksLikeGeneratedSessionId(forkMatch[2]) ? forkMatch[2] : undefined;
    }
    return looksLikeGeneratedSessionId(withoutExt) ? withoutExt : undefined;
}
function looksLikeGeneratedSessionId(value) {
    return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}
function canonicalizePathForComparison(filePath) {
    const resolved = node_path_1.default.resolve(filePath);
    try {
        return node_fs_1.default.realpathSync(resolved);
    }
    catch {
        return resolved;
    }
}
function resolveSessionTranscriptCandidates(sessionId, storePath, sessionFile, agentId) {
    const candidates = [];
    const sessionFileState = classifySessionTranscriptCandidate(sessionId, sessionFile);
    const pushCandidate = (resolve) => {
        try {
            candidates.push(resolve());
        }
        catch {
            // Ignore invalid paths/IDs and keep scanning other safe candidates.
        }
    };
    if (storePath) {
        const sessionsDir = node_path_1.default.dirname(storePath);
        if (sessionFile && sessionFileState !== "stale") {
            pushCandidate(() => (0, paths_js_1.resolveSessionFilePath)(sessionId, { sessionFile }, { sessionsDir, agentId }));
        }
        pushCandidate(() => (0, paths_js_1.resolveSessionTranscriptPathInDir)(sessionId, sessionsDir));
        if (sessionFile && sessionFileState === "stale") {
            pushCandidate(() => (0, paths_js_1.resolveSessionFilePath)(sessionId, { sessionFile }, { sessionsDir, agentId }));
        }
    }
    else if (sessionFile) {
        if (agentId) {
            if (sessionFileState !== "stale") {
                pushCandidate(() => (0, paths_js_1.resolveSessionFilePath)(sessionId, { sessionFile }, { agentId }));
            }
        }
        else {
            const trimmed = sessionFile.trim();
            if (trimmed) {
                candidates.push(node_path_1.default.resolve(trimmed));
            }
        }
    }
    if (agentId) {
        pushCandidate(() => (0, paths_js_1.resolveSessionTranscriptPath)(sessionId, agentId));
        if (sessionFile && sessionFileState === "stale") {
            pushCandidate(() => (0, paths_js_1.resolveSessionFilePath)(sessionId, { sessionFile }, { agentId }));
        }
    }
    const home = (0, home_dir_js_1.resolveRequiredHomeDir)(process.env, node_os_1.default.homedir);
    const legacyDir = node_path_1.default.join(home, ".openclaw", "sessions");
    pushCandidate(() => (0, paths_js_1.resolveSessionTranscriptPathInDir)(sessionId, legacyDir));
    return Array.from(new Set(candidates));
}
function archiveFileOnDisk(filePath, reason) {
    const ts = (0, artifacts_js_1.formatSessionArchiveTimestamp)();
    const archived = `${filePath}.${reason}.${ts}`;
    node_fs_1.default.renameSync(filePath, archived);
    return archived;
}
function archiveSessionTranscripts(opts) {
    return archiveSessionTranscriptsDetailed(opts).map((entry) => entry.archivedPath);
}
function archiveSessionTranscriptsDetailed(opts) {
    const archived = [];
    const storeDir = opts.restrictToStoreDir && opts.storePath
        ? canonicalizePathForComparison(node_path_1.default.dirname(opts.storePath))
        : null;
    for (const candidate of resolveSessionTranscriptCandidates(opts.sessionId, opts.storePath, opts.sessionFile, opts.agentId)) {
        const candidatePath = canonicalizePathForComparison(candidate);
        if (storeDir) {
            const relative = node_path_1.default.relative(storeDir, candidatePath);
            if (!relative || relative.startsWith("..") || node_path_1.default.isAbsolute(relative)) {
                continue;
            }
        }
        if (!node_fs_1.default.existsSync(candidatePath)) {
            continue;
        }
        try {
            archived.push({
                sourcePath: candidatePath,
                archivedPath: archiveFileOnDisk(candidatePath, opts.reason),
            });
        }
        catch {
            // Best-effort.
        }
    }
    return archived;
}
function resolveStableSessionEndTranscript(params) {
    const archivedTranscripts = params.archivedTranscripts ?? [];
    if (archivedTranscripts.length > 0) {
        const preferredPath = params.sessionFile?.trim()
            ? canonicalizePathForComparison(params.sessionFile)
            : undefined;
        const archivedMatch = preferredPath == null
            ? undefined
            : archivedTranscripts.find((entry) => canonicalizePathForComparison(entry.sourcePath) === preferredPath);
        const archivedPath = archivedMatch?.archivedPath ?? archivedTranscripts[0]?.archivedPath;
        if (archivedPath) {
            return { sessionFile: archivedPath, transcriptArchived: true };
        }
    }
    for (const candidate of resolveSessionTranscriptCandidates(params.sessionId, params.storePath, params.sessionFile, params.agentId)) {
        const candidatePath = canonicalizePathForComparison(candidate);
        if (node_fs_1.default.existsSync(candidatePath)) {
            return { sessionFile: candidatePath, transcriptArchived: false };
        }
    }
    return {};
}
async function cleanupArchivedSessionTranscripts(opts) {
    if (!Number.isFinite(opts.olderThanMs) || opts.olderThanMs < 0) {
        return { removed: 0, scanned: 0 };
    }
    const now = opts.nowMs ?? Date.now();
    const reason = opts.reason ?? "deleted";
    const directories = Array.from(new Set(opts.directories.map((dir) => node_path_1.default.resolve(dir))));
    let removed = 0;
    let scanned = 0;
    for (const dir of directories) {
        const entries = await node_fs_1.default.promises.readdir(dir).catch(() => []);
        for (const entry of entries) {
            const timestamp = (0, artifacts_js_1.parseSessionArchiveTimestamp)(entry, reason);
            if (timestamp == null) {
                continue;
            }
            scanned += 1;
            if (now - timestamp <= opts.olderThanMs) {
                continue;
            }
            const fullPath = node_path_1.default.join(dir, entry);
            const stat = await node_fs_1.default.promises.stat(fullPath).catch(() => null);
            if (!stat?.isFile()) {
                continue;
            }
            await node_fs_1.default.promises.rm(fullPath).catch(() => undefined);
            removed += 1;
        }
    }
    return { removed, scanned };
}
