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
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildStatusText = buildStatusText;
const agent_scope_js_1 = require("../agents/agent-scope.js");
const fast_mode_js_1 = require("../agents/fast-mode.js");
const model_auth_label_js_1 = require("../agents/model-auth-label.js");
const sessions_helpers_js_1 = require("../agents/tools/sessions-helpers.js");
const group_activation_js_1 = require("../auto-reply/group-activation.js");
const model_runtime_js_1 = require("../auto-reply/model-runtime.js");
const model_input_js_1 = require("../config/model-input.js");
const provider_usage_js_1 = require("../infra/provider-usage.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const task_status_access_js_1 = require("../tasks/task-status-access.js");
const task_status_js_1 = require("../tasks/task-status.js");
const USAGE_OAUTH_ONLY_PROVIDERS = new Set([
    "anthropic",
    "github-copilot",
    "google-gemini-cli",
    "openai-codex",
]);
let statusMessageRuntimePromise = null;
let statusQueueRuntimePromise = null;
let statusSubagentsRuntimePromise = null;
function loadStatusMessageRuntime() {
    const runtimePromise = (statusMessageRuntimePromise ?? (statusMessageRuntimePromise = Promise.resolve().then(() => __importStar(require("./status-message.runtime.js"))).then((module) => module.loadStatusMessageRuntimeModule())));
    return runtimePromise;
}
function loadStatusSubagentsRuntime() {
    const runtimePromise = (statusSubagentsRuntimePromise ?? (statusSubagentsRuntimePromise = Promise.resolve().then(() => __importStar(require("./status-subagents.runtime.js")))));
    return runtimePromise;
}
function loadStatusQueueRuntime() {
    const runtimePromise = (statusQueueRuntimePromise ?? (statusQueueRuntimePromise = Promise.resolve().then(() => __importStar(require("./status-queue.runtime.js")))));
    return runtimePromise;
}
function shouldLoadUsageSummary(params) {
    if (!params.provider) {
        return false;
    }
    if (!USAGE_OAUTH_ONLY_PROVIDERS.has(params.provider)) {
        return true;
    }
    const auth = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(params.selectedModelAuth);
    return Boolean(auth?.startsWith("oauth") || auth?.startsWith("token"));
}
function formatSessionTaskLine(sessionKey) {
    const snapshot = (0, task_status_js_1.buildTaskStatusSnapshot)((0, task_status_access_js_1.listTasksForSessionKeyForStatus)(sessionKey));
    const task = snapshot.focus;
    if (!task) {
        return undefined;
    }
    const headline = snapshot.activeCount > 0
        ? `${snapshot.activeCount} active · ${snapshot.totalCount} total`
        : snapshot.recentFailureCount > 0
            ? `${snapshot.recentFailureCount} recent failure${snapshot.recentFailureCount === 1 ? "" : "s"}`
            : "recently finished";
    const title = (0, task_status_js_1.formatTaskStatusTitle)(task);
    const detail = (0, task_status_js_1.formatTaskStatusDetail)(task);
    const parts = [headline, task.runtime, title, detail].filter(Boolean);
    return parts.length ? `📌 Tasks: ${parts.join(" · ")}` : undefined;
}
function formatAgentTaskCountsLine(agentId) {
    const snapshot = (0, task_status_js_1.buildTaskStatusSnapshot)((0, task_status_access_js_1.listTasksForAgentIdForStatus)(agentId));
    if (snapshot.totalCount === 0) {
        return undefined;
    }
    return `📌 Tasks: ${snapshot.activeCount} active · ${snapshot.totalCount} total · agent-local`;
}
async function buildStatusText(params) {
    const { cfg, sessionEntry, sessionKey, parentSessionKey, sessionScope, storePath, statusChannel, provider, model, contextTokens, resolvedThinkLevel, resolvedFastMode, resolvedVerboseLevel, resolvedReasoningLevel, resolvedElevatedLevel, resolveDefaultThinkingLevel, isGroup, defaultGroupActivation, } = params;
    const statusAgentId = sessionKey
        ? (0, agent_scope_js_1.resolveSessionAgentId)({ sessionKey, config: cfg })
        : (0, agent_scope_js_1.resolveDefaultAgentId)(cfg);
    const statusAgentDir = (0, agent_scope_js_1.resolveAgentDir)(cfg, statusAgentId);
    const modelRefs = (0, model_runtime_js_1.resolveSelectedAndActiveModel)({
        selectedProvider: provider,
        selectedModel: model,
        sessionEntry,
    });
    const selectedModelAuth = Object.hasOwn(params, "modelAuthOverride")
        ? params.modelAuthOverride
        : (0, model_auth_label_js_1.resolveModelAuthLabel)({
            provider,
            cfg,
            sessionEntry,
            agentDir: statusAgentDir,
        });
    const activeModelAuth = Object.hasOwn(params, "activeModelAuthOverride")
        ? params.activeModelAuthOverride
        : modelRefs.activeDiffers
            ? (0, model_auth_label_js_1.resolveModelAuthLabel)({
                provider: modelRefs.active.provider,
                cfg,
                sessionEntry,
                agentDir: statusAgentDir,
            })
            : selectedModelAuth;
    const currentUsageProvider = (() => {
        try {
            return (0, provider_usage_js_1.resolveUsageProviderId)(provider);
        }
        catch {
            return undefined;
        }
    })();
    let usageLine = null;
    if (currentUsageProvider &&
        shouldLoadUsageSummary({
            provider: currentUsageProvider,
            selectedModelAuth,
        })) {
        try {
            const usageSummaryTimeoutMs = 3500;
            let usageTimeout;
            const usageSummary = await Promise.race([
                (0, provider_usage_js_1.loadProviderUsageSummary)({
                    timeoutMs: usageSummaryTimeoutMs,
                    providers: [currentUsageProvider],
                    agentDir: statusAgentDir,
                }),
                new Promise((_, reject) => {
                    usageTimeout = setTimeout(() => reject(new Error("usage summary timeout")), usageSummaryTimeoutMs);
                }),
            ]).finally(() => {
                if (usageTimeout) {
                    clearTimeout(usageTimeout);
                }
            });
            const usageEntry = usageSummary.providers[0];
            if (usageEntry && !usageEntry.error && usageEntry.windows.length > 0) {
                const summaryLine = (0, provider_usage_js_1.formatUsageWindowSummary)(usageEntry, {
                    now: Date.now(),
                    maxWindows: 2,
                    includeResets: true,
                });
                if (summaryLine) {
                    usageLine = `📊 Usage: ${summaryLine}`;
                }
            }
        }
        catch {
            usageLine = null;
        }
    }
    const { getFollowupQueueDepth, resolveQueueSettings } = await loadStatusQueueRuntime();
    const queueSettings = resolveQueueSettings({
        cfg,
        channel: statusChannel,
        sessionEntry,
    });
    const queueKey = sessionKey ?? sessionEntry?.sessionId;
    const queueDepth = queueKey ? getFollowupQueueDepth(queueKey) : 0;
    const queueOverrides = Boolean(sessionEntry?.queueDebounceMs ?? sessionEntry?.queueCap ?? sessionEntry?.queueDrop);
    let subagentsLine;
    let taskLine;
    if (sessionKey) {
        const { mainKey, alias } = (0, sessions_helpers_js_1.resolveMainSessionAlias)(cfg);
        const requesterKey = (0, sessions_helpers_js_1.resolveInternalSessionKey)({ key: sessionKey, alias, mainKey });
        taskLine = params.skipDefaultTaskLookup
            ? params.taskLineOverride
            : (params.taskLineOverride ?? formatSessionTaskLine(requesterKey));
        if (!taskLine && !params.skipDefaultTaskLookup) {
            taskLine = formatAgentTaskCountsLine(statusAgentId);
        }
        const { buildSubagentsStatusLine, countPendingDescendantRuns, listControlledSubagentRuns } = await loadStatusSubagentsRuntime();
        const runs = listControlledSubagentRuns(requesterKey);
        const verboseEnabled = resolvedVerboseLevel && resolvedVerboseLevel !== "off";
        subagentsLine = buildSubagentsStatusLine({
            runs,
            verboseEnabled,
            pendingDescendantsForRun: (entry) => countPendingDescendantRuns(entry.childSessionKey),
        });
    }
    const groupActivation = isGroup
        ? ((0, group_activation_js_1.normalizeGroupActivation)(sessionEntry?.groupActivation) ?? defaultGroupActivation())
        : undefined;
    const agentDefaults = cfg.agents?.defaults ?? {};
    const agentConfig = (0, agent_scope_js_1.resolveAgentConfig)(cfg, statusAgentId);
    const effectiveFastMode = resolvedFastMode ??
        (0, fast_mode_js_1.resolveFastModeState)({
            cfg,
            provider,
            model,
            agentId: statusAgentId,
            sessionEntry,
        }).enabled;
    const agentFallbacksOverride = (0, agent_scope_js_1.resolveAgentModelFallbacksOverride)(cfg, statusAgentId);
    const { buildStatusMessage } = await loadStatusMessageRuntime();
    return buildStatusMessage({
        config: cfg,
        agent: {
            ...agentDefaults,
            model: {
                ...(0, model_input_js_1.toAgentModelListLike)(agentDefaults.model),
                primary: params.primaryModelLabelOverride ?? `${provider}/${model}`,
                ...(agentFallbacksOverride === undefined ? {} : { fallbacks: agentFallbacksOverride }),
            },
            ...(typeof contextTokens === "number" && contextTokens > 0 ? { contextTokens } : {}),
            thinkingDefault: agentConfig?.thinkingDefault ?? agentDefaults.thinkingDefault,
            verboseDefault: agentDefaults.verboseDefault,
            elevatedDefault: agentDefaults.elevatedDefault,
        },
        agentId: statusAgentId,
        explicitConfiguredContextTokens: typeof agentDefaults.contextTokens === "number" && agentDefaults.contextTokens > 0
            ? agentDefaults.contextTokens
            : undefined,
        sessionEntry,
        sessionKey,
        parentSessionKey,
        sessionScope,
        sessionStorePath: storePath,
        groupActivation,
        resolvedThink: resolvedThinkLevel ?? (await resolveDefaultThinkingLevel()),
        resolvedFast: effectiveFastMode,
        resolvedVerbose: resolvedVerboseLevel,
        resolvedReasoning: resolvedReasoningLevel,
        resolvedElevated: resolvedElevatedLevel,
        modelAuth: selectedModelAuth,
        activeModelAuth,
        usageLine: usageLine ?? undefined,
        queue: {
            mode: queueSettings.mode,
            depth: queueDepth,
            debounceMs: queueSettings.debounceMs,
            cap: queueSettings.cap,
            dropPolicy: queueSettings.dropPolicy,
            showDetails: queueOverrides,
        },
        subagentsLine,
        taskLine,
        mediaDecisions: params.mediaDecisions,
        includeTranscriptUsage: params.includeTranscriptUsage ?? true,
    });
}
