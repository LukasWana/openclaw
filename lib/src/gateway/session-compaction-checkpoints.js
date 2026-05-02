"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveSessionCompactionCheckpointReason = resolveSessionCompactionCheckpointReason;
exports.captureCompactionCheckpointSnapshot = captureCompactionCheckpointSnapshot;
exports.cleanupCompactionCheckpointSnapshot = cleanupCompactionCheckpointSnapshot;
exports.persistSessionCompactionCheckpoint = persistSessionCompactionCheckpoint;
exports.listSessionCompactionCheckpoints = listSessionCompactionCheckpoints;
exports.getSessionCompactionCheckpoint = getSessionCompactionCheckpoint;
const node_crypto_1 = require("node:crypto");
const node_fs_1 = __importDefault(require("node:fs"));
const promises_1 = __importDefault(require("node:fs/promises"));
const node_path_1 = __importDefault(require("node:path"));
const pi_coding_agent_1 = require("@mariozechner/pi-coding-agent");
const sessions_js_1 = require("../config/sessions.js");
const subsystem_js_1 = require("../logging/subsystem.js");
const session_utils_js_1 = require("./session-utils.js");
const log = (0, subsystem_js_1.createSubsystemLogger)("gateway/session-compaction-checkpoints");
const MAX_COMPACTION_CHECKPOINTS_PER_SESSION = 25;
function trimSessionCheckpoints(checkpoints) {
    if (!Array.isArray(checkpoints) || checkpoints.length === 0) {
        return undefined;
    }
    return checkpoints.slice(-MAX_COMPACTION_CHECKPOINTS_PER_SESSION);
}
function sessionStoreCheckpoints(entry) {
    return Array.isArray(entry?.compactionCheckpoints) ? [...entry.compactionCheckpoints] : [];
}
function resolveSessionCompactionCheckpointReason(params) {
    if (params.trigger === "manual") {
        return "manual";
    }
    if (params.timedOut) {
        return "timeout-retry";
    }
    if (params.trigger === "overflow") {
        return "overflow-retry";
    }
    return "auto-threshold";
}
function captureCompactionCheckpointSnapshot(params) {
    const getLeafId = params.sessionManager && typeof params.sessionManager.getLeafId === "function"
        ? params.sessionManager.getLeafId.bind(params.sessionManager)
        : null;
    const sessionFile = params.sessionFile.trim();
    if (!getLeafId || !sessionFile) {
        return null;
    }
    const leafId = getLeafId();
    if (!leafId) {
        return null;
    }
    const parsedSessionFile = node_path_1.default.parse(sessionFile);
    const snapshotFile = node_path_1.default.join(parsedSessionFile.dir, `${parsedSessionFile.name}.checkpoint.${(0, node_crypto_1.randomUUID)()}${parsedSessionFile.ext || ".jsonl"}`);
    try {
        node_fs_1.default.copyFileSync(sessionFile, snapshotFile);
    }
    catch {
        return null;
    }
    let snapshotSession;
    try {
        snapshotSession = pi_coding_agent_1.SessionManager.open(snapshotFile, node_path_1.default.dirname(snapshotFile));
    }
    catch {
        try {
            node_fs_1.default.unlinkSync(snapshotFile);
        }
        catch {
            // Best-effort cleanup if the copied transcript cannot be reopened.
        }
        return null;
    }
    const getSessionId = snapshotSession && typeof snapshotSession.getSessionId === "function"
        ? snapshotSession.getSessionId.bind(snapshotSession)
        : null;
    if (!getSessionId) {
        return null;
    }
    return {
        sessionId: getSessionId(),
        sessionFile: snapshotFile,
        leafId,
    };
}
async function cleanupCompactionCheckpointSnapshot(snapshot) {
    if (!snapshot?.sessionFile) {
        return;
    }
    try {
        await promises_1.default.unlink(snapshot.sessionFile);
    }
    catch {
        // Best-effort cleanup; retained snapshots are harmless and easier to debug.
    }
}
async function persistSessionCompactionCheckpoint(params) {
    const target = (0, session_utils_js_1.resolveGatewaySessionStoreTarget)({
        cfg: params.cfg,
        key: params.sessionKey,
    });
    const createdAt = params.createdAt ?? Date.now();
    const checkpoint = {
        checkpointId: (0, node_crypto_1.randomUUID)(),
        sessionKey: target.canonicalKey,
        sessionId: params.sessionId,
        createdAt,
        reason: params.reason,
        ...(typeof params.tokensBefore === "number" ? { tokensBefore: params.tokensBefore } : {}),
        ...(typeof params.tokensAfter === "number" ? { tokensAfter: params.tokensAfter } : {}),
        ...(params.summary?.trim() ? { summary: params.summary.trim() } : {}),
        ...(params.firstKeptEntryId?.trim()
            ? { firstKeptEntryId: params.firstKeptEntryId.trim() }
            : {}),
        preCompaction: {
            sessionId: params.snapshot.sessionId,
            sessionFile: params.snapshot.sessionFile,
            leafId: params.snapshot.leafId,
        },
        postCompaction: {
            sessionId: params.sessionId,
            ...(params.postSessionFile?.trim() ? { sessionFile: params.postSessionFile.trim() } : {}),
            ...(params.postLeafId?.trim() ? { leafId: params.postLeafId.trim() } : {}),
            ...(params.postEntryId?.trim() ? { entryId: params.postEntryId.trim() } : {}),
        },
    };
    let stored = false;
    await (0, sessions_js_1.updateSessionStore)(target.storePath, (store) => {
        const existing = store[target.canonicalKey];
        if (!existing?.sessionId) {
            return;
        }
        const checkpoints = sessionStoreCheckpoints(existing);
        checkpoints.push(checkpoint);
        store[target.canonicalKey] = {
            ...existing,
            updatedAt: Math.max(existing.updatedAt ?? 0, createdAt),
            compactionCheckpoints: trimSessionCheckpoints(checkpoints),
        };
        stored = true;
    });
    if (!stored) {
        log.warn("skipping compaction checkpoint persist: session not found", {
            sessionKey: params.sessionKey,
        });
        return null;
    }
    return checkpoint;
}
function listSessionCompactionCheckpoints(entry) {
    return sessionStoreCheckpoints(entry).toSorted((a, b) => b.createdAt - a.createdAt);
}
function getSessionCompactionCheckpoint(params) {
    const checkpointId = params.checkpointId.trim();
    if (!checkpointId) {
        return undefined;
    }
    return listSessionCompactionCheckpoints(params.entry).find((checkpoint) => checkpoint.checkpointId === checkpointId);
}
