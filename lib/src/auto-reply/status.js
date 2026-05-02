"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.formatContextUsageShort = exports.formatTokenCount = exports.buildHelpMessage = exports.buildCommandsMessagePaginated = exports.buildCommandsMessage = void 0;
exports.buildStatusMessage = buildStatusMessage;
exports.buildToolsMessage = buildToolsMessage;
const node_fs_1 = __importDefault(require("node:fs"));
const context_js_1 = require("../agents/context.js");
const defaults_js_1 = require("../agents/defaults.js");
const model_auth_js_1 = require("../agents/model-auth.js");
const model_selection_js_1 = require("../agents/model-selection.js");
const extra_params_js_1 = require("../agents/pi-embedded-runner/extra-params.js");
const openai_stream_wrappers_js_1 = require("../agents/pi-embedded-runner/openai-stream-wrappers.js");
const sandbox_js_1 = require("../agents/sandbox.js");
const tool_description_summary_js_1 = require("../agents/tool-description-summary.js");
const tool_policy_shared_js_1 = require("../agents/tool-policy-shared.js");
const model_overrides_js_1 = require("../channels/model-overrides.js");
const sessions_js_1 = require("../config/sessions.js");
const session_utils_fs_js_1 = require("../gateway/session-utils.fs.js");
const format_relative_ts_1 = require("../infra/format-time/format-relative.ts");
const git_commit_js_1 = require("../infra/git-commit.js");
const runner_entries_js_1 = require("../media-understanding/runner.entries.js");
const session_key_js_1 = require("../routing/session-key.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const status_config_js_1 = require("../tts/status-config.js");
const usage_format_js_1 = require("../utils/usage-format.js");
const version_js_1 = require("../version.js");
var command_status_builders_js_1 = require("./command-status-builders.js");
Object.defineProperty(exports, "buildCommandsMessage", { enumerable: true, get: function () { return command_status_builders_js_1.buildCommandsMessage; } });
Object.defineProperty(exports, "buildCommandsMessagePaginated", { enumerable: true, get: function () { return command_status_builders_js_1.buildCommandsMessagePaginated; } });
Object.defineProperty(exports, "buildHelpMessage", { enumerable: true, get: function () { return command_status_builders_js_1.buildHelpMessage; } });
const fallback_notice_state_js_1 = require("../status/fallback-notice-state.js");
const model_runtime_js_1 = require("./model-runtime.js");
exports.formatTokenCount = usage_format_js_1.formatTokenCount;
function normalizeAuthMode(value) {
    const normalized = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(value);
    if (!normalized) {
        return undefined;
    }
    if (normalized === "api-key" || normalized.startsWith("api-key ")) {
        return "api-key";
    }
    if (normalized === "oauth" || normalized.startsWith("oauth ")) {
        return "oauth";
    }
    if (normalized === "token" || normalized.startsWith("token ")) {
        return "token";
    }
    if (normalized === "aws-sdk" || normalized.startsWith("aws-sdk ")) {
        return "aws-sdk";
    }
    if (normalized === "mixed" || normalized.startsWith("mixed ")) {
        return "mixed";
    }
    if (normalized === "unknown") {
        return "unknown";
    }
    return undefined;
}
function resolveConfiguredTextVerbosity(params) {
    const provider = params.provider?.trim();
    const model = params.model?.trim();
    if (!provider || !model || (provider !== "openai" && provider !== "openai-codex")) {
        return undefined;
    }
    return (0, openai_stream_wrappers_js_1.resolveOpenAITextVerbosity)((0, extra_params_js_1.resolveExtraParams)({
        cfg: params.config,
        provider,
        modelId: model,
        agentId: params.agentId,
    }));
}
function resolveRuntimeLabel(args) {
    const sessionKey = args.sessionKey?.trim();
    if (args.config && sessionKey) {
        const runtimeStatus = (0, sandbox_js_1.resolveSandboxRuntimeStatus)({
            cfg: args.config,
            sessionKey,
        });
        const sandboxMode = runtimeStatus.mode ?? "off";
        if (sandboxMode === "off") {
            return "direct";
        }
        const runtime = runtimeStatus.sandboxed ? "docker" : sessionKey ? "direct" : "unknown";
        return `${runtime}/${sandboxMode}`;
    }
    const sandboxMode = args.agent?.sandbox?.mode ?? "off";
    if (sandboxMode === "off") {
        return "direct";
    }
    const sandboxed = (() => {
        if (!sessionKey) {
            return false;
        }
        if (sandboxMode === "all") {
            return true;
        }
        if (args.config) {
            return (0, sandbox_js_1.resolveSandboxRuntimeStatus)({
                cfg: args.config,
                sessionKey,
            }).sandboxed;
        }
        const sessionScope = args.sessionScope ?? "per-sender";
        const mainKey = (0, sessions_js_1.resolveMainSessionKey)({
            session: { scope: sessionScope },
        });
        return sessionKey !== mainKey.trim();
    })();
    const runtime = sandboxed ? "docker" : sessionKey ? "direct" : "unknown";
    return `${runtime}/${sandboxMode}`;
}
const formatTokens = (total, contextTokens) => {
    const ctx = contextTokens ?? null;
    if (total == null) {
        const ctxLabel = ctx ? (0, exports.formatTokenCount)(ctx) : "?";
        return `?/${ctxLabel}`;
    }
    const pct = ctx ? Math.min(999, Math.round((total / ctx) * 100)) : null;
    const totalLabel = (0, exports.formatTokenCount)(total);
    const ctxLabel = ctx ? (0, exports.formatTokenCount)(ctx) : "?";
    return `${totalLabel}/${ctxLabel}${pct !== null ? ` (${pct}%)` : ""}`;
};
const formatContextUsageShort = (total, contextTokens) => `Context ${formatTokens(total, contextTokens ?? null)}`;
exports.formatContextUsageShort = formatContextUsageShort;
const formatQueueDetails = (queue) => {
    if (!queue) {
        return "";
    }
    const depth = typeof queue.depth === "number" ? `depth ${queue.depth}` : null;
    if (!queue.showDetails) {
        return depth ? ` (${depth})` : "";
    }
    const detailParts = [];
    if (depth) {
        detailParts.push(depth);
    }
    if (typeof queue.debounceMs === "number") {
        const ms = Math.max(0, Math.round(queue.debounceMs));
        const label = ms >= 1000 ? `${ms % 1000 === 0 ? ms / 1000 : (ms / 1000).toFixed(1)}s` : `${ms}ms`;
        detailParts.push(`debounce ${label}`);
    }
    if (typeof queue.cap === "number") {
        detailParts.push(`cap ${queue.cap}`);
    }
    if (queue.dropPolicy) {
        detailParts.push(`drop ${queue.dropPolicy}`);
    }
    return detailParts.length ? ` (${detailParts.join(" · ")})` : "";
};
const readUsageFromSessionLog = (sessionId, sessionEntry, agentId, sessionKey, storePath) => {
    // Transcripts are stored at the session file path (fallback: ~/.openclaw/sessions/<SessionId>.jsonl)
    if (!sessionId) {
        return undefined;
    }
    let logPath;
    try {
        const resolvedAgentId = agentId ?? (sessionKey ? (0, session_key_js_1.resolveAgentIdFromSessionKey)(sessionKey) : undefined);
        logPath = (0, sessions_js_1.resolveSessionFilePath)(sessionId, sessionEntry, (0, sessions_js_1.resolveSessionFilePathOptions)({ agentId: resolvedAgentId, storePath }));
    }
    catch {
        return undefined;
    }
    if (!node_fs_1.default.existsSync(logPath)) {
        return undefined;
    }
    try {
        const snapshot = (0, session_utils_fs_js_1.readLatestSessionUsageFromTranscript)(sessionId, storePath, sessionEntry?.sessionFile, agentId ?? (sessionKey ? (0, session_key_js_1.resolveAgentIdFromSessionKey)(sessionKey) : undefined));
        if (!snapshot) {
            return undefined;
        }
        const input = snapshot.inputTokens ?? 0;
        const output = snapshot.outputTokens ?? 0;
        const cacheRead = snapshot.cacheRead ?? 0;
        const cacheWrite = snapshot.cacheWrite ?? 0;
        const promptTokens = snapshot.totalTokens ?? input + cacheRead + cacheWrite;
        const total = promptTokens + output;
        if (promptTokens === 0 && total === 0) {
            return undefined;
        }
        const model = snapshot.modelProvider
            ? snapshot.model
                ? `${snapshot.modelProvider}/${snapshot.model}`
                : snapshot.modelProvider
            : snapshot.model;
        return {
            input,
            output,
            cacheRead,
            cacheWrite,
            promptTokens,
            total,
            model,
        };
    }
    catch {
        return undefined;
    }
};
const formatUsagePair = (input, output) => {
    if (input == null && output == null) {
        return null;
    }
    const inputLabel = typeof input === "number" ? (0, exports.formatTokenCount)(input) : "?";
    const outputLabel = typeof output === "number" ? (0, exports.formatTokenCount)(output) : "?";
    return `🧮 Tokens: ${inputLabel} in / ${outputLabel} out`;
};
const formatCacheLine = (input, cacheRead, cacheWrite) => {
    if (!cacheRead && !cacheWrite) {
        return null;
    }
    if ((typeof cacheRead !== "number" || cacheRead <= 0) &&
        (typeof cacheWrite !== "number" || cacheWrite <= 0)) {
        return null;
    }
    const cachedLabel = typeof cacheRead === "number" ? (0, exports.formatTokenCount)(cacheRead) : "0";
    const newLabel = typeof cacheWrite === "number" ? (0, exports.formatTokenCount)(cacheWrite) : "0";
    const totalInput = (typeof cacheRead === "number" ? cacheRead : 0) +
        (typeof cacheWrite === "number" ? cacheWrite : 0) +
        (typeof input === "number" ? input : 0);
    const hitRate = totalInput > 0 && typeof cacheRead === "number"
        ? Math.round((cacheRead / totalInput) * 100)
        : 0;
    return `🗄️ Cache: ${hitRate}% hit · ${cachedLabel} cached, ${newLabel} new`;
};
const formatMediaUnderstandingLine = (decisions) => {
    if (!decisions || decisions.length === 0) {
        return null;
    }
    const parts = decisions
        .map((decision) => {
        const count = decision.attachments.length;
        const countLabel = count > 1 ? ` x${count}` : "";
        if (decision.outcome === "success") {
            const chosen = decision.attachments.find((entry) => entry.chosen)?.chosen;
            const provider = chosen?.provider?.trim();
            const model = chosen?.model?.trim();
            const modelLabel = provider ? (model ? `${provider}/${model}` : provider) : null;
            return `${decision.capability}${countLabel} ok${modelLabel ? ` (${modelLabel})` : ""}`;
        }
        if (decision.outcome === "no-attachment") {
            return `${decision.capability} none`;
        }
        if (decision.outcome === "disabled") {
            return `${decision.capability} off`;
        }
        if (decision.outcome === "scope-deny") {
            return `${decision.capability} denied`;
        }
        if (decision.outcome === "skipped") {
            const reason = (0, runner_entries_js_1.findDecisionReason)(decision);
            const shortReason = (0, runner_entries_js_1.summarizeDecisionReason)(reason);
            return `${decision.capability} skipped${shortReason ? ` (${shortReason})` : ""}`;
        }
        if (decision.outcome === "failed") {
            const reason = (0, runner_entries_js_1.findDecisionReason)(decision, "failed");
            const shortReason = (0, runner_entries_js_1.summarizeDecisionReason)(reason);
            return `${decision.capability} failed${shortReason ? ` (${shortReason})` : ""}`;
        }
        return null;
    })
        .filter((part) => part != null);
    if (parts.length === 0) {
        return null;
    }
    if (parts.every((part) => part.endsWith(" none"))) {
        return null;
    }
    return `📎 Media: ${parts.join(" · ")}`;
};
const formatVoiceModeLine = (config, sessionEntry) => {
    if (!config) {
        return null;
    }
    const snapshot = (0, status_config_js_1.resolveStatusTtsSnapshot)({
        cfg: config,
        sessionAuto: sessionEntry?.ttsAuto,
    });
    if (!snapshot) {
        return null;
    }
    return `🔊 Voice: ${snapshot.autoMode} · provider=${snapshot.provider} · limit=${snapshot.maxLength} · summary=${snapshot.summarize ? "on" : "off"}`;
};
function buildStatusMessage(args) {
    const now = args.now ?? Date.now();
    const entry = args.sessionEntry;
    const selectionConfig = {
        agents: {
            defaults: args.agent ?? {},
        },
    };
    const contextConfig = args.config
        ? {
            ...args.config,
            agents: {
                ...args.config.agents,
                defaults: {
                    ...args.config.agents?.defaults,
                    ...args.agent,
                },
            },
        }
        : {
            agents: {
                defaults: args.agent ?? {},
            },
        };
    const resolved = (0, model_selection_js_1.resolveConfiguredModelRef)({
        cfg: selectionConfig,
        defaultProvider: defaults_js_1.DEFAULT_PROVIDER,
        defaultModel: defaults_js_1.DEFAULT_MODEL,
        allowPluginNormalization: false,
    });
    const selectedProvider = entry?.providerOverride ?? resolved.provider ?? defaults_js_1.DEFAULT_PROVIDER;
    const selectedModel = entry?.modelOverride ?? resolved.model ?? defaults_js_1.DEFAULT_MODEL;
    const modelRefs = (0, model_runtime_js_1.resolveSelectedAndActiveModel)({
        selectedProvider,
        selectedModel,
        sessionEntry: entry,
    });
    const initialFallbackState = (0, fallback_notice_state_js_1.resolveActiveFallbackState)({
        selectedModelRef: modelRefs.selected.label || "unknown",
        activeModelRef: modelRefs.active.label || "unknown",
        state: entry,
    });
    let activeProvider = modelRefs.active.provider;
    let activeModel = modelRefs.active.model;
    let contextLookupProvider = activeProvider;
    let contextLookupModel = activeModel;
    const runtimeModelRaw = (0, string_coerce_js_1.normalizeOptionalString)(entry?.model) ?? "";
    const runtimeProviderRaw = (0, string_coerce_js_1.normalizeOptionalString)(entry?.modelProvider) ?? "";
    if (runtimeModelRaw && !runtimeProviderRaw && runtimeModelRaw.includes("/")) {
        const slashIndex = runtimeModelRaw.indexOf("/");
        const embeddedProvider = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(runtimeModelRaw.slice(0, slashIndex)) ?? "";
        const fallbackMatchesRuntimeModel = initialFallbackState.active &&
            (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(runtimeModelRaw) ===
                (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)((0, string_coerce_js_1.normalizeOptionalString)(entry?.fallbackNoticeActiveModel ?? "") ?? "");
        const runtimeMatchesSelectedModel = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(runtimeModelRaw) ===
            (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(modelRefs.selected.label || "unknown");
        // Legacy fallback sessions can persist provider-qualified runtime ids
        // without a separate modelProvider field. Preserve provider-aware lookup
        // when the stored slash id is the selected model or the active fallback
        // target; otherwise keep the raw model-only lookup for OpenRouter-style
        // slash ids.
        if ((fallbackMatchesRuntimeModel || runtimeMatchesSelectedModel) &&
            embeddedProvider === (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(activeProvider)) {
            contextLookupProvider = activeProvider;
            contextLookupModel = activeModel;
        }
        else {
            contextLookupProvider = undefined;
            contextLookupModel = runtimeModelRaw;
        }
    }
    let inputTokens = entry?.inputTokens;
    let outputTokens = entry?.outputTokens;
    let cacheRead = entry?.cacheRead;
    let cacheWrite = entry?.cacheWrite;
    let totalTokens = entry?.totalTokens ?? (entry?.inputTokens ?? 0) + (entry?.outputTokens ?? 0);
    // Prefer prompt-size tokens from the session transcript when it looks larger
    // (cached prompt tokens are often missing from agent meta/store).
    if (args.includeTranscriptUsage) {
        const logUsage = readUsageFromSessionLog(entry?.sessionId, entry, args.agentId, args.sessionKey, args.sessionStorePath);
        if (logUsage) {
            const candidate = logUsage.promptTokens || logUsage.total;
            if (!totalTokens || totalTokens === 0 || candidate > totalTokens) {
                totalTokens = candidate;
            }
            if (!entry?.model && logUsage.model) {
                const slashIndex = logUsage.model.indexOf("/");
                if (slashIndex > 0) {
                    const provider = logUsage.model.slice(0, slashIndex).trim();
                    const model = logUsage.model.slice(slashIndex + 1).trim();
                    if (provider && model) {
                        activeProvider = provider;
                        activeModel = model;
                        // Preserve model-only lookup for transcript-derived provider/model IDs
                        // like "google/gemini-2.5-pro" that may come from a different upstream
                        // provider (for example OpenRouter).
                        contextLookupProvider = undefined;
                        contextLookupModel = logUsage.model;
                    }
                }
                else {
                    activeModel = logUsage.model;
                    // Bare transcript model IDs should keep provider-aware lookup when the
                    // active provider is already known so shared model names still resolve
                    // to the correct provider-specific window.
                    contextLookupProvider = activeProvider;
                    contextLookupModel = logUsage.model;
                }
            }
            if (!inputTokens || inputTokens === 0) {
                inputTokens = logUsage.input;
            }
            if (!outputTokens || outputTokens === 0) {
                outputTokens = logUsage.output;
            }
            if (typeof cacheRead !== "number" || cacheRead <= 0) {
                cacheRead = logUsage.cacheRead;
            }
            if (typeof cacheWrite !== "number" || cacheWrite <= 0) {
                cacheWrite = logUsage.cacheWrite;
            }
        }
    }
    const activeModelLabel = (0, model_runtime_js_1.formatProviderModelRef)(activeProvider, activeModel) || "unknown";
    const runtimeDiffersFromSelected = activeModelLabel !== (modelRefs.selected.label || "unknown");
    const selectedContextTokens = (0, context_js_1.resolveContextTokensForModel)({
        cfg: contextConfig,
        provider: selectedProvider,
        model: selectedModel,
        allowAsyncLoad: false,
    });
    const activeContextTokens = (0, context_js_1.resolveContextTokensForModel)({
        cfg: contextConfig,
        ...(contextLookupProvider ? { provider: contextLookupProvider } : {}),
        model: contextLookupModel,
        allowAsyncLoad: false,
    });
    const persistedContextTokens = typeof entry?.contextTokens === "number" && entry.contextTokens > 0
        ? entry.contextTokens
        : undefined;
    const explicitRuntimeContextTokens = typeof args.runtimeContextTokens === "number" && args.runtimeContextTokens > 0
        ? args.runtimeContextTokens
        : undefined;
    const explicitConfiguredContextTokens = typeof args.explicitConfiguredContextTokens === "number" &&
        args.explicitConfiguredContextTokens > 0
        ? args.explicitConfiguredContextTokens
        : undefined;
    const cappedConfiguredContextTokens = typeof explicitConfiguredContextTokens === "number"
        ? typeof activeContextTokens === "number"
            ? Math.min(explicitConfiguredContextTokens, activeContextTokens)
            : explicitConfiguredContextTokens
        : undefined;
    // When a fallback model is active, the selected-model context limit that
    // callers keep on the agent config is often stale. Prefer an explicit runtime
    // snapshot when available. Separately, callers can pass an explicit configured
    // cap that should still apply on fallback paths, but it cannot exceed the
    // active runtime window when that window is known. Persisted runtime snapshots
    // still take precedence over configured caps so historical fallback sessions
    // keep their last known live limit even if the active model later becomes
    // unresolvable.
    const contextTokens = runtimeDiffersFromSelected
        ? (explicitRuntimeContextTokens ??
            (() => {
                if (persistedContextTokens !== undefined) {
                    const persistedLooksSelectedWindow = typeof selectedContextTokens === "number" &&
                        persistedContextTokens === selectedContextTokens;
                    const activeWindowDiffersFromSelected = typeof selectedContextTokens === "number" &&
                        typeof activeContextTokens === "number" &&
                        activeContextTokens !== selectedContextTokens;
                    const explicitConfiguredMatchesPersisted = typeof explicitConfiguredContextTokens === "number" &&
                        explicitConfiguredContextTokens === persistedContextTokens;
                    if (persistedLooksSelectedWindow &&
                        activeWindowDiffersFromSelected &&
                        !explicitConfiguredMatchesPersisted) {
                        return activeContextTokens;
                    }
                    if (typeof activeContextTokens === "number") {
                        return Math.min(persistedContextTokens, activeContextTokens);
                    }
                    return persistedContextTokens;
                }
                if (cappedConfiguredContextTokens !== undefined) {
                    return cappedConfiguredContextTokens;
                }
                if (typeof activeContextTokens === "number") {
                    return activeContextTokens;
                }
                return defaults_js_1.DEFAULT_CONTEXT_TOKENS;
            })())
        : ((0, context_js_1.resolveContextTokensForModel)({
            cfg: contextConfig,
            ...(contextLookupProvider ? { provider: contextLookupProvider } : {}),
            model: contextLookupModel,
            contextTokensOverride: persistedContextTokens ?? args.agent?.contextTokens,
            fallbackContextTokens: defaults_js_1.DEFAULT_CONTEXT_TOKENS,
            allowAsyncLoad: false,
        }) ?? defaults_js_1.DEFAULT_CONTEXT_TOKENS);
    const thinkLevel = args.resolvedThink ?? args.sessionEntry?.thinkingLevel ?? args.agent?.thinkingDefault ?? "off";
    const verboseLevel = args.resolvedVerbose ?? args.sessionEntry?.verboseLevel ?? args.agent?.verboseDefault ?? "off";
    const fastMode = args.resolvedFast ?? args.sessionEntry?.fastMode ?? false;
    const reasoningLevel = args.resolvedReasoning ?? args.sessionEntry?.reasoningLevel ?? "off";
    const elevatedLevel = args.resolvedElevated ??
        args.sessionEntry?.elevatedLevel ??
        args.agent?.elevatedDefault ??
        "on";
    const runtime = { label: resolveRuntimeLabel(args) };
    const updatedAt = entry?.updatedAt;
    const sessionLine = [
        `Session: ${args.sessionKey ?? "unknown"}`,
        typeof updatedAt === "number" ? `updated ${(0, format_relative_ts_1.formatTimeAgo)(now - updatedAt)}` : "no activity",
    ]
        .filter(Boolean)
        .join(" • ");
    const isGroupSession = entry?.chatType === "group" ||
        entry?.chatType === "channel" ||
        Boolean(args.sessionKey?.includes(":group:")) ||
        Boolean(args.sessionKey?.includes(":channel:"));
    const groupActivationValue = isGroupSession
        ? (args.groupActivation ?? entry?.groupActivation ?? "mention")
        : undefined;
    const contextLine = [
        `Context: ${formatTokens(totalTokens, contextTokens ?? null)}`,
        `🧹 Compactions: ${entry?.compactionCount ?? 0}`,
    ]
        .filter(Boolean)
        .join(" · ");
    const queueMode = args.queue?.mode ?? "unknown";
    const queueDetails = formatQueueDetails(args.queue);
    const verboseLabel = verboseLevel === "full" ? "verbose:full" : verboseLevel === "on" ? "verbose" : null;
    const traceLevel = entry?.traceLevel === "raw" ? "raw" : entry?.traceLevel === "on" ? "on" : "off";
    const traceLabel = traceLevel === "raw" ? "trace:raw" : traceLevel === "on" ? "trace" : null;
    const pluginStatusLines = verboseLevel !== "off" ? (0, sessions_js_1.resolveSessionPluginStatusLines)(entry) : [];
    const pluginTraceLines = traceLevel === "on" || traceLevel === "raw" ? (0, sessions_js_1.resolveSessionPluginTraceLines)(entry) : [];
    const pluginStatusLine = pluginStatusLines.length > 0 || pluginTraceLines.length > 0
        ? [...pluginStatusLines, ...pluginTraceLines].join(" · ")
        : null;
    const elevatedLabel = elevatedLevel && elevatedLevel !== "off"
        ? elevatedLevel === "on"
            ? "elevated"
            : `elevated:${elevatedLevel}`
        : null;
    const textVerbosity = resolveConfiguredTextVerbosity({
        config: args.config,
        agentId: args.agentId,
        provider: activeProvider,
        model: activeModel,
    });
    const optionParts = [
        `Runtime: ${runtime.label}`,
        `Think: ${thinkLevel}`,
        fastMode ? "Fast: on" : null,
        textVerbosity ? `Text: ${textVerbosity}` : null,
        verboseLabel,
        traceLabel,
        reasoningLevel !== "off" ? `Reasoning: ${reasoningLevel}` : null,
        elevatedLabel,
    ];
    const optionsLine = optionParts.filter(Boolean).join(" · ");
    const activationParts = [
        groupActivationValue ? `👥 Activation: ${groupActivationValue}` : null,
        `🪢 Queue: ${queueMode}${queueDetails}`,
    ];
    const activationLine = activationParts.filter(Boolean).join(" · ");
    const selectedAuthMode = normalizeAuthMode(args.modelAuth) ?? (0, model_auth_js_1.resolveModelAuthMode)(selectedProvider, args.config);
    const selectedAuthLabelValue = args.modelAuth ??
        (selectedAuthMode && selectedAuthMode !== "unknown" ? selectedAuthMode : undefined);
    const activeAuthMode = normalizeAuthMode(args.activeModelAuth) ?? (0, model_auth_js_1.resolveModelAuthMode)(activeProvider, args.config);
    const activeAuthLabelValue = args.activeModelAuth ??
        (activeAuthMode && activeAuthMode !== "unknown" ? activeAuthMode : undefined);
    const selectedModelLabel = modelRefs.selected.label || "unknown";
    const fallbackState = (0, fallback_notice_state_js_1.resolveActiveFallbackState)({
        selectedModelRef: selectedModelLabel,
        activeModelRef: activeModelLabel,
        state: entry,
    });
    const effectiveCostAuthMode = fallbackState.active
        ? activeAuthMode
        : (selectedAuthMode ?? activeAuthMode);
    const showCost = effectiveCostAuthMode === "api-key" || effectiveCostAuthMode === "mixed";
    const costConfig = showCost
        ? (0, usage_format_js_1.resolveModelCostConfig)({
            provider: activeProvider,
            model: activeModel,
            config: args.config,
            allowPluginNormalization: false,
        })
        : undefined;
    const hasUsage = typeof inputTokens === "number" || typeof outputTokens === "number";
    const cost = showCost && hasUsage
        ? (0, usage_format_js_1.estimateUsageCost)({
            usage: {
                input: inputTokens ?? undefined,
                output: outputTokens ?? undefined,
            },
            cost: costConfig,
        })
        : undefined;
    const costLabel = showCost && hasUsage ? (0, usage_format_js_1.formatUsd)(cost) : undefined;
    const selectedAuthLabel = selectedAuthLabelValue ? ` · 🔑 ${selectedAuthLabelValue}` : "";
    const channelModelNote = (() => {
        if (!args.config || !entry) {
            return undefined;
        }
        if ((0, string_coerce_js_1.normalizeOptionalString)(entry.modelOverride) ||
            (0, string_coerce_js_1.normalizeOptionalString)(entry.providerOverride)) {
            return undefined;
        }
        const channelOverride = (0, model_overrides_js_1.resolveChannelModelOverride)({
            cfg: args.config,
            channel: entry.channel ?? entry.origin?.provider,
            groupId: entry.groupId,
            groupChatType: entry.chatType ?? entry.origin?.chatType,
            groupChannel: entry.groupChannel,
            groupSubject: entry.subject,
            parentSessionKey: args.parentSessionKey,
        });
        if (!channelOverride) {
            return undefined;
        }
        const aliasIndex = (0, model_selection_js_1.buildModelAliasIndex)({
            cfg: args.config,
            defaultProvider: defaults_js_1.DEFAULT_PROVIDER,
            allowPluginNormalization: false,
        });
        const resolvedOverride = (0, model_selection_js_1.resolveModelRefFromString)({
            raw: channelOverride.model,
            defaultProvider: defaults_js_1.DEFAULT_PROVIDER,
            aliasIndex,
            allowPluginNormalization: false,
        });
        if (!resolvedOverride) {
            return undefined;
        }
        if (resolvedOverride.ref.provider !== selectedProvider ||
            resolvedOverride.ref.model !== selectedModel) {
            return undefined;
        }
        return "channel override";
    })();
    const modelNote = channelModelNote ? ` · ${channelModelNote}` : "";
    const modelLine = `🧠 Model: ${selectedModelLabel}${selectedAuthLabel}${modelNote}`;
    // Show configured fallback models (from agent model config)
    const configuredFallbacks = (() => {
        const modelConfig = args.agent?.model;
        if (typeof modelConfig === "object" && modelConfig && Array.isArray(modelConfig.fallbacks)) {
            return modelConfig.fallbacks;
        }
        return undefined;
    })();
    const configuredFallbacksLine = configuredFallbacks?.length
        ? `🔄 Fallbacks: ${configuredFallbacks.join(", ")}`
        : null;
    const showFallbackAuth = activeAuthLabelValue && activeAuthLabelValue !== selectedAuthLabelValue;
    const fallbackLine = fallbackState.active
        ? `↪️ Fallback: ${activeModelLabel}${showFallbackAuth ? ` · 🔑 ${activeAuthLabelValue}` : ""} (${fallbackState.reason ?? "selected model unavailable"})`
        : null;
    const commit = (0, git_commit_js_1.resolveCommitHash)({ moduleUrl: import.meta.url });
    const versionLine = `🦞 OpenClaw ${version_js_1.VERSION}${commit ? ` (${commit})` : ""}`;
    const usagePair = formatUsagePair(inputTokens, outputTokens);
    const cacheLine = formatCacheLine(inputTokens, cacheRead, cacheWrite);
    const costLine = costLabel ? `💵 Cost: ${costLabel}` : null;
    const usageCostLine = usagePair && costLine ? `${usagePair} · ${costLine}` : (usagePair ?? costLine);
    const mediaLine = formatMediaUnderstandingLine(args.mediaDecisions);
    const voiceLine = formatVoiceModeLine(args.config, args.sessionEntry);
    return [
        versionLine,
        args.timeLine,
        modelLine,
        configuredFallbacksLine,
        fallbackLine,
        usageCostLine,
        cacheLine,
        `📚 ${contextLine}`,
        mediaLine,
        args.usageLine,
        `🧵 ${sessionLine}`,
        args.subagentsLine,
        args.taskLine,
        `⚙️ ${optionsLine}`,
        pluginStatusLine ? `🧩 ${pluginStatusLine}` : null,
        voiceLine,
        activationLine,
    ]
        .filter(Boolean)
        .join("\n");
}
function sortToolsMessageItems(items) {
    return items.toSorted((a, b) => a.name.localeCompare(b.name));
}
function formatCompactToolEntry(tool) {
    if (tool.source === "plugin") {
        return tool.pluginId ? `${tool.id} (${tool.pluginId})` : tool.id;
    }
    if (tool.source === "channel") {
        return tool.channelId ? `${tool.id} (${tool.channelId})` : tool.id;
    }
    return tool.id;
}
function formatVerboseToolDescription(tool) {
    return (0, tool_description_summary_js_1.describeToolForVerbose)({
        rawDescription: tool.rawDescription,
        fallback: tool.description,
    });
}
function buildToolsMessage(result, options) {
    const groups = result.groups
        .map((group) => ({
        label: group.label,
        tools: sortToolsMessageItems(group.tools.map((tool) => ({
            id: (0, tool_policy_shared_js_1.normalizeToolName)(tool.id),
            name: tool.label,
            description: tool.description || "Tool",
            rawDescription: tool.rawDescription || tool.description || "Tool",
            source: tool.source,
            pluginId: tool.pluginId,
            channelId: tool.channelId,
        }))),
    }))
        .filter((group) => group.tools.length > 0);
    if (groups.length === 0) {
        const lines = [
            "No tools are available for this agent right now.",
            "",
            `Profile: ${result.profile}`,
        ];
        return lines.join("\n");
    }
    const verbose = options?.verbose === true;
    const lines = verbose
        ? ["Available tools", "", `Profile: ${result.profile}`, "What this agent can use right now:"]
        : ["Available tools", "", `Profile: ${result.profile}`];
    for (const group of groups) {
        lines.push("", group.label);
        if (verbose) {
            for (const tool of group.tools) {
                lines.push(`  ${tool.name} - ${formatVerboseToolDescription(tool)}`);
            }
            continue;
        }
        lines.push(`  ${group.tools.map((tool) => formatCompactToolEntry(tool)).join(", ")}`);
    }
    if (verbose) {
        lines.push("", "Tool availability depends on this agent's configuration.");
    }
    else {
        lines.push("", "Use /tools verbose for descriptions.");
    }
    return lines.join("\n");
}
