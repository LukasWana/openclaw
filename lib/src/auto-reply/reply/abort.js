"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.__testing = exports.setAbortMemory = exports.resetAbortMemoryForTest = exports.isAbortTrigger = exports.isAbortRequestText = exports.getAbortMemorySizeForTest = exports.getAbortMemory = exports.shouldSkipMessageByAbortCutoff = exports.resolveAbortCutoffFromContext = void 0;
exports.formatAbortReplyText = formatAbortReplyText;
exports.resolveSessionEntryForKey = resolveSessionEntryForKey;
exports.stopSubagentsForRequester = stopSubagentsForRequester;
exports.tryFastAbortFromMessage = tryFastAbortFromMessage;
const manager_js_1 = require("../../acp/control-plane/manager.js");
const agent_scope_js_1 = require("../../agents/agent-scope.js");
const runs_js_1 = require("../../agents/pi-embedded-runner/runs.js");
const subagent_registry_js_1 = require("../../agents/subagent-registry.js");
const sessions_helpers_js_1 = require("../../agents/tools/sessions-helpers.js");
const sessions_js_1 = require("../../config/sessions.js");
const globals_js_1 = require("../../globals.js");
const errors_js_1 = require("../../infra/errors.js");
const session_key_js_1 = require("../../routing/session-key.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const command_auth_js_1 = require("../command-auth.js");
const abort_cutoff_js_1 = require("./abort-cutoff.js");
const abort_primitives_js_1 = require("./abort-primitives.js");
Object.defineProperty(exports, "getAbortMemory", { enumerable: true, get: function () { return abort_primitives_js_1.getAbortMemory; } });
Object.defineProperty(exports, "getAbortMemorySizeForTest", { enumerable: true, get: function () { return abort_primitives_js_1.getAbortMemorySizeForTest; } });
Object.defineProperty(exports, "isAbortRequestText", { enumerable: true, get: function () { return abort_primitives_js_1.isAbortRequestText; } });
Object.defineProperty(exports, "isAbortTrigger", { enumerable: true, get: function () { return abort_primitives_js_1.isAbortTrigger; } });
Object.defineProperty(exports, "resetAbortMemoryForTest", { enumerable: true, get: function () { return abort_primitives_js_1.resetAbortMemoryForTest; } });
Object.defineProperty(exports, "setAbortMemory", { enumerable: true, get: function () { return abort_primitives_js_1.setAbortMemory; } });
const mentions_js_1 = require("./mentions.js");
const queue_js_1 = require("./queue.js");
const reply_run_registry_js_1 = require("./reply-run-registry.js");
var abort_cutoff_js_2 = require("./abort-cutoff.js");
Object.defineProperty(exports, "resolveAbortCutoffFromContext", { enumerable: true, get: function () { return abort_cutoff_js_2.resolveAbortCutoffFromContext; } });
Object.defineProperty(exports, "shouldSkipMessageByAbortCutoff", { enumerable: true, get: function () { return abort_cutoff_js_2.shouldSkipMessageByAbortCutoff; } });
const defaultAbortDeps = {
    getAcpSessionManager: manager_js_1.getAcpSessionManager,
    abortEmbeddedPiRun: runs_js_1.abortEmbeddedPiRun,
    getLatestSubagentRunByChildSessionKey: subagent_registry_js_1.getLatestSubagentRunByChildSessionKey,
    listSubagentRunsForController: subagent_registry_js_1.listSubagentRunsForController,
    markSubagentRunTerminated: subagent_registry_js_1.markSubagentRunTerminated,
};
const abortDeps = {
    ...defaultAbortDeps,
};
exports.__testing = {
    setDepsForTests(deps) {
        abortDeps.getAcpSessionManager =
            deps?.getAcpSessionManager ?? defaultAbortDeps.getAcpSessionManager;
        abortDeps.abortEmbeddedPiRun = deps?.abortEmbeddedPiRun ?? defaultAbortDeps.abortEmbeddedPiRun;
        abortDeps.getLatestSubagentRunByChildSessionKey =
            deps?.getLatestSubagentRunByChildSessionKey ??
                defaultAbortDeps.getLatestSubagentRunByChildSessionKey;
        abortDeps.listSubagentRunsForController =
            deps?.listSubagentRunsForController ?? defaultAbortDeps.listSubagentRunsForController;
        abortDeps.markSubagentRunTerminated =
            deps?.markSubagentRunTerminated ?? defaultAbortDeps.markSubagentRunTerminated;
    },
    resetDepsForTests() {
        abortDeps.getAcpSessionManager = defaultAbortDeps.getAcpSessionManager;
        abortDeps.abortEmbeddedPiRun = defaultAbortDeps.abortEmbeddedPiRun;
        abortDeps.getLatestSubagentRunByChildSessionKey =
            defaultAbortDeps.getLatestSubagentRunByChildSessionKey;
        abortDeps.listSubagentRunsForController = defaultAbortDeps.listSubagentRunsForController;
        abortDeps.markSubagentRunTerminated = defaultAbortDeps.markSubagentRunTerminated;
    },
};
function formatAbortReplyText(stoppedSubagents) {
    if (typeof stoppedSubagents !== "number" || stoppedSubagents <= 0) {
        return "⚙️ Agent was aborted.";
    }
    const label = stoppedSubagents === 1 ? "sub-agent" : "sub-agents";
    return `⚙️ Agent was aborted. Stopped ${stoppedSubagents} ${label}.`;
}
function resolveSessionEntryForKey(store, sessionKey) {
    if (!store || !sessionKey) {
        return {};
    }
    const resolved = (0, sessions_js_1.resolveSessionStoreEntry)({ store, sessionKey });
    if (resolved.existing) {
        return resolved.legacyKeys.length > 0
            ? {
                entry: resolved.existing,
                key: resolved.normalizedKey,
                legacyKeys: resolved.legacyKeys,
            }
            : {
                entry: resolved.existing,
                key: resolved.normalizedKey,
            };
    }
    return {};
}
function normalizeRequesterSessionKey(cfg, key) {
    const cleaned = (0, string_coerce_js_1.normalizeOptionalString)(key);
    if (!cleaned) {
        return undefined;
    }
    const { mainKey, alias } = (0, sessions_helpers_js_1.resolveMainSessionAlias)(cfg);
    return (0, sessions_helpers_js_1.resolveInternalSessionKey)({ key: cleaned, alias, mainKey });
}
function stopSubagentsForRequester(params) {
    const requesterKey = normalizeRequesterSessionKey(params.cfg, params.requesterSessionKey);
    if (!requesterKey) {
        return { stopped: 0 };
    }
    const dedupedRunsByChildKey = new Map();
    for (const run of abortDeps.listSubagentRunsForController(requesterKey)) {
        const childKey = (0, string_coerce_js_1.normalizeOptionalString)(run.childSessionKey);
        if (!childKey) {
            continue;
        }
        const latest = abortDeps.getLatestSubagentRunByChildSessionKey(childKey);
        if (!latest) {
            const existing = dedupedRunsByChildKey.get(childKey);
            if (!existing || run.createdAt >= existing.createdAt) {
                dedupedRunsByChildKey.set(childKey, run);
            }
            continue;
        }
        const latestControllerSessionKey = (0, string_coerce_js_1.normalizeOptionalString)(latest?.controllerSessionKey) ??
            (0, string_coerce_js_1.normalizeOptionalString)(latest?.requesterSessionKey);
        if (latest.runId !== run.runId || latestControllerSessionKey !== requesterKey) {
            continue;
        }
        const existing = dedupedRunsByChildKey.get(childKey);
        if (!existing || run.createdAt >= existing.createdAt) {
            dedupedRunsByChildKey.set(childKey, run);
        }
    }
    const runs = Array.from(dedupedRunsByChildKey.values());
    if (runs.length === 0) {
        return { stopped: 0 };
    }
    const storeCache = new Map();
    const seenChildKeys = new Set();
    let stopped = 0;
    for (const run of runs) {
        const childKey = (0, string_coerce_js_1.normalizeOptionalString)(run.childSessionKey);
        if (!childKey || seenChildKeys.has(childKey)) {
            continue;
        }
        seenChildKeys.add(childKey);
        if (!run.endedAt) {
            const cleared = (0, queue_js_1.clearSessionQueues)([childKey]);
            const parsed = (0, session_key_js_1.parseAgentSessionKey)(childKey);
            const storePath = (0, sessions_js_1.resolveStorePath)(params.cfg.session?.store, { agentId: parsed?.agentId });
            let store = storeCache.get(storePath);
            if (!store) {
                store = (0, sessions_js_1.loadSessionStore)(storePath);
                storeCache.set(storePath, store);
            }
            const entry = store[childKey];
            const sessionId = reply_run_registry_js_1.replyRunRegistry.resolveSessionId(childKey) ?? entry?.sessionId;
            const aborted = (childKey ? reply_run_registry_js_1.replyRunRegistry.abort(childKey) : false) ||
                (sessionId ? abortDeps.abortEmbeddedPiRun(sessionId) : false);
            const markedTerminated = abortDeps.markSubagentRunTerminated({
                runId: run.runId,
                childSessionKey: childKey,
                reason: "killed",
            }) > 0;
            if (markedTerminated || aborted || cleared.followupCleared > 0 || cleared.laneCleared > 0) {
                stopped += 1;
            }
        }
        // Cascade: also stop any sub-sub-agents spawned by this child.
        const cascadeResult = stopSubagentsForRequester({
            cfg: params.cfg,
            requesterSessionKey: childKey,
        });
        stopped += cascadeResult.stopped;
    }
    if (stopped > 0) {
        (0, globals_js_1.logVerbose)(`abort: stopped ${stopped} subagent run(s) for ${requesterKey}`);
    }
    return { stopped };
}
async function tryFastAbortFromMessage(params) {
    const { ctx, cfg } = params;
    const targetKey = (0, string_coerce_js_1.normalizeOptionalString)(ctx.CommandTargetSessionKey) ?? (0, string_coerce_js_1.normalizeOptionalString)(ctx.SessionKey);
    // Use RawBody/CommandBody for abort detection (clean message without structural context).
    const raw = (0, mentions_js_1.stripStructuralPrefixes)(ctx.CommandBody ?? ctx.RawBody ?? ctx.Body ?? "");
    const isGroup = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(ctx.ChatType) === "group";
    const stripped = isGroup
        ? (0, mentions_js_1.stripMentions)(raw, ctx, cfg, (0, agent_scope_js_1.resolveSessionAgentId)({
            sessionKey: targetKey ?? ctx.SessionKey ?? "",
            config: cfg,
        }))
        : raw;
    const abortRequested = (0, abort_primitives_js_1.isAbortRequestText)(stripped);
    if (!abortRequested) {
        return { handled: false, aborted: false };
    }
    const commandAuthorized = ctx.CommandAuthorized;
    const auth = (0, command_auth_js_1.resolveCommandAuthorization)({
        ctx,
        cfg,
        commandAuthorized,
    });
    if (!auth.isAuthorizedSender) {
        return { handled: false, aborted: false };
    }
    const agentId = (0, agent_scope_js_1.resolveSessionAgentId)({
        sessionKey: targetKey ?? ctx.SessionKey ?? "",
        config: cfg,
    });
    const abortKey = targetKey ?? auth.from ?? auth.to;
    const requesterSessionKey = targetKey ?? ctx.SessionKey ?? abortKey;
    if (targetKey) {
        const storePath = (0, sessions_js_1.resolveStorePath)(cfg.session?.store, { agentId });
        const store = (0, sessions_js_1.loadSessionStore)(storePath);
        const { entry, key, legacyKeys } = resolveSessionEntryForKey(store, targetKey);
        const resolvedTargetKey = key ?? targetKey;
        const acpManager = abortDeps.getAcpSessionManager();
        const acpResolution = acpManager.resolveSession({
            cfg,
            sessionKey: resolvedTargetKey,
        });
        if (acpResolution.kind !== "none") {
            try {
                await acpManager.cancelSession({
                    cfg,
                    sessionKey: resolvedTargetKey,
                    reason: "fast-abort",
                });
            }
            catch (error) {
                (0, globals_js_1.logVerbose)(`abort: ACP cancel failed for ${resolvedTargetKey}: ${(0, errors_js_1.formatErrorMessage)(error)}`);
            }
        }
        const sessionId = reply_run_registry_js_1.replyRunRegistry.resolveSessionId(resolvedTargetKey) ?? entry?.sessionId;
        const aborted = reply_run_registry_js_1.replyRunRegistry.abort(resolvedTargetKey) ||
            (sessionId ? abortDeps.abortEmbeddedPiRun(sessionId) : false);
        const cleared = (0, queue_js_1.clearSessionQueues)([resolvedTargetKey, sessionId]);
        if (cleared.followupCleared > 0 || cleared.laneCleared > 0) {
            (0, globals_js_1.logVerbose)(`abort: cleared followups=${cleared.followupCleared} lane=${cleared.laneCleared} keys=${cleared.keys.join(",")}`);
        }
        const abortCutoff = (0, abort_cutoff_js_1.shouldPersistAbortCutoff)({
            commandSessionKey: ctx.SessionKey,
            targetSessionKey: resolvedTargetKey,
        })
            ? (0, abort_cutoff_js_1.resolveAbortCutoffFromContext)(ctx)
            : undefined;
        if (entry && key) {
            entry.abortedLastRun = true;
            (0, abort_cutoff_js_1.applyAbortCutoffToSessionEntry)(entry, abortCutoff);
            entry.updatedAt = Date.now();
            store[key] = entry;
            for (const legacyKey of legacyKeys ?? []) {
                if (legacyKey !== key) {
                    delete store[legacyKey];
                }
            }
            await (0, sessions_js_1.updateSessionStore)(storePath, (nextStore) => {
                const nextEntry = nextStore[key] ?? entry;
                if (!nextEntry) {
                    return;
                }
                nextEntry.abortedLastRun = true;
                (0, abort_cutoff_js_1.applyAbortCutoffToSessionEntry)(nextEntry, abortCutoff);
                nextEntry.updatedAt = Date.now();
                nextStore[key] = nextEntry;
                for (const legacyKey of legacyKeys ?? []) {
                    if (legacyKey !== key) {
                        delete nextStore[legacyKey];
                    }
                }
            });
        }
        else if (abortKey) {
            (0, abort_primitives_js_1.setAbortMemory)(abortKey, true);
        }
        const { stopped } = stopSubagentsForRequester({ cfg, requesterSessionKey });
        return { handled: true, aborted, stoppedSubagents: stopped };
    }
    if (abortKey) {
        (0, abort_primitives_js_1.setAbortMemory)(abortKey, true);
    }
    const { stopped } = stopSubagentsForRequester({ cfg, requesterSessionKey });
    return { handled: true, aborted: false, stoppedSubagents: stopped };
}
