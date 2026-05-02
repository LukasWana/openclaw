"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.__testing = exports.resolveSessionEntryForKey = exports.isActiveSubagentRun = exports.createPendingDescendantCounter = exports.buildSubagentList = exports.STEER_ABORT_SETTLE_TIMEOUT_MS = exports.STEER_RATE_LIMIT_MS = exports.MAX_STEER_MESSAGE_CHARS = exports.MAX_RECENT_MINUTES = exports.DEFAULT_RECENT_MINUTES = void 0;
exports.resolveSubagentController = resolveSubagentController;
exports.listControlledSubagentRuns = listControlledSubagentRuns;
exports.killAllControlledSubagentRuns = killAllControlledSubagentRuns;
exports.killControlledSubagentRun = killControlledSubagentRun;
exports.killSubagentRunAdmin = killSubagentRunAdmin;
exports.steerControlledSubagentRun = steerControlledSubagentRun;
exports.sendControlledSubagentMessage = sendControlledSubagentMessage;
exports.resolveControlledSubagentTarget = resolveControlledSubagentTarget;
const node_crypto_1 = __importDefault(require("node:crypto"));
const queue_js_1 = require("../auto-reply/reply/queue.js");
const subagents_utils_js_1 = require("../auto-reply/reply/subagents-utils.js");
const sessions_js_1 = require("../config/sessions.js");
const call_js_1 = require("../gateway/call.js");
const globals_js_1 = require("../globals.js");
const errors_js_1 = require("../infra/errors.js");
const session_key_js_1 = require("../routing/session-key.js");
const message_channel_js_1 = require("../utils/message-channel.js");
const lanes_js_1 = require("./lanes.js");
const runs_js_1 = require("./pi-embedded-runner/runs.js");
const run_wait_js_1 = require("./run-wait.js");
const subagent_capabilities_js_1 = require("./subagent-capabilities.js");
const subagent_list_js_1 = require("./subagent-list.js");
Object.defineProperty(exports, "buildSubagentList", { enumerable: true, get: function () { return subagent_list_js_1.buildSubagentList; } });
Object.defineProperty(exports, "createPendingDescendantCounter", { enumerable: true, get: function () { return subagent_list_js_1.createPendingDescendantCounter; } });
Object.defineProperty(exports, "isActiveSubagentRun", { enumerable: true, get: function () { return subagent_list_js_1.isActiveSubagentRun; } });
Object.defineProperty(exports, "resolveSessionEntryForKey", { enumerable: true, get: function () { return subagent_list_js_1.resolveSessionEntryForKey; } });
const subagent_registry_memory_js_1 = require("./subagent-registry-memory.js");
const subagent_registry_read_js_1 = require("./subagent-registry-read.js");
const subagent_registry_state_js_1 = require("./subagent-registry-state.js");
const subagent_registry_js_1 = require("./subagent-registry.js");
const sessions_helpers_js_1 = require("./tools/sessions-helpers.js");
exports.DEFAULT_RECENT_MINUTES = 30;
exports.MAX_RECENT_MINUTES = 24 * 60;
exports.MAX_STEER_MESSAGE_CHARS = 4000;
exports.STEER_RATE_LIMIT_MS = 2000;
exports.STEER_ABORT_SETTLE_TIMEOUT_MS = 5000;
const SUBAGENT_REPLY_HISTORY_LIMIT = 50;
const steerRateLimit = new Map();
const defaultSubagentControlDeps = {
    callGateway: call_js_1.callGateway,
};
let subagentControlDeps = defaultSubagentControlDeps;
function resolveSubagentController(params) {
    const { mainKey, alias } = (0, sessions_helpers_js_1.resolveMainSessionAlias)(params.cfg);
    const callerRaw = params.agentSessionKey?.trim() || alias;
    const callerSessionKey = (0, sessions_helpers_js_1.resolveInternalSessionKey)({
        key: callerRaw,
        alias,
        mainKey,
    });
    if (!(0, session_key_js_1.isSubagentSessionKey)(callerSessionKey)) {
        return {
            controllerSessionKey: callerSessionKey,
            callerSessionKey,
            callerIsSubagent: false,
            controlScope: "children",
        };
    }
    const capabilities = (0, subagent_capabilities_js_1.resolveStoredSubagentCapabilities)(callerSessionKey, {
        cfg: params.cfg,
    });
    return {
        controllerSessionKey: callerSessionKey,
        callerSessionKey,
        callerIsSubagent: true,
        controlScope: capabilities.controlScope,
    };
}
function listControlledSubagentRuns(controllerSessionKey) {
    const key = controllerSessionKey.trim();
    if (!key) {
        return [];
    }
    const snapshot = (0, subagent_registry_state_js_1.getSubagentRunsSnapshotForRead)(subagent_registry_memory_js_1.subagentRuns);
    const latestByChildSessionKey = (0, subagent_list_js_1.buildLatestSubagentRunIndex)(snapshot).latestByChildSessionKey;
    const filtered = Array.from(latestByChildSessionKey.values()).filter((entry) => {
        const latestControllerSessionKey = entry.controllerSessionKey?.trim() || entry.requesterSessionKey?.trim();
        return latestControllerSessionKey === key;
    });
    return (0, subagents_utils_js_1.sortSubagentRuns)(filtered);
}
function ensureControllerOwnsRun(params) {
    const owner = params.entry.controllerSessionKey?.trim() || params.entry.requesterSessionKey;
    if (owner === params.controller.controllerSessionKey) {
        return undefined;
    }
    return "Subagents can only control runs spawned from their own session.";
}
async function killSubagentRun(params) {
    if (params.entry.endedAt) {
        return { killed: false };
    }
    const childSessionKey = params.entry.childSessionKey;
    const resolved = (0, subagent_list_js_1.resolveSessionEntryForKey)({
        cfg: params.cfg,
        key: childSessionKey,
        cache: params.cache,
    });
    const sessionId = resolved.entry?.sessionId;
    const aborted = sessionId ? (0, runs_js_1.abortEmbeddedPiRun)(sessionId) : false;
    const cleared = (0, queue_js_1.clearSessionQueues)([childSessionKey, sessionId]);
    if (cleared.followupCleared > 0 || cleared.laneCleared > 0) {
        (0, globals_js_1.logVerbose)(`subagents control kill: cleared followups=${cleared.followupCleared} lane=${cleared.laneCleared} keys=${cleared.keys.join(",")}`);
    }
    if (resolved.entry) {
        try {
            await (0, sessions_js_1.updateSessionStore)(resolved.storePath, (store) => {
                const current = store[childSessionKey];
                if (!current) {
                    return;
                }
                current.abortedLastRun = true;
                current.updatedAt = Date.now();
                store[childSessionKey] = current;
            });
        }
        catch (error) {
            (0, globals_js_1.logVerbose)(`subagents control kill: failed to persist abortedLastRun for ${childSessionKey}: ${(0, errors_js_1.formatErrorMessage)(error)}`);
        }
    }
    const marked = (0, subagent_registry_js_1.markSubagentRunTerminated)({
        runId: params.entry.runId,
        childSessionKey,
        reason: "killed",
    });
    const killed = marked > 0 || aborted || cleared.followupCleared > 0 || cleared.laneCleared > 0;
    return { killed, sessionId };
}
async function cascadeKillChildren(params) {
    const childRunsBySessionKey = new Map();
    for (const run of (0, subagent_registry_read_js_1.listSubagentRunsForController)(params.parentChildSessionKey)) {
        const childKey = run.childSessionKey?.trim();
        if (!childKey) {
            continue;
        }
        const latest = (0, subagent_registry_read_js_1.getLatestSubagentRunByChildSessionKey)(childKey);
        const latestControllerSessionKey = latest?.controllerSessionKey?.trim() || latest?.requesterSessionKey?.trim();
        if (!latest ||
            latest.runId !== run.runId ||
            latestControllerSessionKey !== params.parentChildSessionKey) {
            continue;
        }
        const existing = childRunsBySessionKey.get(childKey);
        if (!existing || run.createdAt >= existing.createdAt) {
            childRunsBySessionKey.set(childKey, run);
        }
    }
    const childRuns = Array.from(childRunsBySessionKey.values());
    const seenChildSessionKeys = params.seenChildSessionKeys ?? new Set();
    let killed = 0;
    const labels = [];
    for (const run of childRuns) {
        const childKey = run.childSessionKey?.trim();
        if (!childKey || seenChildSessionKeys.has(childKey)) {
            continue;
        }
        seenChildSessionKeys.add(childKey);
        if (!run.endedAt) {
            const stopResult = await killSubagentRun({
                cfg: params.cfg,
                entry: run,
                cache: params.cache,
            });
            if (stopResult.killed) {
                killed += 1;
                labels.push((0, subagents_utils_js_1.resolveSubagentLabel)(run));
            }
        }
        const cascade = await cascadeKillChildren({
            cfg: params.cfg,
            parentChildSessionKey: childKey,
            cache: params.cache,
            seenChildSessionKeys,
        });
        killed += cascade.killed;
        labels.push(...cascade.labels);
    }
    return { killed, labels };
}
async function killAllControlledSubagentRuns(params) {
    if (params.controller.controlScope !== "children") {
        return {
            status: "forbidden",
            error: "Leaf subagents cannot control other sessions.",
            killed: 0,
            labels: [],
        };
    }
    const cache = new Map();
    const seenChildSessionKeys = new Set();
    const killedLabels = [];
    let killed = 0;
    for (const entry of params.runs) {
        const childKey = entry.childSessionKey?.trim();
        if (!childKey || seenChildSessionKeys.has(childKey)) {
            continue;
        }
        const currentEntry = (0, subagent_registry_read_js_1.getLatestSubagentRunByChildSessionKey)(childKey);
        if (!currentEntry || currentEntry.runId !== entry.runId) {
            continue;
        }
        seenChildSessionKeys.add(childKey);
        if (!currentEntry.endedAt) {
            const stopResult = await killSubagentRun({ cfg: params.cfg, entry: currentEntry, cache });
            if (stopResult.killed) {
                killed += 1;
                killedLabels.push((0, subagents_utils_js_1.resolveSubagentLabel)(currentEntry));
            }
        }
        const cascade = await cascadeKillChildren({
            cfg: params.cfg,
            parentChildSessionKey: childKey,
            cache,
            seenChildSessionKeys,
        });
        killed += cascade.killed;
        killedLabels.push(...cascade.labels);
    }
    return { status: "ok", killed, labels: killedLabels };
}
async function killControlledSubagentRun(params) {
    const ownershipError = ensureControllerOwnsRun({
        controller: params.controller,
        entry: params.entry,
    });
    if (ownershipError) {
        return {
            status: "forbidden",
            runId: params.entry.runId,
            sessionKey: params.entry.childSessionKey,
            error: ownershipError,
        };
    }
    if (params.controller.controlScope !== "children") {
        return {
            status: "forbidden",
            runId: params.entry.runId,
            sessionKey: params.entry.childSessionKey,
            error: "Leaf subagents cannot control other sessions.",
        };
    }
    const currentEntry = (0, subagent_registry_read_js_1.getLatestSubagentRunByChildSessionKey)(params.entry.childSessionKey);
    if (!currentEntry || currentEntry.runId !== params.entry.runId) {
        return {
            status: "done",
            runId: params.entry.runId,
            sessionKey: params.entry.childSessionKey,
            label: (0, subagents_utils_js_1.resolveSubagentLabel)(params.entry),
            text: `${(0, subagents_utils_js_1.resolveSubagentLabel)(params.entry)} is already finished.`,
        };
    }
    const killCache = new Map();
    const stopResult = await killSubagentRun({
        cfg: params.cfg,
        entry: currentEntry,
        cache: killCache,
    });
    const seenChildSessionKeys = new Set();
    const targetChildKey = params.entry.childSessionKey?.trim();
    if (targetChildKey) {
        seenChildSessionKeys.add(targetChildKey);
    }
    const cascade = await cascadeKillChildren({
        cfg: params.cfg,
        parentChildSessionKey: params.entry.childSessionKey,
        cache: killCache,
        seenChildSessionKeys,
    });
    if (!stopResult.killed && cascade.killed === 0) {
        return {
            status: "done",
            runId: params.entry.runId,
            sessionKey: params.entry.childSessionKey,
            label: (0, subagents_utils_js_1.resolveSubagentLabel)(params.entry),
            text: `${(0, subagents_utils_js_1.resolveSubagentLabel)(params.entry)} is already finished.`,
        };
    }
    const cascadeText = cascade.killed > 0 ? ` (+ ${cascade.killed} descendant${cascade.killed === 1 ? "" : "s"})` : "";
    return {
        status: "ok",
        runId: params.entry.runId,
        sessionKey: params.entry.childSessionKey,
        label: (0, subagents_utils_js_1.resolveSubagentLabel)(params.entry),
        cascadeKilled: cascade.killed,
        cascadeLabels: cascade.killed > 0 ? cascade.labels : undefined,
        text: stopResult.killed
            ? `killed ${(0, subagents_utils_js_1.resolveSubagentLabel)(params.entry)}${cascadeText}.`
            : `killed ${cascade.killed} descendant${cascade.killed === 1 ? "" : "s"} of ${(0, subagents_utils_js_1.resolveSubagentLabel)(params.entry)}.`,
    };
}
async function killSubagentRunAdmin(params) {
    const targetSessionKey = params.sessionKey.trim();
    if (!targetSessionKey) {
        return { found: false, killed: false };
    }
    const entry = (0, subagent_registry_read_js_1.getLatestSubagentRunByChildSessionKey)(targetSessionKey);
    if (!entry) {
        return { found: false, killed: false };
    }
    const killCache = new Map();
    const stopResult = await killSubagentRun({
        cfg: params.cfg,
        entry,
        cache: killCache,
    });
    const seenChildSessionKeys = new Set([targetSessionKey]);
    const cascade = await cascadeKillChildren({
        cfg: params.cfg,
        parentChildSessionKey: targetSessionKey,
        cache: killCache,
        seenChildSessionKeys,
    });
    return {
        found: true,
        killed: stopResult.killed || cascade.killed > 0,
        runId: entry.runId,
        sessionKey: entry.childSessionKey,
        cascadeKilled: cascade.killed,
        cascadeLabels: cascade.killed > 0 ? cascade.labels : undefined,
    };
}
async function steerControlledSubagentRun(params) {
    const ownershipError = ensureControllerOwnsRun({
        controller: params.controller,
        entry: params.entry,
    });
    if (ownershipError) {
        return {
            status: "forbidden",
            runId: params.entry.runId,
            sessionKey: params.entry.childSessionKey,
            error: ownershipError,
        };
    }
    if (params.controller.controlScope !== "children") {
        return {
            status: "forbidden",
            runId: params.entry.runId,
            sessionKey: params.entry.childSessionKey,
            error: "Leaf subagents cannot control other sessions.",
        };
    }
    const targetHasPendingDescendants = (0, subagent_registry_js_1.countPendingDescendantRuns)(params.entry.childSessionKey) > 0;
    if (params.entry.endedAt && !targetHasPendingDescendants) {
        return {
            status: "done",
            runId: params.entry.runId,
            sessionKey: params.entry.childSessionKey,
            text: `${(0, subagents_utils_js_1.resolveSubagentLabel)(params.entry)} is already finished.`,
        };
    }
    if (params.controller.callerSessionKey === params.entry.childSessionKey) {
        return {
            status: "forbidden",
            runId: params.entry.runId,
            sessionKey: params.entry.childSessionKey,
            error: "Subagents cannot steer themselves.",
        };
    }
    const currentEntry = (0, subagent_registry_read_js_1.getLatestSubagentRunByChildSessionKey)(params.entry.childSessionKey);
    const currentHasPendingDescendants = currentEntry && (0, subagent_registry_js_1.countPendingDescendantRuns)(currentEntry.childSessionKey) > 0;
    if (!currentEntry ||
        currentEntry.runId !== params.entry.runId ||
        (currentEntry.endedAt && !currentHasPendingDescendants)) {
        return {
            status: "done",
            runId: params.entry.runId,
            sessionKey: params.entry.childSessionKey,
            text: `${(0, subagents_utils_js_1.resolveSubagentLabel)(params.entry)} is already finished.`,
        };
    }
    const rateKey = `${params.controller.callerSessionKey}:${params.entry.childSessionKey}`;
    if (process.env.VITEST !== "true") {
        const now = Date.now();
        const lastSentAt = steerRateLimit.get(rateKey) ?? 0;
        if (now - lastSentAt < exports.STEER_RATE_LIMIT_MS) {
            return {
                status: "rate_limited",
                runId: params.entry.runId,
                sessionKey: params.entry.childSessionKey,
                error: "Steer rate limit exceeded. Wait a moment before sending another steer.",
            };
        }
        steerRateLimit.set(rateKey, now);
    }
    (0, subagent_registry_js_1.markSubagentRunForSteerRestart)(params.entry.runId);
    const targetSession = (0, subagent_list_js_1.resolveSessionEntryForKey)({
        cfg: params.cfg,
        key: params.entry.childSessionKey,
        cache: new Map(),
    });
    const sessionId = typeof targetSession.entry?.sessionId === "string" && targetSession.entry.sessionId.trim()
        ? targetSession.entry.sessionId.trim()
        : undefined;
    if (sessionId) {
        (0, runs_js_1.abortEmbeddedPiRun)(sessionId);
    }
    const cleared = (0, queue_js_1.clearSessionQueues)([params.entry.childSessionKey, sessionId]);
    if (cleared.followupCleared > 0 || cleared.laneCleared > 0) {
        (0, globals_js_1.logVerbose)(`subagents control steer: cleared followups=${cleared.followupCleared} lane=${cleared.laneCleared} keys=${cleared.keys.join(",")}`);
    }
    try {
        await subagentControlDeps.callGateway({
            method: "agent.wait",
            params: {
                runId: params.entry.runId,
                timeoutMs: exports.STEER_ABORT_SETTLE_TIMEOUT_MS,
            },
            timeoutMs: exports.STEER_ABORT_SETTLE_TIMEOUT_MS + 2000,
        });
    }
    catch {
        // Continue even if wait fails; steer should still be attempted.
    }
    const idempotencyKey = node_crypto_1.default.randomUUID();
    let runId = idempotencyKey;
    try {
        const response = await subagentControlDeps.callGateway({
            method: "agent",
            params: {
                message: params.message,
                sessionKey: params.entry.childSessionKey,
                sessionId,
                idempotencyKey,
                deliver: false,
                channel: message_channel_js_1.INTERNAL_MESSAGE_CHANNEL,
                lane: lanes_js_1.AGENT_LANE_SUBAGENT,
                timeout: 0,
            },
            timeoutMs: 10000,
        });
        if (typeof response?.runId === "string" && response.runId) {
            runId = response.runId;
        }
    }
    catch (err) {
        (0, subagent_registry_js_1.clearSubagentRunSteerRestart)(params.entry.runId);
        const error = (0, errors_js_1.formatErrorMessage)(err);
        return {
            status: "error",
            runId,
            sessionKey: params.entry.childSessionKey,
            sessionId,
            error,
        };
    }
    const replaced = (0, subagent_registry_js_1.replaceSubagentRunAfterSteer)({
        previousRunId: params.entry.runId,
        nextRunId: runId,
        fallback: params.entry,
        runTimeoutSeconds: params.entry.runTimeoutSeconds ?? 0,
    });
    if (!replaced) {
        (0, subagent_registry_js_1.clearSubagentRunSteerRestart)(params.entry.runId);
        return {
            status: "error",
            runId,
            sessionKey: params.entry.childSessionKey,
            sessionId,
            error: "failed to replace steered subagent run",
        };
    }
    return {
        status: "accepted",
        runId,
        sessionKey: params.entry.childSessionKey,
        sessionId,
        mode: "restart",
        label: (0, subagents_utils_js_1.resolveSubagentLabel)(params.entry),
        text: `steered ${(0, subagents_utils_js_1.resolveSubagentLabel)(params.entry)}.`,
    };
}
async function sendControlledSubagentMessage(params) {
    const ownershipError = ensureControllerOwnsRun({
        controller: params.controller,
        entry: params.entry,
    });
    if (ownershipError) {
        return { status: "forbidden", error: ownershipError };
    }
    if (params.controller.controlScope !== "children") {
        return {
            status: "forbidden",
            error: "Leaf subagents cannot control other sessions.",
        };
    }
    const currentEntry = (0, subagent_registry_read_js_1.getLatestSubagentRunByChildSessionKey)(params.entry.childSessionKey);
    if (!currentEntry || currentEntry.runId !== params.entry.runId) {
        return {
            status: "done",
            runId: params.entry.runId,
            text: `${(0, subagents_utils_js_1.resolveSubagentLabel)(params.entry)} is already finished.`,
        };
    }
    const targetSessionKey = params.entry.childSessionKey;
    const parsed = (0, session_key_js_1.parseAgentSessionKey)(targetSessionKey);
    const storePath = (0, sessions_js_1.resolveStorePath)(params.cfg.session?.store, { agentId: parsed?.agentId });
    const store = (0, sessions_js_1.loadSessionStore)(storePath);
    const targetSessionEntry = store[targetSessionKey];
    const targetSessionId = typeof targetSessionEntry?.sessionId === "string" && targetSessionEntry.sessionId.trim()
        ? targetSessionEntry.sessionId.trim()
        : undefined;
    const idempotencyKey = node_crypto_1.default.randomUUID();
    let runId = idempotencyKey;
    try {
        const baselineReply = await (0, run_wait_js_1.readLatestAssistantReplySnapshot)({
            sessionKey: targetSessionKey,
            limit: SUBAGENT_REPLY_HISTORY_LIMIT,
            callGateway: subagentControlDeps.callGateway,
        });
        const response = await subagentControlDeps.callGateway({
            method: "agent",
            params: {
                message: params.message,
                sessionKey: targetSessionKey,
                sessionId: targetSessionId,
                idempotencyKey,
                deliver: false,
                channel: message_channel_js_1.INTERNAL_MESSAGE_CHANNEL,
                lane: lanes_js_1.AGENT_LANE_SUBAGENT,
                timeout: 0,
            },
            timeoutMs: 10000,
        });
        const responseRunId = typeof response?.runId === "string" ? response.runId : undefined;
        if (responseRunId) {
            runId = responseRunId;
        }
        const result = await (0, run_wait_js_1.waitForAgentRunAndReadUpdatedAssistantReply)({
            runId,
            sessionKey: targetSessionKey,
            timeoutMs: 30000,
            limit: SUBAGENT_REPLY_HISTORY_LIMIT,
            baseline: baselineReply,
            callGateway: subagentControlDeps.callGateway,
        });
        if (result.status === "timeout") {
            return { status: "timeout", runId };
        }
        if (result.status === "error") {
            return {
                status: "error",
                runId,
                error: result.error ?? "unknown error",
            };
        }
        return { status: "ok", runId, replyText: result.replyText };
    }
    catch (err) {
        const error = (0, errors_js_1.formatErrorMessage)(err);
        return { status: "error", runId, error };
    }
}
function resolveControlledSubagentTarget(runs, token, options) {
    return (0, subagents_utils_js_1.resolveSubagentTargetFromRuns)({
        runs,
        token,
        recentWindowMinutes: options?.recentMinutes ?? exports.DEFAULT_RECENT_MINUTES,
        label: (entry) => (0, subagents_utils_js_1.resolveSubagentLabel)(entry),
        isActive: options?.isActive,
        errors: {
            missingTarget: "Missing subagent target.",
            invalidIndex: (value) => `Invalid subagent index: ${value}`,
            unknownSession: (value) => `Unknown subagent session: ${value}`,
            ambiguousLabel: (value) => `Ambiguous subagent label: ${value}`,
            ambiguousLabelPrefix: (value) => `Ambiguous subagent label prefix: ${value}`,
            ambiguousRunIdPrefix: (value) => `Ambiguous subagent run id prefix: ${value}`,
            unknownTarget: (value) => `Unknown subagent target: ${value}`,
        },
    });
}
exports.__testing = {
    setDepsForTest(overrides) {
        subagentControlDeps = overrides
            ? {
                ...defaultSubagentControlDeps,
                ...overrides,
            }
            : defaultSubagentControlDeps;
    },
};
