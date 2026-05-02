"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.isCronSystemEvent = exports.resolveHeartbeatSummaryForAgent = exports.resolveHeartbeatIntervalMs = exports.isHeartbeatEnabledForAgent = exports.setHeartbeatsEnabled = exports.areHeartbeatsEnabled = void 0;
exports.resolveHeartbeatPrompt = resolveHeartbeatPrompt;
exports.runHeartbeatOnce = runHeartbeatOnce;
exports.startHeartbeatRunner = startHeartbeatRunner;
const node_crypto_1 = require("node:crypto");
const promises_1 = __importDefault(require("node:fs/promises"));
const node_path_1 = __importDefault(require("node:path"));
const reply_payload_1 = require("openclaw/plugin-sdk/reply-payload");
const agent_scope_js_1 = require("../agents/agent-scope.js");
const current_time_js_1 = require("../agents/current-time.js");
const identity_js_1 = require("../agents/identity.js");
const pi_embedded_runner_js_1 = require("../agents/pi-embedded-runner.js");
const workspace_js_1 = require("../agents/workspace.js");
const heartbeat_reply_payload_js_1 = require("../auto-reply/heartbeat-reply-payload.js");
const heartbeat_js_1 = require("../auto-reply/heartbeat.js");
const tokens_js_1 = require("../auto-reply/tokens.js");
const index_js_1 = require("../channels/plugins/index.js");
const config_js_1 = require("../config/config.js");
const main_session_js_1 = require("../config/sessions/main-session.js");
const paths_js_1 = require("../config/sessions/paths.js");
const store_load_js_1 = require("../config/sessions/store-load.js");
const store_js_1 = require("../config/sessions/store.js");
const session_js_1 = require("../cron/isolated-agent/session.js");
const subsystem_js_1 = require("../logging/subsystem.js");
const command_queue_js_1 = require("../process/command-queue.js");
const session_key_js_1 = require("../routing/session-key.js");
const runtime_js_1 = require("../runtime.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const utils_js_1 = require("../utils.js");
const device_identity_js_1 = require("./device-identity.js");
const errors_js_1 = require("./errors.js");
const heartbeat_active_hours_js_1 = require("./heartbeat-active-hours.js");
const heartbeat_events_filter_js_1 = require("./heartbeat-events-filter.js");
Object.defineProperty(exports, "isCronSystemEvent", { enumerable: true, get: function () { return heartbeat_events_filter_js_1.isCronSystemEvent; } });
const heartbeat_events_js_1 = require("./heartbeat-events.js");
const heartbeat_reason_js_1 = require("./heartbeat-reason.js");
const heartbeat_schedule_js_1 = require("./heartbeat-schedule.js");
const heartbeat_summary_js_1 = require("./heartbeat-summary.js");
const heartbeat_visibility_js_1 = require("./heartbeat-visibility.js");
const heartbeat_wake_js_1 = require("./heartbeat-wake.js");
Object.defineProperty(exports, "areHeartbeatsEnabled", { enumerable: true, get: function () { return heartbeat_wake_js_1.areHeartbeatsEnabled; } });
Object.defineProperty(exports, "setHeartbeatsEnabled", { enumerable: true, get: function () { return heartbeat_wake_js_1.setHeartbeatsEnabled; } });
const deliver_js_1 = require("./outbound/deliver.js");
const session_context_js_1 = require("./outbound/session-context.js");
const targets_js_1 = require("./outbound/targets.js");
const system_events_js_1 = require("./system-events.js");
const log = (0, subsystem_js_1.createSubsystemLogger)("gateway/heartbeat");
let heartbeatRunnerRuntimePromise = null;
function loadHeartbeatRunnerRuntime() {
    heartbeatRunnerRuntimePromise ?? (heartbeatRunnerRuntimePromise = Promise.resolve().then(() => __importStar(require("./heartbeat-runner.runtime.js"))));
    return heartbeatRunnerRuntimePromise;
}
var heartbeat_summary_js_2 = require("./heartbeat-summary.js");
Object.defineProperty(exports, "isHeartbeatEnabledForAgent", { enumerable: true, get: function () { return heartbeat_summary_js_2.isHeartbeatEnabledForAgent; } });
Object.defineProperty(exports, "resolveHeartbeatIntervalMs", { enumerable: true, get: function () { return heartbeat_summary_js_2.resolveHeartbeatIntervalMs; } });
Object.defineProperty(exports, "resolveHeartbeatSummaryForAgent", { enumerable: true, get: function () { return heartbeat_summary_js_2.resolveHeartbeatSummaryForAgent; } });
function resolveHeartbeatSchedulerSeed(explicitSeed) {
    const normalized = (0, string_coerce_js_1.normalizeOptionalString)(explicitSeed);
    if (normalized) {
        return normalized;
    }
    try {
        return (0, device_identity_js_1.loadOrCreateDeviceIdentity)().deviceId;
    }
    catch {
        return (0, node_crypto_1.createHash)("sha256")
            .update(process.env.HOME ?? "")
            .update("\0")
            .update(process.cwd())
            .digest("hex");
    }
}
function hasExplicitHeartbeatAgents(cfg) {
    const list = cfg.agents?.list ?? [];
    return list.some((entry) => Boolean(entry?.heartbeat));
}
function resolveHeartbeatConfig(cfg, agentId) {
    const defaults = cfg.agents?.defaults?.heartbeat;
    if (!agentId) {
        return defaults;
    }
    const overrides = (0, agent_scope_js_1.resolveAgentConfig)(cfg, agentId)?.heartbeat;
    if (!defaults && !overrides) {
        return overrides;
    }
    return { ...defaults, ...overrides };
}
function resolveHeartbeatAgents(cfg) {
    const list = cfg.agents?.list ?? [];
    if (hasExplicitHeartbeatAgents(cfg)) {
        return list
            .filter((entry) => entry?.heartbeat)
            .map((entry) => {
            const id = (0, session_key_js_1.normalizeAgentId)(entry.id);
            return { agentId: id, heartbeat: resolveHeartbeatConfig(cfg, id) };
        })
            .filter((entry) => entry.agentId);
    }
    const fallbackId = (0, agent_scope_js_1.resolveDefaultAgentId)(cfg);
    return [{ agentId: fallbackId, heartbeat: resolveHeartbeatConfig(cfg, fallbackId) }];
}
function resolveHeartbeatPrompt(cfg, heartbeat) {
    return (0, heartbeat_js_1.resolveHeartbeatPrompt)(heartbeat?.prompt ?? cfg.agents?.defaults?.heartbeat?.prompt);
}
function resolveHeartbeatAckMaxChars(cfg, heartbeat) {
    return Math.max(0, heartbeat?.ackMaxChars ??
        cfg.agents?.defaults?.heartbeat?.ackMaxChars ??
        heartbeat_js_1.DEFAULT_HEARTBEAT_ACK_MAX_CHARS);
}
function resolveHeartbeatSession(cfg, agentId, heartbeat, forcedSessionKey) {
    const sessionCfg = cfg.session;
    const scope = sessionCfg?.scope ?? "per-sender";
    const resolvedAgentId = (0, session_key_js_1.normalizeAgentId)(agentId ?? (0, agent_scope_js_1.resolveDefaultAgentId)(cfg));
    const mainSessionKey = scope === "global" ? "global" : (0, main_session_js_1.resolveAgentMainSessionKey)({ cfg, agentId: resolvedAgentId });
    const storeAgentId = scope === "global" ? (0, agent_scope_js_1.resolveDefaultAgentId)(cfg) : resolvedAgentId;
    const storePath = (0, paths_js_1.resolveStorePath)(sessionCfg?.store, {
        agentId: storeAgentId,
    });
    const store = (0, store_load_js_1.loadSessionStore)(storePath);
    const mainEntry = store[mainSessionKey];
    if (scope === "global") {
        return {
            sessionKey: mainSessionKey,
            storePath,
            store,
            entry: mainEntry,
            suppressOriginatingContext: false,
        };
    }
    // Guard: never route heartbeats to subagent sessions, regardless of entry path.
    const forced = forcedSessionKey?.trim();
    if (forced && (0, session_key_js_1.isSubagentSessionKey)(forced)) {
        return {
            sessionKey: mainSessionKey,
            storePath,
            store,
            entry: mainEntry,
            suppressOriginatingContext: true,
        };
    }
    if (forced && !(0, session_key_js_1.isSubagentSessionKey)(forced)) {
        const forcedCandidate = (0, session_key_js_1.toAgentStoreSessionKey)({
            agentId: resolvedAgentId,
            requestKey: forced,
            mainKey: cfg.session?.mainKey,
        });
        if (!(0, session_key_js_1.isSubagentSessionKey)(forcedCandidate)) {
            const forcedCanonical = (0, main_session_js_1.canonicalizeMainSessionAlias)({
                cfg,
                agentId: resolvedAgentId,
                sessionKey: forcedCandidate,
            });
            if (forcedCanonical !== "global" && !(0, session_key_js_1.isSubagentSessionKey)(forcedCanonical)) {
                const sessionAgentId = (0, session_key_js_1.resolveAgentIdFromSessionKey)(forcedCanonical);
                if (sessionAgentId === (0, session_key_js_1.normalizeAgentId)(resolvedAgentId)) {
                    return {
                        sessionKey: forcedCanonical,
                        storePath,
                        store,
                        entry: store[forcedCanonical],
                        suppressOriginatingContext: false,
                    };
                }
            }
        }
    }
    const trimmed = heartbeat?.session?.trim() ?? "";
    if (!trimmed || (0, session_key_js_1.isSubagentSessionKey)(trimmed)) {
        return {
            sessionKey: mainSessionKey,
            storePath,
            store,
            entry: mainEntry,
            suppressOriginatingContext: false,
        };
    }
    const normalized = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(trimmed);
    if (normalized === "main" || normalized === "global") {
        return {
            sessionKey: mainSessionKey,
            storePath,
            store,
            entry: mainEntry,
            suppressOriginatingContext: false,
        };
    }
    const candidate = (0, session_key_js_1.toAgentStoreSessionKey)({
        agentId: resolvedAgentId,
        requestKey: trimmed,
        mainKey: cfg.session?.mainKey,
    });
    if ((0, session_key_js_1.isSubagentSessionKey)(candidate)) {
        return {
            sessionKey: mainSessionKey,
            storePath,
            store,
            entry: mainEntry,
            suppressOriginatingContext: false,
        };
    }
    const canonical = (0, main_session_js_1.canonicalizeMainSessionAlias)({
        cfg,
        agentId: resolvedAgentId,
        sessionKey: candidate,
    });
    if (canonical !== "global" && !(0, session_key_js_1.isSubagentSessionKey)(canonical)) {
        const sessionAgentId = (0, session_key_js_1.resolveAgentIdFromSessionKey)(canonical);
        if (sessionAgentId === (0, session_key_js_1.normalizeAgentId)(resolvedAgentId)) {
            return {
                sessionKey: canonical,
                storePath,
                store,
                entry: store[canonical],
                suppressOriginatingContext: false,
            };
        }
    }
    return {
        sessionKey: mainSessionKey,
        storePath,
        store,
        entry: mainEntry,
        suppressOriginatingContext: false,
    };
}
function resolveIsolatedHeartbeatSessionKey(params) {
    const storedBaseSessionKey = params.sessionEntry?.heartbeatIsolatedBaseSessionKey?.trim();
    if (storedBaseSessionKey) {
        const suffix = params.sessionKey.slice(storedBaseSessionKey.length);
        if (params.sessionKey.startsWith(storedBaseSessionKey) &&
            suffix.length > 0 &&
            /^(:heartbeat)+$/.test(suffix)) {
            return {
                isolatedSessionKey: `${storedBaseSessionKey}:heartbeat`,
                isolatedBaseSessionKey: storedBaseSessionKey,
            };
        }
    }
    // Collapse repeated `:heartbeat` suffixes introduced by wake-triggered re-entry.
    // The guard on configuredSessionKey ensures we do not strip a legitimate single
    // `:heartbeat` suffix that is part of the user-configured base key itself
    // (e.g. heartbeat.session: "alerts:heartbeat"). When the configured key already
    // ends with `:heartbeat`, a forced wake passes `configuredKey:heartbeat` which
    // must be treated as a new base rather than an existing isolated key.
    const configuredSuffix = params.sessionKey.slice(params.configuredSessionKey.length);
    if (params.sessionKey.startsWith(params.configuredSessionKey) &&
        /^(:heartbeat)+$/.test(configuredSuffix) &&
        !params.configuredSessionKey.endsWith(":heartbeat")) {
        return {
            isolatedSessionKey: `${params.configuredSessionKey}:heartbeat`,
            isolatedBaseSessionKey: params.configuredSessionKey,
        };
    }
    return {
        isolatedSessionKey: `${params.sessionKey}:heartbeat`,
        isolatedBaseSessionKey: params.sessionKey,
    };
}
function resolveStaleHeartbeatIsolatedSessionKey(params) {
    if (params.sessionKey === params.isolatedSessionKey) {
        return undefined;
    }
    const suffix = params.sessionKey.slice(params.isolatedBaseSessionKey.length);
    if (params.sessionKey.startsWith(params.isolatedBaseSessionKey) &&
        suffix.length > 0 &&
        /^(:heartbeat)+$/.test(suffix)) {
        return params.sessionKey;
    }
    return undefined;
}
function resolveHeartbeatReasoningPayloads(replyResult) {
    const payloads = Array.isArray(replyResult) ? replyResult : replyResult ? [replyResult] : [];
    return payloads.filter((payload) => {
        const text = typeof payload.text === "string" ? payload.text : "";
        return text.trimStart().startsWith("Reasoning:");
    });
}
async function restoreHeartbeatUpdatedAt(params) {
    const { storePath, sessionKey, updatedAt } = params;
    if (typeof updatedAt !== "number") {
        return;
    }
    const store = (0, store_load_js_1.loadSessionStore)(storePath);
    const entry = store[sessionKey];
    if (!entry) {
        return;
    }
    const nextUpdatedAt = Math.max(entry.updatedAt ?? 0, updatedAt);
    if (entry.updatedAt === nextUpdatedAt) {
        return;
    }
    await (0, store_js_1.updateSessionStore)(storePath, (nextStore) => {
        const nextEntry = nextStore[sessionKey] ?? entry;
        if (!nextEntry) {
            return;
        }
        const resolvedUpdatedAt = Math.max(nextEntry.updatedAt ?? 0, updatedAt);
        if (nextEntry.updatedAt === resolvedUpdatedAt) {
            return;
        }
        nextStore[sessionKey] = { ...nextEntry, updatedAt: resolvedUpdatedAt };
    });
}
function stripLeadingHeartbeatResponsePrefix(text, responsePrefix) {
    const normalizedPrefix = responsePrefix?.trim();
    if (!normalizedPrefix) {
        return text;
    }
    // Require a boundary after the configured prefix so short prefixes like "Hi"
    // do not strip the beginning of normal words like "History".
    const prefixPattern = new RegExp(`^${(0, utils_js_1.escapeRegExp)(normalizedPrefix)}(?=$|\\s|[\\p{P}\\p{S}])\\s*`, "iu");
    return text.replace(prefixPattern, "");
}
function normalizeHeartbeatReply(payload, responsePrefix, ackMaxChars) {
    const rawText = typeof payload.text === "string" ? payload.text : "";
    const textForStrip = stripLeadingHeartbeatResponsePrefix(rawText, responsePrefix);
    const stripped = (0, heartbeat_js_1.stripHeartbeatToken)(textForStrip, {
        mode: "heartbeat",
        maxAckChars: ackMaxChars,
    });
    const hasMedia = (0, reply_payload_1.resolveSendableOutboundReplyParts)(payload).hasMedia;
    if (stripped.shouldSkip && !hasMedia) {
        return {
            shouldSkip: true,
            text: "",
            hasMedia,
        };
    }
    let finalText = stripped.text;
    if (responsePrefix && finalText && !finalText.startsWith(responsePrefix)) {
        finalText = `${responsePrefix} ${finalText}`;
    }
    return { shouldSkip: false, text: finalText, hasMedia };
}
function resolveHeartbeatReasonFlags(reason) {
    const reasonKind = (0, heartbeat_reason_js_1.resolveHeartbeatReasonKind)(reason);
    return {
        isExecEventReason: reasonKind === "exec-event",
        isCronEventReason: reasonKind === "cron",
        isWakeReason: reasonKind === "wake" || reasonKind === "hook",
    };
}
async function resolveHeartbeatPreflight(params) {
    const reasonFlags = resolveHeartbeatReasonFlags(params.reason);
    const session = resolveHeartbeatSession(params.cfg, params.agentId, params.heartbeat, params.forcedSessionKey);
    const pendingEventEntries = (0, system_events_js_1.peekSystemEventEntries)(session.sessionKey);
    const turnSourceDeliveryContext = (0, system_events_js_1.resolveSystemEventDeliveryContext)(pendingEventEntries);
    const hasTaggedCronEvents = pendingEventEntries.some((event) => event.contextKey?.startsWith("cron:"));
    // Wake-triggered runs should only inspect pending events when preflight peeks
    // the same queue that the run itself will execute/drain.
    const shouldInspectWakePendingEvents = (() => {
        if (!reasonFlags.isWakeReason) {
            return false;
        }
        if (params.heartbeat?.isolatedSession !== true) {
            return true;
        }
        const configuredSession = resolveHeartbeatSession(params.cfg, params.agentId, params.heartbeat);
        const { isolatedSessionKey } = resolveIsolatedHeartbeatSessionKey({
            sessionKey: session.sessionKey,
            configuredSessionKey: configuredSession.sessionKey,
            sessionEntry: session.entry,
        });
        return isolatedSessionKey === session.sessionKey;
    })();
    const shouldInspectPendingEvents = reasonFlags.isExecEventReason ||
        reasonFlags.isCronEventReason ||
        shouldInspectWakePendingEvents ||
        hasTaggedCronEvents;
    const shouldBypassFileGates = reasonFlags.isExecEventReason ||
        reasonFlags.isCronEventReason ||
        reasonFlags.isWakeReason ||
        hasTaggedCronEvents;
    const basePreflight = {
        ...reasonFlags,
        session,
        pendingEventEntries,
        turnSourceDeliveryContext,
        hasTaggedCronEvents,
        shouldInspectPendingEvents,
    };
    if (shouldBypassFileGates) {
        return basePreflight;
    }
    const workspaceDir = (0, agent_scope_js_1.resolveAgentWorkspaceDir)(params.cfg, params.agentId);
    const heartbeatFilePath = node_path_1.default.join(workspaceDir, workspace_js_1.DEFAULT_HEARTBEAT_FILENAME);
    let heartbeatFileContent;
    try {
        heartbeatFileContent = await promises_1.default.readFile(heartbeatFilePath, "utf-8");
        const tasks = (0, heartbeat_js_1.parseHeartbeatTasks)(heartbeatFileContent);
        if ((0, heartbeat_js_1.isHeartbeatContentEffectivelyEmpty)(heartbeatFileContent) && tasks.length === 0) {
            return {
                ...basePreflight,
                skipReason: "empty-heartbeat-file",
                tasks: [],
                heartbeatFileContent,
            };
        }
        // Return tasks even if file has other content - backward compatible
        return {
            ...basePreflight,
            tasks,
            heartbeatFileContent,
        };
    }
    catch (err) {
        if ((0, errors_js_1.hasErrnoCode)(err, "ENOENT")) {
            // Missing HEARTBEAT.md is intentional in some setups (for example, when
            // heartbeat instructions live outside the file), so keep the run active.
            // The heartbeat prompt already says "if it exists".
            return basePreflight;
        }
        // For other read errors, proceed with heartbeat as before.
    }
    return basePreflight;
}
function appendHeartbeatWorkspacePathHint(prompt, workspaceDir) {
    if (!/heartbeat\.md/i.test(prompt)) {
        return prompt;
    }
    const heartbeatFilePath = node_path_1.default.join(workspaceDir, workspace_js_1.DEFAULT_HEARTBEAT_FILENAME).replace(/\\/g, "/");
    const hint = `When reading HEARTBEAT.md, use workspace file ${heartbeatFilePath} (exact case). Do not read docs/heartbeat.md.`;
    if (prompt.includes(hint)) {
        return prompt;
    }
    return `${prompt}\n${hint}`;
}
function resolveHeartbeatRunPrompt(params) {
    const pendingEventEntries = params.preflight.pendingEventEntries;
    const pendingEvents = params.preflight.shouldInspectPendingEvents
        ? pendingEventEntries.map((event) => event.text)
        : [];
    const cronEvents = pendingEventEntries
        .filter((event) => (params.preflight.isCronEventReason || event.contextKey?.startsWith("cron:")) &&
        (0, heartbeat_events_filter_js_1.isCronSystemEvent)(event.text))
        .map((event) => event.text);
    const hasExecCompletion = pendingEvents.some(heartbeat_events_filter_js_1.isExecCompletionEvent);
    const hasCronEvents = cronEvents.length > 0;
    // If tasks are defined, build a batched prompt with due tasks
    if (params.preflight.tasks && params.preflight.tasks.length > 0) {
        const tasks = params.preflight.tasks;
        const dueTasks = tasks.filter((task) => (0, heartbeat_js_1.isTaskDue)(params.preflight.session.entry?.heartbeatTaskState?.[task.name], task.interval, params.startedAt));
        if (dueTasks.length > 0) {
            const taskList = dueTasks.map((task) => `- ${task.name}: ${task.prompt}`).join("\n");
            let prompt = `Run the following periodic tasks (only those due based on their intervals):

${taskList}

After completing all due tasks, reply HEARTBEAT_OK.`;
            // Preserve HEARTBEAT.md directives (non-task content)
            if (params.heartbeatFileContent) {
                const directives = params.heartbeatFileContent
                    .replace(/^[\s\S]*?^tasks:[\s\S]*?(?=^[^\s]|^$)/m, "")
                    .trim();
                if (directives) {
                    prompt += `\n\nAdditional context from HEARTBEAT.md:\n${directives}`;
                }
            }
            return { prompt, hasExecCompletion: false, hasCronEvents: false };
        }
        // No tasks due - skip this heartbeat to avoid wasteful API calls
        return { prompt: null, hasExecCompletion: false, hasCronEvents: false };
    }
    // Fallback to original behavior
    const basePrompt = hasExecCompletion
        ? (0, heartbeat_events_filter_js_1.buildExecEventPrompt)({ deliverToUser: params.canRelayToUser })
        : hasCronEvents
            ? (0, heartbeat_events_filter_js_1.buildCronEventPrompt)(cronEvents, { deliverToUser: params.canRelayToUser })
            : resolveHeartbeatPrompt(params.cfg, params.heartbeat);
    const prompt = appendHeartbeatWorkspacePathHint(basePrompt, params.workspaceDir);
    return { prompt, hasExecCompletion, hasCronEvents };
}
async function runHeartbeatOnce(opts) {
    const cfg = opts.cfg ?? (0, config_js_1.loadConfig)();
    const explicitAgentId = typeof opts.agentId === "string" ? opts.agentId.trim() : "";
    const forcedSessionAgentId = explicitAgentId.length > 0 ? undefined : (0, session_key_js_1.parseAgentSessionKey)(opts.sessionKey)?.agentId;
    const agentId = (0, session_key_js_1.normalizeAgentId)(explicitAgentId || forcedSessionAgentId || (0, agent_scope_js_1.resolveDefaultAgentId)(cfg));
    const heartbeat = opts.heartbeat ?? resolveHeartbeatConfig(cfg, agentId);
    if (!(0, heartbeat_wake_js_1.areHeartbeatsEnabled)()) {
        return { status: "skipped", reason: "disabled" };
    }
    if (!(0, heartbeat_summary_js_1.isHeartbeatEnabledForAgent)(cfg, agentId)) {
        return { status: "skipped", reason: "disabled" };
    }
    if (!(0, heartbeat_summary_js_1.resolveHeartbeatIntervalMs)(cfg, undefined, heartbeat)) {
        return { status: "skipped", reason: "disabled" };
    }
    const startedAt = opts.deps?.nowMs?.() ?? Date.now();
    if (!(0, heartbeat_active_hours_js_1.isWithinActiveHours)(cfg, heartbeat, startedAt)) {
        return { status: "skipped", reason: "quiet-hours" };
    }
    const queueSize = (opts.deps?.getQueueSize ?? command_queue_js_1.getQueueSize)("main" /* CommandLane.Main */);
    if (queueSize > 0) {
        return { status: "skipped", reason: "requests-in-flight" };
    }
    // Preflight centralizes trigger classification, event inspection, and HEARTBEAT.md gating.
    const preflight = await resolveHeartbeatPreflight({
        cfg,
        agentId,
        heartbeat,
        forcedSessionKey: opts.sessionKey,
        reason: opts.reason,
    });
    if (preflight.skipReason) {
        (0, heartbeat_events_js_1.emitHeartbeatEvent)({
            status: "skipped",
            reason: preflight.skipReason,
            durationMs: Date.now() - startedAt,
        });
        return { status: "skipped", reason: preflight.skipReason };
    }
    const { entry, sessionKey, storePath, suppressOriginatingContext } = preflight.session;
    // Check the resolved session lane — if it is busy, skip to avoid interrupting
    // an active streaming turn.  The wake-layer retry (heartbeat-wake.ts) will
    // re-schedule this wake automatically.  See #14396 (closed without merge).
    const sessionLaneKey = (0, pi_embedded_runner_js_1.resolveEmbeddedSessionLane)(sessionKey);
    const sessionLaneSize = (opts.deps?.getQueueSize ?? command_queue_js_1.getQueueSize)(sessionLaneKey);
    if (sessionLaneSize > 0) {
        (0, heartbeat_events_js_1.emitHeartbeatEvent)({
            status: "skipped",
            reason: "requests-in-flight",
            durationMs: Date.now() - startedAt,
        });
        return { status: "skipped", reason: "requests-in-flight" };
    }
    const previousUpdatedAt = entry?.updatedAt;
    // When isolatedSession is enabled, create a fresh session via the same
    // pattern as cron sessionTarget: "isolated". This gives the heartbeat
    // a new session ID (empty transcript) each run, avoiding the cost of
    // sending the full conversation history (~100K tokens) to the LLM.
    // Delivery routing still uses the main session entry (lastChannel, lastTo).
    const useIsolatedSession = heartbeat?.isolatedSession === true;
    const delivery = (0, targets_js_1.resolveHeartbeatDeliveryTarget)({
        cfg,
        entry,
        heartbeat,
        // Isolated heartbeat runs drain system events from their dedicated
        // `:heartbeat` session, not from the base session we peek during preflight.
        // Reusing base-session turnSource routing here can pin later isolated runs
        // to stale channels/threads because that base-session event context remains queued.
        turnSource: useIsolatedSession ? undefined : preflight.turnSourceDeliveryContext,
    });
    const heartbeatAccountId = heartbeat?.accountId?.trim();
    if (delivery.reason === "unknown-account") {
        log.warn("heartbeat: unknown accountId", {
            accountId: delivery.accountId ?? heartbeatAccountId ?? null,
            target: heartbeat?.target ?? "none",
        });
    }
    else if (heartbeatAccountId) {
        log.info("heartbeat: using explicit accountId", {
            accountId: delivery.accountId ?? heartbeatAccountId,
            target: heartbeat?.target ?? "none",
            channel: delivery.channel,
        });
    }
    const visibility = delivery.channel !== "none"
        ? (0, heartbeat_visibility_js_1.resolveHeartbeatVisibility)({
            cfg,
            channel: delivery.channel,
            accountId: delivery.accountId,
        })
        : { showOk: false, showAlerts: true, useIndicator: true };
    const { sender } = (0, targets_js_1.resolveHeartbeatSenderContext)({ cfg, entry, delivery });
    const responsePrefix = (0, identity_js_1.resolveEffectiveMessagesConfig)(cfg, agentId, {
        channel: delivery.channel !== "none" ? delivery.channel : undefined,
        accountId: delivery.accountId,
    }).responsePrefix;
    const canRelayToUser = Boolean(delivery.channel !== "none" && delivery.to && visibility.showAlerts);
    const workspaceDir = (0, agent_scope_js_1.resolveAgentWorkspaceDir)(cfg, agentId);
    const { prompt, hasExecCompletion, hasCronEvents } = resolveHeartbeatRunPrompt({
        cfg,
        heartbeat,
        preflight,
        canRelayToUser,
        workspaceDir,
        startedAt,
        heartbeatFileContent: preflight.heartbeatFileContent,
    });
    // If no tasks are due, skip heartbeat entirely
    if (prompt === null) {
        // Wake-triggered events should stay queued when the run short-circuits:
        // no reply turn ran, so there is nothing that actually consumed that wake payload.
        const shouldConsumeInspectedEvents = !preflight.isWakeReason && preflight.shouldInspectPendingEvents;
        if (shouldConsumeInspectedEvents && preflight.pendingEventEntries.length > 0) {
            (0, system_events_js_1.consumeSystemEventEntries)(sessionKey, preflight.pendingEventEntries);
        }
        return { status: "skipped", reason: "no-tasks-due" };
    }
    let runSessionKey = sessionKey;
    if (useIsolatedSession) {
        const configuredSession = resolveHeartbeatSession(cfg, agentId, heartbeat);
        // Collapse only the repeated `:heartbeat` suffixes introduced by wake-triggered
        // re-entry for heartbeat-created isolated sessions. Real session keys that
        // happen to end with `:heartbeat` still get a distinct isolated sibling.
        const { isolatedSessionKey, isolatedBaseSessionKey } = resolveIsolatedHeartbeatSessionKey({
            sessionKey,
            configuredSessionKey: configuredSession.sessionKey,
            sessionEntry: entry,
        });
        const cronSession = (0, session_js_1.resolveCronSession)({
            cfg,
            sessionKey: isolatedSessionKey,
            agentId,
            nowMs: startedAt,
            forceNew: true,
        });
        const staleIsolatedSessionKey = resolveStaleHeartbeatIsolatedSessionKey({
            sessionKey,
            isolatedSessionKey,
            isolatedBaseSessionKey,
        });
        const removedSessionFiles = new Map();
        if (staleIsolatedSessionKey) {
            const staleEntry = cronSession.store[staleIsolatedSessionKey];
            if (staleEntry?.sessionId) {
                removedSessionFiles.set(staleEntry.sessionId, staleEntry.sessionFile);
            }
            delete cronSession.store[staleIsolatedSessionKey];
        }
        cronSession.sessionEntry.heartbeatIsolatedBaseSessionKey = isolatedBaseSessionKey;
        cronSession.store[isolatedSessionKey] = cronSession.sessionEntry;
        await (0, store_js_1.saveSessionStore)(cronSession.storePath, cronSession.store);
        if (removedSessionFiles.size > 0) {
            try {
                const referencedSessionIds = new Set(Object.values(cronSession.store)
                    .map((sessionEntry) => sessionEntry?.sessionId)
                    .filter((sessionId) => Boolean(sessionId)));
                await (0, store_js_1.archiveRemovedSessionTranscripts)({
                    removedSessionFiles,
                    referencedSessionIds,
                    storePath: cronSession.storePath,
                    reason: "deleted",
                    restrictToStoreDir: true,
                });
            }
            catch (err) {
                log.warn("heartbeat: failed to archive stale isolated session transcript", {
                    err: String(err),
                    sessionKey: staleIsolatedSessionKey,
                });
            }
        }
        runSessionKey = isolatedSessionKey;
    }
    const activeSessionPendingEventEntries = runSessionKey === sessionKey
        ? preflight.pendingEventEntries
        : (0, system_events_js_1.peekSystemEventEntries)(runSessionKey);
    const hasUntrustedInspectedEvents = preflight.shouldInspectPendingEvents &&
        preflight.pendingEventEntries.some((event) => event.trusted === false);
    const hasUntrustedActiveSessionEvents = activeSessionPendingEventEntries.some((event) => event.trusted === false);
    const hasUntrustedPendingEvents = hasUntrustedInspectedEvents || hasUntrustedActiveSessionEvents;
    // Update task last run times AFTER successful heartbeat completion
    const updateTaskTimestamps = async () => {
        if (!preflight.tasks || preflight.tasks.length === 0) {
            return;
        }
        const store = (0, store_load_js_1.loadSessionStore)(storePath);
        const current = store[sessionKey];
        // Initialize stub entry on first run when current doesn't exist
        const base = current ?? {
            // Generate valid sessionId - derive from sessionKey without colons
            sessionId: sessionKey.replace(/:/g, "_"),
            updatedAt: startedAt,
            createdAt: startedAt,
            messageCount: 0,
            lastMessageAt: startedAt,
            heartbeatTaskState: {},
        };
        const taskState = { ...base.heartbeatTaskState };
        for (const task of preflight.tasks) {
            if ((0, heartbeat_js_1.isTaskDue)(taskState[task.name], task.interval, startedAt)) {
                taskState[task.name] = startedAt;
            }
        }
        store[sessionKey] = { ...base, heartbeatTaskState: taskState };
        await (0, store_js_1.saveSessionStore)(storePath, store);
    };
    const consumeInspectedSystemEvents = () => {
        if (!preflight.shouldInspectPendingEvents || preflight.pendingEventEntries.length === 0) {
            return;
        }
        (0, system_events_js_1.consumeSystemEventEntries)(sessionKey, preflight.pendingEventEntries);
    };
    const ctx = {
        Body: (0, current_time_js_1.appendCronStyleCurrentTimeLine)(prompt, cfg, startedAt),
        From: sender,
        To: sender,
        OriginatingChannel: !suppressOriginatingContext && delivery.channel !== "none" ? delivery.channel : undefined,
        OriginatingTo: !suppressOriginatingContext ? delivery.to : undefined,
        AccountId: delivery.accountId,
        MessageThreadId: delivery.threadId,
        Provider: hasExecCompletion ? "exec-event" : hasCronEvents ? "cron-event" : "heartbeat",
        SessionKey: runSessionKey,
        ForceSenderIsOwnerFalse: hasExecCompletion || hasUntrustedPendingEvents,
    };
    if (!visibility.showAlerts && !visibility.showOk && !visibility.useIndicator) {
        (0, heartbeat_events_js_1.emitHeartbeatEvent)({
            status: "skipped",
            reason: "alerts-disabled",
            durationMs: Date.now() - startedAt,
            channel: delivery.channel !== "none" ? delivery.channel : undefined,
            accountId: delivery.accountId,
        });
        return { status: "skipped", reason: "alerts-disabled" };
    }
    const heartbeatOkText = responsePrefix ? `${responsePrefix} ${tokens_js_1.HEARTBEAT_TOKEN}` : tokens_js_1.HEARTBEAT_TOKEN;
    const outboundSession = (0, session_context_js_1.buildOutboundSessionContext)({
        cfg,
        agentId,
        sessionKey,
    });
    const canAttemptHeartbeatOk = Boolean(visibility.showOk && delivery.channel !== "none" && delivery.to);
    const maybeSendHeartbeatOk = async () => {
        if (!canAttemptHeartbeatOk || delivery.channel === "none" || !delivery.to) {
            return false;
        }
        const heartbeatPlugin = (0, index_js_1.getChannelPlugin)(delivery.channel);
        if (heartbeatPlugin?.heartbeat?.checkReady) {
            const readiness = await heartbeatPlugin.heartbeat.checkReady({
                cfg,
                accountId: delivery.accountId,
                deps: opts.deps,
            });
            if (!readiness.ok) {
                return false;
            }
        }
        await (0, deliver_js_1.deliverOutboundPayloads)({
            cfg,
            channel: delivery.channel,
            to: delivery.to,
            accountId: delivery.accountId,
            threadId: delivery.threadId,
            payloads: [{ text: heartbeatOkText }],
            session: outboundSession,
            deps: opts.deps,
        });
        return true;
    };
    try {
        const heartbeatModelOverride = (0, string_coerce_js_1.normalizeOptionalString)(heartbeat?.model);
        const suppressToolErrorWarnings = heartbeat?.suppressToolErrorWarnings === true;
        const timeoutOverrideSeconds = typeof heartbeat?.timeoutSeconds === "number" ? heartbeat.timeoutSeconds : undefined;
        const bootstrapContextMode = heartbeat?.lightContext === true ? "lightweight" : undefined;
        const replyOpts = {
            isHeartbeat: true,
            ...(heartbeatModelOverride ? { heartbeatModelOverride } : {}),
            suppressToolErrorWarnings,
            // Heartbeat timeout is a per-run override so user turns keep the global default.
            timeoutOverrideSeconds,
            bootstrapContextMode,
        };
        const getReplyFromConfig = opts.deps?.getReplyFromConfig ?? (await loadHeartbeatRunnerRuntime()).getReplyFromConfig;
        const replyResult = await getReplyFromConfig(ctx, replyOpts, cfg);
        const replyPayload = (0, heartbeat_reply_payload_js_1.resolveHeartbeatReplyPayload)(replyResult);
        const includeReasoning = heartbeat?.includeReasoning === true;
        const reasoningPayloads = includeReasoning
            ? resolveHeartbeatReasoningPayloads(replyResult).filter((payload) => payload !== replyPayload)
            : [];
        if (!replyPayload || !(0, reply_payload_1.hasOutboundReplyContent)(replyPayload)) {
            await restoreHeartbeatUpdatedAt({
                storePath,
                sessionKey,
                updatedAt: previousUpdatedAt,
            });
            const okSent = await maybeSendHeartbeatOk();
            (0, heartbeat_events_js_1.emitHeartbeatEvent)({
                status: "ok-empty",
                reason: opts.reason,
                durationMs: Date.now() - startedAt,
                channel: delivery.channel !== "none" ? delivery.channel : undefined,
                accountId: delivery.accountId,
                silent: !okSent,
                indicatorType: visibility.useIndicator ? (0, heartbeat_events_js_1.resolveIndicatorType)("ok-empty") : undefined,
            });
            await updateTaskTimestamps();
            consumeInspectedSystemEvents();
            return { status: "ran", durationMs: Date.now() - startedAt };
        }
        const ackMaxChars = resolveHeartbeatAckMaxChars(cfg, heartbeat);
        const normalized = normalizeHeartbeatReply(replyPayload, responsePrefix, ackMaxChars);
        // For exec completion events, don't skip even if the response looks like HEARTBEAT_OK.
        // The model should be responding with exec results, not ack tokens.
        // Also, if normalized.text is empty due to token stripping but we have exec completion,
        // fall back to the original reply text.
        const execFallbackText = hasExecCompletion && !normalized.text.trim() && replyPayload.text?.trim()
            ? replyPayload.text.trim()
            : null;
        if (execFallbackText) {
            normalized.text = execFallbackText;
            normalized.shouldSkip = false;
        }
        const shouldSkipMain = normalized.shouldSkip && !normalized.hasMedia && !hasExecCompletion;
        if (shouldSkipMain && reasoningPayloads.length === 0) {
            await restoreHeartbeatUpdatedAt({
                storePath,
                sessionKey,
                updatedAt: previousUpdatedAt,
            });
            const okSent = await maybeSendHeartbeatOk();
            (0, heartbeat_events_js_1.emitHeartbeatEvent)({
                status: "ok-token",
                reason: opts.reason,
                durationMs: Date.now() - startedAt,
                channel: delivery.channel !== "none" ? delivery.channel : undefined,
                accountId: delivery.accountId,
                silent: !okSent,
                indicatorType: visibility.useIndicator ? (0, heartbeat_events_js_1.resolveIndicatorType)("ok-token") : undefined,
            });
            await updateTaskTimestamps();
            consumeInspectedSystemEvents();
            return { status: "ran", durationMs: Date.now() - startedAt };
        }
        const mediaUrls = (0, reply_payload_1.resolveSendableOutboundReplyParts)(replyPayload).mediaUrls;
        // Suppress duplicate heartbeats (same payload) within a short window.
        // This prevents "nagging" when nothing changed but the model repeats the same items.
        const prevHeartbeatText = typeof entry?.lastHeartbeatText === "string" ? entry.lastHeartbeatText : "";
        const prevHeartbeatAt = typeof entry?.lastHeartbeatSentAt === "number" ? entry.lastHeartbeatSentAt : undefined;
        const isDuplicateMain = !shouldSkipMain &&
            !mediaUrls.length &&
            Boolean(prevHeartbeatText.trim()) &&
            normalized.text.trim() === prevHeartbeatText.trim() &&
            typeof prevHeartbeatAt === "number" &&
            startedAt - prevHeartbeatAt < 24 * 60 * 60 * 1000;
        if (isDuplicateMain) {
            await restoreHeartbeatUpdatedAt({
                storePath,
                sessionKey,
                updatedAt: previousUpdatedAt,
            });
            (0, heartbeat_events_js_1.emitHeartbeatEvent)({
                status: "skipped",
                reason: "duplicate",
                preview: normalized.text.slice(0, 200),
                durationMs: Date.now() - startedAt,
                hasMedia: false,
                channel: delivery.channel !== "none" ? delivery.channel : undefined,
                accountId: delivery.accountId,
            });
            await updateTaskTimestamps();
            consumeInspectedSystemEvents();
            return { status: "ran", durationMs: Date.now() - startedAt };
        }
        // Reasoning payloads are text-only; any attachments stay on the main reply.
        const previewText = shouldSkipMain
            ? reasoningPayloads
                .map((payload) => payload.text)
                .filter((text) => Boolean(text?.trim()))
                .join("\n")
            : normalized.text;
        if (delivery.channel === "none" || !delivery.to) {
            (0, heartbeat_events_js_1.emitHeartbeatEvent)({
                status: "skipped",
                reason: delivery.reason ?? "no-target",
                preview: previewText?.slice(0, 200),
                durationMs: Date.now() - startedAt,
                hasMedia: mediaUrls.length > 0,
                accountId: delivery.accountId,
            });
            await updateTaskTimestamps();
            consumeInspectedSystemEvents();
            return { status: "ran", durationMs: Date.now() - startedAt };
        }
        if (!visibility.showAlerts) {
            await updateTaskTimestamps();
            await restoreHeartbeatUpdatedAt({
                storePath,
                sessionKey,
                updatedAt: previousUpdatedAt,
            });
            (0, heartbeat_events_js_1.emitHeartbeatEvent)({
                status: "skipped",
                reason: "alerts-disabled",
                preview: previewText?.slice(0, 200),
                durationMs: Date.now() - startedAt,
                channel: delivery.channel,
                hasMedia: mediaUrls.length > 0,
                accountId: delivery.accountId,
                indicatorType: visibility.useIndicator ? (0, heartbeat_events_js_1.resolveIndicatorType)("sent") : undefined,
            });
            consumeInspectedSystemEvents();
            return { status: "ran", durationMs: Date.now() - startedAt };
        }
        const deliveryAccountId = delivery.accountId;
        const heartbeatPlugin = (0, index_js_1.getChannelPlugin)(delivery.channel);
        if (heartbeatPlugin?.heartbeat?.checkReady) {
            const readiness = await heartbeatPlugin.heartbeat.checkReady({
                cfg,
                accountId: deliveryAccountId,
                deps: opts.deps,
            });
            if (!readiness.ok) {
                (0, heartbeat_events_js_1.emitHeartbeatEvent)({
                    status: "skipped",
                    reason: readiness.reason,
                    preview: previewText?.slice(0, 200),
                    durationMs: Date.now() - startedAt,
                    hasMedia: mediaUrls.length > 0,
                    channel: delivery.channel,
                    accountId: delivery.accountId,
                });
                log.info("heartbeat: channel not ready", {
                    channel: delivery.channel,
                    reason: readiness.reason,
                });
                return { status: "skipped", reason: readiness.reason };
            }
        }
        await (0, deliver_js_1.deliverOutboundPayloads)({
            cfg,
            channel: delivery.channel,
            to: delivery.to,
            accountId: deliveryAccountId,
            session: outboundSession,
            threadId: delivery.threadId,
            payloads: [
                ...reasoningPayloads,
                ...(shouldSkipMain
                    ? []
                    : [
                        {
                            text: normalized.text,
                            mediaUrls,
                        },
                    ]),
            ],
            deps: opts.deps,
        });
        // Record last delivered heartbeat payload for dedupe.
        if (!shouldSkipMain && normalized.text.trim()) {
            const store = (0, store_load_js_1.loadSessionStore)(storePath);
            const current = store[sessionKey];
            if (current) {
                store[sessionKey] = {
                    ...current,
                    lastHeartbeatText: normalized.text,
                    lastHeartbeatSentAt: startedAt,
                };
                await (0, store_js_1.saveSessionStore)(storePath, store);
            }
        }
        (0, heartbeat_events_js_1.emitHeartbeatEvent)({
            status: "sent",
            to: delivery.to,
            preview: previewText?.slice(0, 200),
            durationMs: Date.now() - startedAt,
            hasMedia: mediaUrls.length > 0,
            channel: delivery.channel,
            accountId: delivery.accountId,
            indicatorType: visibility.useIndicator ? (0, heartbeat_events_js_1.resolveIndicatorType)("sent") : undefined,
        });
        await updateTaskTimestamps();
        consumeInspectedSystemEvents();
        return { status: "ran", durationMs: Date.now() - startedAt };
    }
    catch (err) {
        const reason = (0, errors_js_1.formatErrorMessage)(err);
        (0, heartbeat_events_js_1.emitHeartbeatEvent)({
            status: "failed",
            reason,
            durationMs: Date.now() - startedAt,
            channel: delivery.channel !== "none" ? delivery.channel : undefined,
            accountId: delivery.accountId,
            indicatorType: visibility.useIndicator ? (0, heartbeat_events_js_1.resolveIndicatorType)("failed") : undefined,
        });
        log.error(`heartbeat failed: ${reason}`, { error: reason });
        return { status: "failed", reason };
    }
}
function startHeartbeatRunner(opts) {
    const runtime = opts.runtime ?? runtime_js_1.defaultRuntime;
    const runOnce = opts.runOnce ?? runHeartbeatOnce;
    const state = {
        cfg: opts.cfg ?? (0, config_js_1.loadConfig)(),
        runtime,
        schedulerSeed: resolveHeartbeatSchedulerSeed(opts.stableSchedulerSeed),
        agents: new Map(),
        timer: null,
        stopped: false,
    };
    let initialized = false;
    const resolveNextDue = (now, intervalMs, phaseMs, prevState) => (0, heartbeat_schedule_js_1.resolveNextHeartbeatDueMs)({
        nowMs: now,
        intervalMs,
        phaseMs,
        prev: prevState
            ? {
                intervalMs: prevState.intervalMs,
                phaseMs: prevState.phaseMs,
                nextDueMs: prevState.nextDueMs,
            }
            : undefined,
    });
    const advanceAgentSchedule = (agent, now, reason) => {
        agent.nextDueMs =
            reason === "interval"
                ? (0, heartbeat_schedule_js_1.computeNextHeartbeatPhaseDueMs)({
                    nowMs: now,
                    intervalMs: agent.intervalMs,
                    phaseMs: agent.phaseMs,
                })
                : // Targeted and action-driven wakes still count as a fresh heartbeat run
                    // for cooldown purposes, so keep the existing now + interval behavior.
                    now + agent.intervalMs;
    };
    const scheduleNext = () => {
        if (state.stopped) {
            return;
        }
        if (state.timer) {
            clearTimeout(state.timer);
            state.timer = null;
        }
        if (state.agents.size === 0) {
            return;
        }
        const now = Date.now();
        let nextDue = Number.POSITIVE_INFINITY;
        for (const agent of state.agents.values()) {
            if (agent.nextDueMs < nextDue) {
                nextDue = agent.nextDueMs;
            }
        }
        if (!Number.isFinite(nextDue)) {
            return;
        }
        const delay = Math.max(0, nextDue - now);
        state.timer = setTimeout(() => {
            state.timer = null;
            (0, heartbeat_wake_js_1.requestHeartbeatNow)({ reason: "interval", coalesceMs: 0 });
        }, delay);
        state.timer.unref?.();
    };
    const updateConfig = (cfg) => {
        if (state.stopped) {
            return;
        }
        const now = Date.now();
        const prevAgents = state.agents;
        const prevEnabled = prevAgents.size > 0;
        const nextAgents = new Map();
        const intervals = [];
        for (const agent of resolveHeartbeatAgents(cfg)) {
            const intervalMs = (0, heartbeat_summary_js_1.resolveHeartbeatIntervalMs)(cfg, undefined, agent.heartbeat);
            if (!intervalMs) {
                continue;
            }
            const phaseMs = (0, heartbeat_schedule_js_1.resolveHeartbeatPhaseMs)({
                schedulerSeed: state.schedulerSeed,
                agentId: agent.agentId,
                intervalMs,
            });
            intervals.push(intervalMs);
            const prevState = prevAgents.get(agent.agentId);
            const nextDueMs = resolveNextDue(now, intervalMs, phaseMs, prevState);
            nextAgents.set(agent.agentId, {
                agentId: agent.agentId,
                heartbeat: agent.heartbeat,
                intervalMs,
                phaseMs,
                nextDueMs,
            });
        }
        state.cfg = cfg;
        state.agents = nextAgents;
        const nextEnabled = nextAgents.size > 0;
        if (!initialized) {
            if (!nextEnabled) {
                log.info("heartbeat: disabled", { enabled: false });
            }
            else {
                log.info("heartbeat: started", { intervalMs: Math.min(...intervals) });
            }
            initialized = true;
        }
        else if (prevEnabled !== nextEnabled) {
            if (!nextEnabled) {
                log.info("heartbeat: disabled", { enabled: false });
            }
            else {
                log.info("heartbeat: started", { intervalMs: Math.min(...intervals) });
            }
        }
        scheduleNext();
    };
    const run = async (params) => {
        if (state.stopped) {
            return {
                status: "skipped",
                reason: "disabled",
            };
        }
        if (!(0, heartbeat_wake_js_1.areHeartbeatsEnabled)()) {
            return {
                status: "skipped",
                reason: "disabled",
            };
        }
        if (state.agents.size === 0) {
            return {
                status: "skipped",
                reason: "disabled",
            };
        }
        const reason = params?.reason;
        const requestedAgentId = params?.agentId ? (0, session_key_js_1.normalizeAgentId)(params.agentId) : undefined;
        const requestedSessionKey = (0, string_coerce_js_1.normalizeOptionalString)(params?.sessionKey);
        const isInterval = reason === "interval";
        const startedAt = Date.now();
        const now = startedAt;
        let ran = false;
        // Track requests-in-flight so we can skip re-arm in finally — the wake
        // layer handles retry for this case (DEFAULT_RETRY_MS = 1 s).
        let requestsInFlight = false;
        try {
            if (requestedSessionKey || requestedAgentId) {
                const targetAgentId = requestedAgentId ?? (0, session_key_js_1.resolveAgentIdFromSessionKey)(requestedSessionKey);
                const targetAgent = state.agents.get(targetAgentId);
                if (!targetAgent) {
                    return { status: "skipped", reason: "disabled" };
                }
                try {
                    const res = await runOnce({
                        cfg: state.cfg,
                        agentId: targetAgent.agentId,
                        heartbeat: targetAgent.heartbeat,
                        reason,
                        sessionKey: requestedSessionKey,
                        deps: { runtime: state.runtime },
                    });
                    if (res.status !== "skipped" || res.reason !== "disabled") {
                        advanceAgentSchedule(targetAgent, now, reason);
                    }
                    return res.status === "ran" ? { status: "ran", durationMs: Date.now() - startedAt } : res;
                }
                catch (err) {
                    const errMsg = (0, errors_js_1.formatErrorMessage)(err);
                    log.error(`heartbeat runner: targeted runOnce threw unexpectedly: ${errMsg}`, {
                        error: errMsg,
                    });
                    advanceAgentSchedule(targetAgent, now, reason);
                    return { status: "failed", reason: errMsg };
                }
            }
            for (const agent of state.agents.values()) {
                if (isInterval && now < agent.nextDueMs) {
                    continue;
                }
                let res;
                try {
                    res = await runOnce({
                        cfg: state.cfg,
                        agentId: agent.agentId,
                        heartbeat: agent.heartbeat,
                        reason,
                        deps: { runtime: state.runtime },
                    });
                }
                catch (err) {
                    const errMsg = (0, errors_js_1.formatErrorMessage)(err);
                    log.error(`heartbeat runner: runOnce threw unexpectedly: ${errMsg}`, { error: errMsg });
                    advanceAgentSchedule(agent, now, reason);
                    continue;
                }
                if (res.status === "skipped" && res.reason === "requests-in-flight") {
                    // Do not advance the schedule — the main lane is busy and the wake
                    // layer will retry shortly (DEFAULT_RETRY_MS = 1 s).  Calling
                    // scheduleNext() here would register a 0 ms timer that races with
                    // the wake layer's 1 s retry and wins, bypassing the cooldown.
                    requestsInFlight = true;
                    return res;
                }
                if (res.status !== "skipped" || res.reason !== "disabled") {
                    advanceAgentSchedule(agent, now, reason);
                }
                if (res.status === "ran") {
                    ran = true;
                }
            }
            if (ran) {
                return { status: "ran", durationMs: Date.now() - startedAt };
            }
            return { status: "skipped", reason: isInterval ? "not-due" : "disabled" };
        }
        finally {
            // Always re-arm the timer — except for requests-in-flight, where the
            // wake layer (heartbeat-wake.ts) handles retry via schedule(DEFAULT_RETRY_MS).
            if (!requestsInFlight) {
                scheduleNext();
            }
        }
    };
    const wakeHandler = async (params) => run({
        reason: params.reason,
        agentId: params.agentId,
        sessionKey: params.sessionKey,
    });
    const disposeWakeHandler = (0, heartbeat_wake_js_1.setHeartbeatWakeHandler)(wakeHandler);
    updateConfig(state.cfg);
    const cleanup = () => {
        if (state.stopped) {
            return;
        }
        state.stopped = true;
        disposeWakeHandler();
        if (state.timer) {
            clearTimeout(state.timer);
        }
        state.timer = null;
    };
    opts.abortSignal?.addEventListener("abort", cleanup, { once: true });
    return { stop: cleanup, updateConfig };
}
