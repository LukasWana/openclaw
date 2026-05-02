"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.drainFormattedSystemEvents = void 0;
exports.ensureSkillSnapshot = ensureSkillSnapshot;
exports.incrementCompactionCount = incrementCompactionCount;
const node_crypto_1 = __importDefault(require("node:crypto"));
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const agent_scope_js_1 = require("../../agents/agent-scope.js");
const exec_defaults_js_1 = require("../../agents/exec-defaults.js");
const skills_js_1 = require("../../agents/skills.js");
const filter_js_1 = require("../../agents/skills/filter.js");
const refresh_state_js_1 = require("../../agents/skills/refresh-state.js");
const refresh_js_1 = require("../../agents/skills/refresh.js");
const sessions_js_1 = require("../../config/sessions.js");
const session_transcript_files_fs_js_1 = require("../../gateway/session-transcript-files.fs.js");
const globals_js_1 = require("../../globals.js");
const skills_remote_js_1 = require("../../infra/skills-remote.js");
const hook_runner_global_js_1 = require("../../plugins/hook-runner-global.js");
const session_key_js_1 = require("../../routing/session-key.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const session_hooks_js_1 = require("./session-hooks.js");
var session_system_events_js_1 = require("./session-system-events.js");
Object.defineProperty(exports, "drainFormattedSystemEvents", { enumerable: true, get: function () { return session_system_events_js_1.drainFormattedSystemEvents; } });
async function persistSessionEntryUpdate(params) {
    if (!params.sessionStore || !params.sessionKey) {
        return;
    }
    params.sessionStore[params.sessionKey] = {
        ...params.sessionStore[params.sessionKey],
        ...params.nextEntry,
    };
    if (!params.storePath) {
        return;
    }
    await (0, sessions_js_1.updateSessionStore)(params.storePath, (store) => {
        store[params.sessionKey] = { ...store[params.sessionKey], ...params.nextEntry };
    });
}
function emitCompactionSessionLifecycleHooks(params) {
    const hookRunner = (0, hook_runner_global_js_1.getGlobalHookRunner)();
    if (!hookRunner) {
        return;
    }
    if (hookRunner.hasHooks("session_end")) {
        const transcript = (0, session_transcript_files_fs_js_1.resolveStableSessionEndTranscript)({
            sessionId: params.previousEntry.sessionId,
            storePath: params.storePath,
            sessionFile: params.previousEntry.sessionFile,
            agentId: (0, session_key_js_1.resolveAgentIdFromSessionKey)(params.sessionKey),
        });
        const payload = (0, session_hooks_js_1.buildSessionEndHookPayload)({
            sessionId: params.previousEntry.sessionId,
            sessionKey: params.sessionKey,
            cfg: params.cfg,
            reason: "compaction",
            sessionFile: transcript.sessionFile,
            transcriptArchived: transcript.transcriptArchived,
            nextSessionId: params.nextEntry.sessionId,
        });
        void hookRunner.runSessionEnd(payload.event, payload.context).catch((err) => {
            (0, globals_js_1.logVerbose)(`session_end hook failed: ${String(err)}`);
        });
    }
    if (hookRunner.hasHooks("session_start")) {
        const payload = (0, session_hooks_js_1.buildSessionStartHookPayload)({
            sessionId: params.nextEntry.sessionId,
            sessionKey: params.sessionKey,
            cfg: params.cfg,
            resumedFrom: params.previousEntry.sessionId,
        });
        void hookRunner.runSessionStart(payload.event, payload.context).catch((err) => {
            (0, globals_js_1.logVerbose)(`session_start hook failed: ${String(err)}`);
        });
    }
}
async function ensureSkillSnapshot(params) {
    if (process.env.OPENCLAW_TEST_FAST === "1") {
        // In fast unit-test runs we skip filesystem scanning, watchers, and session-store writes.
        // Dedicated skills tests cover snapshot generation behavior.
        return {
            sessionEntry: params.sessionEntry,
            skillsSnapshot: params.sessionEntry?.skillsSnapshot,
            systemSent: params.sessionEntry?.systemSent ?? false,
        };
    }
    const { sessionEntry, sessionStore, sessionKey, storePath, sessionId, isFirstTurnInSession, workspaceDir, cfg, skillFilter, } = params;
    let nextEntry = sessionEntry;
    let systemSent = sessionEntry?.systemSent ?? false;
    const sessionAgentId = (0, agent_scope_js_1.resolveSessionAgentId)({ sessionKey, config: cfg });
    const remoteEligibility = (0, skills_remote_js_1.getRemoteSkillEligibility)({
        advertiseExecNode: (0, exec_defaults_js_1.canExecRequestNode)({
            cfg,
            sessionEntry,
            sessionKey,
            agentId: sessionAgentId,
        }),
    });
    const snapshotVersion = (0, refresh_state_js_1.getSkillsSnapshotVersion)(workspaceDir);
    const existingSnapshot = nextEntry?.skillsSnapshot;
    (0, refresh_js_1.ensureSkillsWatcher)({ workspaceDir, config: cfg });
    const shouldRefreshSnapshot = (0, refresh_state_js_1.shouldRefreshSnapshotForVersion)(existingSnapshot?.version, snapshotVersion) ||
        !(0, filter_js_1.matchesSkillFilter)(existingSnapshot?.skillFilter, skillFilter);
    const buildSnapshot = () => (0, skills_js_1.buildWorkspaceSkillSnapshot)(workspaceDir, {
        config: cfg,
        agentId: sessionAgentId,
        skillFilter,
        eligibility: { remote: remoteEligibility },
        snapshotVersion,
    });
    if (isFirstTurnInSession && sessionStore && sessionKey) {
        const current = nextEntry ??
            sessionStore[sessionKey] ?? {
            sessionId: sessionId ?? node_crypto_1.default.randomUUID(),
            updatedAt: Date.now(),
        };
        const skillSnapshot = !current.skillsSnapshot || shouldRefreshSnapshot ? buildSnapshot() : current.skillsSnapshot;
        nextEntry = {
            ...current,
            sessionId: sessionId ?? current.sessionId ?? node_crypto_1.default.randomUUID(),
            updatedAt: Date.now(),
            systemSent: true,
            skillsSnapshot: skillSnapshot,
        };
        await persistSessionEntryUpdate({ sessionStore, sessionKey, storePath, nextEntry });
        systemSent = true;
    }
    const hasFreshSnapshotInEntry = Boolean(nextEntry?.skillsSnapshot) &&
        (nextEntry?.skillsSnapshot !== existingSnapshot || !shouldRefreshSnapshot);
    const skillsSnapshot = hasFreshSnapshotInEntry
        ? nextEntry?.skillsSnapshot
        : shouldRefreshSnapshot || !nextEntry?.skillsSnapshot
            ? buildSnapshot()
            : nextEntry.skillsSnapshot;
    if (skillsSnapshot &&
        sessionStore &&
        sessionKey &&
        !isFirstTurnInSession &&
        (!nextEntry?.skillsSnapshot || shouldRefreshSnapshot)) {
        const current = nextEntry ?? {
            sessionId: sessionId ?? node_crypto_1.default.randomUUID(),
            updatedAt: Date.now(),
        };
        nextEntry = {
            ...current,
            sessionId: sessionId ?? current.sessionId ?? node_crypto_1.default.randomUUID(),
            updatedAt: Date.now(),
            skillsSnapshot,
        };
        await persistSessionEntryUpdate({ sessionStore, sessionKey, storePath, nextEntry });
    }
    return { sessionEntry: nextEntry, skillsSnapshot, systemSent };
}
async function incrementCompactionCount(params) {
    const { sessionEntry, sessionStore, sessionKey, storePath, cfg, now = Date.now(), amount = 1, tokensAfter, newSessionId, } = params;
    if (!sessionStore || !sessionKey) {
        return undefined;
    }
    const entry = sessionStore[sessionKey] ?? sessionEntry;
    if (!entry) {
        return undefined;
    }
    const incrementBy = Math.max(0, amount);
    const nextCount = (entry.compactionCount ?? 0) + incrementBy;
    // Build update payload with compaction count and optionally updated token counts
    const updates = {
        compactionCount: nextCount,
        updatedAt: now,
    };
    if (newSessionId && newSessionId !== entry.sessionId) {
        updates.sessionId = newSessionId;
        updates.sessionFile = resolveCompactionSessionFile({
            entry,
            sessionKey,
            storePath,
            newSessionId,
        });
    }
    // If tokensAfter is provided, update the cached token counts to reflect post-compaction state
    if (tokensAfter != null && tokensAfter > 0) {
        updates.totalTokens = tokensAfter;
        updates.totalTokensFresh = true;
        // Clear input/output breakdown since we only have the total estimate after compaction
        updates.inputTokens = undefined;
        updates.outputTokens = undefined;
        updates.cacheRead = undefined;
        updates.cacheWrite = undefined;
    }
    sessionStore[sessionKey] = {
        ...entry,
        ...updates,
    };
    if (storePath) {
        await (0, sessions_js_1.updateSessionStore)(storePath, (store) => {
            store[sessionKey] = {
                ...store[sessionKey],
                ...updates,
            };
        });
    }
    if (newSessionId && newSessionId !== entry.sessionId && cfg) {
        emitCompactionSessionLifecycleHooks({
            cfg,
            sessionKey,
            storePath,
            previousEntry: entry,
            nextEntry: sessionStore[sessionKey],
        });
    }
    return nextCount;
}
function resolveCompactionSessionFile(params) {
    const agentId = (0, session_key_js_1.resolveAgentIdFromSessionKey)(params.sessionKey);
    const pathOpts = (0, sessions_js_1.resolveSessionFilePathOptions)({
        agentId,
        storePath: params.storePath,
    });
    const rewrittenSessionFile = rewriteSessionFileForNewSessionId({
        sessionFile: params.entry.sessionFile,
        previousSessionId: params.entry.sessionId,
        nextSessionId: params.newSessionId,
    });
    const normalizedRewrittenSessionFile = rewrittenSessionFile && node_path_1.default.isAbsolute(rewrittenSessionFile)
        ? canonicalizeAbsoluteSessionFilePath(rewrittenSessionFile)
        : rewrittenSessionFile;
    return (0, sessions_js_1.resolveSessionFilePath)(params.newSessionId, normalizedRewrittenSessionFile ? { sessionFile: normalizedRewrittenSessionFile } : undefined, pathOpts);
}
function canonicalizeAbsoluteSessionFilePath(filePath) {
    const resolved = node_path_1.default.resolve(filePath);
    const missingSegments = [];
    let cursor = resolved;
    while (true) {
        try {
            return node_path_1.default.join(node_fs_1.default.realpathSync(cursor), ...missingSegments.toReversed());
        }
        catch {
            const parent = node_path_1.default.dirname(cursor);
            if (parent === cursor) {
                return resolved;
            }
            missingSegments.push(node_path_1.default.basename(cursor));
            cursor = parent;
        }
    }
}
function rewriteSessionFileForNewSessionId(params) {
    const trimmed = (0, string_coerce_js_1.normalizeOptionalString)(params.sessionFile);
    if (!trimmed) {
        return undefined;
    }
    const base = node_path_1.default.basename(trimmed);
    if (!base.endsWith(".jsonl")) {
        return undefined;
    }
    const withoutExt = base.slice(0, -".jsonl".length);
    if (withoutExt === params.previousSessionId) {
        return node_path_1.default.join(node_path_1.default.dirname(trimmed), `${params.nextSessionId}.jsonl`);
    }
    if (withoutExt.startsWith(`${params.previousSessionId}-topic-`)) {
        return node_path_1.default.join(node_path_1.default.dirname(trimmed), `${params.nextSessionId}${base.slice(params.previousSessionId.length)}`);
    }
    const forkMatch = withoutExt.match(/^(\d{4}-\d{2}-\d{2}T[\w-]+(?:Z|[+-]\d{2}(?:-\d{2})?)?)_(.+)$/);
    if (forkMatch?.[2] === params.previousSessionId) {
        return node_path_1.default.join(node_path_1.default.dirname(trimmed), `${forkMatch[1]}_${params.nextSessionId}.jsonl`);
    }
    return undefined;
}
