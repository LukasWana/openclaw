"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createSessionActions = createSessionActions;
const model_selection_display_js_1 = require("../agents/model-selection-display.js");
const session_key_js_1 = require("../routing/session-key.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const tui_formatters_js_1 = require("./tui-formatters.js");
function createSessionActions(context) {
    const { client, chatLog, btw, tui, opts, state, agentNames, initialSessionInput, initialSessionAgentId, resolveSessionKey, updateHeader, updateFooter, updateAutocompleteProvider, setActivityStatus, clearLocalRunIds, } = context;
    let refreshSessionInfoPromise = Promise.resolve();
    let lastSessionDefaults = null;
    const applyAgentsResult = (result) => {
        state.agentDefaultId = (0, session_key_js_1.normalizeAgentId)(result.defaultId);
        state.sessionMainKey = (0, session_key_js_1.normalizeMainKey)(result.mainKey);
        state.sessionScope = result.scope ?? state.sessionScope;
        state.agents = result.agents.map((agent) => ({
            id: (0, session_key_js_1.normalizeAgentId)(agent.id),
            name: (0, string_coerce_js_1.normalizeOptionalString)(agent.name),
        }));
        agentNames.clear();
        for (const agent of state.agents) {
            if (agent.name) {
                agentNames.set(agent.id, agent.name);
            }
        }
        if (!state.initialSessionApplied) {
            if (initialSessionAgentId) {
                if (state.agents.some((agent) => agent.id === initialSessionAgentId)) {
                    state.currentAgentId = initialSessionAgentId;
                }
            }
            else if (!state.agents.some((agent) => agent.id === state.currentAgentId)) {
                state.currentAgentId =
                    state.agents[0]?.id ?? (0, session_key_js_1.normalizeAgentId)(result.defaultId ?? state.currentAgentId);
            }
            const nextSessionKey = resolveSessionKey(initialSessionInput);
            if (nextSessionKey !== state.currentSessionKey) {
                state.currentSessionKey = nextSessionKey;
            }
            state.initialSessionApplied = true;
        }
        else if (!state.agents.some((agent) => agent.id === state.currentAgentId)) {
            state.currentAgentId =
                state.agents[0]?.id ?? (0, session_key_js_1.normalizeAgentId)(result.defaultId ?? state.currentAgentId);
        }
        updateHeader();
        updateFooter();
    };
    const refreshAgents = async () => {
        try {
            const result = await client.listAgents();
            applyAgentsResult(result);
        }
        catch (err) {
            chatLog.addSystem(`agents list failed: ${String(err)}`);
        }
    };
    const updateAgentFromSessionKey = (key) => {
        const parsed = (0, session_key_js_1.parseAgentSessionKey)(key);
        if (!parsed) {
            return;
        }
        const next = (0, session_key_js_1.normalizeAgentId)(parsed.agentId);
        if (next !== state.currentAgentId) {
            state.currentAgentId = next;
        }
    };
    const resolveModelSelection = (entry) => {
        return (0, model_selection_display_js_1.resolveSessionInfoModelSelection)({
            currentProvider: state.sessionInfo.modelProvider,
            currentModel: state.sessionInfo.model,
            entryProvider: entry?.modelProvider,
            entryModel: entry?.model,
            overrideProvider: entry?.providerOverride,
            overrideModel: entry?.modelOverride,
        });
    };
    const applySessionInfo = (params) => {
        const entry = params.entry ?? undefined;
        const defaults = params.defaults ?? lastSessionDefaults ?? undefined;
        const previousDefaults = lastSessionDefaults;
        const defaultsChanged = params.defaults
            ? previousDefaults?.model !== params.defaults.model ||
                previousDefaults?.modelProvider !== params.defaults.modelProvider ||
                previousDefaults?.contextTokens !== params.defaults.contextTokens
            : false;
        if (params.defaults) {
            lastSessionDefaults = params.defaults;
        }
        const entryUpdatedAt = entry?.updatedAt ?? null;
        const currentUpdatedAt = state.sessionInfo.updatedAt ?? null;
        if (!params.force &&
            entryUpdatedAt !== null &&
            currentUpdatedAt !== null &&
            entryUpdatedAt < currentUpdatedAt &&
            !defaultsChanged) {
            return;
        }
        const next = { ...state.sessionInfo };
        if (entry?.thinkingLevel !== undefined) {
            next.thinkingLevel = entry.thinkingLevel;
        }
        if (entry?.fastMode !== undefined) {
            next.fastMode = entry.fastMode;
        }
        if (entry?.verboseLevel !== undefined) {
            next.verboseLevel = entry.verboseLevel;
        }
        if (entry?.traceLevel !== undefined) {
            next.traceLevel = entry.traceLevel;
        }
        if (entry?.reasoningLevel !== undefined) {
            next.reasoningLevel = entry.reasoningLevel;
        }
        if (entry?.responseUsage !== undefined) {
            next.responseUsage = entry.responseUsage;
        }
        if (entry?.inputTokens !== undefined) {
            next.inputTokens = entry.inputTokens;
        }
        if (entry?.outputTokens !== undefined) {
            next.outputTokens = entry.outputTokens;
        }
        if (entry?.totalTokens !== undefined) {
            next.totalTokens = entry.totalTokens;
        }
        if (entry?.contextTokens !== undefined || defaults?.contextTokens !== undefined) {
            next.contextTokens =
                entry?.contextTokens ?? defaults?.contextTokens ?? state.sessionInfo.contextTokens;
        }
        if (entry?.displayName !== undefined) {
            next.displayName = entry.displayName;
        }
        if (entry?.updatedAt !== undefined) {
            next.updatedAt = entry.updatedAt;
        }
        const selection = resolveModelSelection(entry);
        if (selection.modelProvider !== undefined) {
            next.modelProvider = selection.modelProvider;
        }
        if (selection.model !== undefined) {
            next.model = selection.model;
        }
        state.sessionInfo = next;
        updateAutocompleteProvider();
        updateFooter();
        tui.requestRender();
    };
    const runRefreshSessionInfo = async () => {
        try {
            const resolveListAgentId = () => {
                if (state.currentSessionKey === "global" || state.currentSessionKey === "unknown") {
                    return undefined;
                }
                const parsed = (0, session_key_js_1.parseAgentSessionKey)(state.currentSessionKey);
                return parsed?.agentId ? (0, session_key_js_1.normalizeAgentId)(parsed.agentId) : state.currentAgentId;
            };
            const listAgentId = resolveListAgentId();
            const result = await client.listSessions({
                includeGlobal: false,
                includeUnknown: false,
                agentId: listAgentId,
            });
            const normalizeMatchKey = (key) => (0, session_key_js_1.parseAgentSessionKey)(key)?.rest ?? key;
            const currentMatchKey = normalizeMatchKey(state.currentSessionKey);
            const entry = result.sessions.find((row) => {
                // Exact match
                if (row.key === state.currentSessionKey) {
                    return true;
                }
                // Also match canonical keys like "agent:default:main" against "main"
                return normalizeMatchKey(row.key) === currentMatchKey;
            });
            if (entry?.key && entry.key !== state.currentSessionKey) {
                updateAgentFromSessionKey(entry.key);
                state.currentSessionKey = entry.key;
                updateHeader();
            }
            applySessionInfo({
                entry,
                defaults: result.defaults,
            });
        }
        catch (err) {
            chatLog.addSystem(`sessions list failed: ${String(err)}`);
        }
    };
    const refreshSessionInfo = async () => {
        refreshSessionInfoPromise = refreshSessionInfoPromise.then(runRefreshSessionInfo, runRefreshSessionInfo);
        await refreshSessionInfoPromise;
    };
    const applySessionInfoFromPatch = (result) => {
        if (!result?.entry) {
            return;
        }
        if (result.key && result.key !== state.currentSessionKey) {
            updateAgentFromSessionKey(result.key);
            state.currentSessionKey = result.key;
            updateHeader();
        }
        const resolved = result.resolved;
        const entry = resolved && (resolved.modelProvider || resolved.model)
            ? {
                ...result.entry,
                modelProvider: resolved.modelProvider ?? result.entry.modelProvider,
                model: resolved.model ?? result.entry.model,
            }
            : result.entry;
        applySessionInfo({ entry, force: true });
    };
    const loadHistory = async () => {
        try {
            const history = await client.loadHistory({
                sessionKey: state.currentSessionKey,
                limit: opts.historyLimit ?? 200,
            });
            const record = history;
            state.currentSessionId = typeof record.sessionId === "string" ? record.sessionId : null;
            state.sessionInfo.thinkingLevel = record.thinkingLevel ?? state.sessionInfo.thinkingLevel;
            state.sessionInfo.fastMode = record.fastMode ?? state.sessionInfo.fastMode;
            state.sessionInfo.verboseLevel = record.verboseLevel ?? state.sessionInfo.verboseLevel;
            state.sessionInfo.traceLevel = record.traceLevel ?? state.sessionInfo.traceLevel;
            const showTools = (state.sessionInfo.verboseLevel ?? "off") !== "off";
            chatLog.clearAll();
            btw.clear();
            chatLog.addSystem(`session ${state.currentSessionKey}`);
            for (const entry of record.messages ?? []) {
                if (!entry || typeof entry !== "object") {
                    continue;
                }
                const message = entry;
                if ((0, tui_formatters_js_1.isCommandMessage)(message)) {
                    const text = (0, tui_formatters_js_1.extractTextFromMessage)(message);
                    if (text) {
                        chatLog.addSystem(text);
                    }
                    continue;
                }
                if (message.role === "user") {
                    const text = (0, tui_formatters_js_1.extractTextFromMessage)(message);
                    if (text) {
                        chatLog.addUser(text);
                    }
                    continue;
                }
                if (message.role === "assistant") {
                    const text = (0, tui_formatters_js_1.extractTextFromMessage)(message, {
                        includeThinking: state.showThinking,
                    });
                    if (text) {
                        chatLog.finalizeAssistant(text);
                    }
                    continue;
                }
                if (message.role === "toolResult") {
                    if (!showTools) {
                        continue;
                    }
                    const toolCallId = (0, tui_formatters_js_1.asString)(message.toolCallId, "");
                    const toolName = (0, tui_formatters_js_1.asString)(message.toolName, "tool");
                    const component = chatLog.startTool(toolCallId, toolName, {});
                    component.setResult({
                        content: Array.isArray(message.content)
                            ? message.content
                            : [],
                        details: typeof message.details === "object" && message.details
                            ? message.details
                            : undefined,
                    }, { isError: Boolean(message.isError) });
                }
            }
            state.historyLoaded = true;
        }
        catch (err) {
            chatLog.addSystem(`history failed: ${String(err)}`);
        }
        await refreshSessionInfo();
        tui.requestRender();
    };
    const setSession = async (rawKey) => {
        const nextKey = resolveSessionKey(rawKey);
        updateAgentFromSessionKey(nextKey);
        state.currentSessionKey = nextKey;
        state.activeChatRunId = null;
        setActivityStatus("idle");
        state.currentSessionId = null;
        // Session keys can move backwards in updatedAt ordering; drop previous session freshness
        // so refresh data for the newly selected session isn't rejected as stale.
        state.sessionInfo.updatedAt = null;
        state.historyLoaded = false;
        clearLocalRunIds?.();
        btw.clear();
        updateHeader();
        updateFooter();
        await loadHistory();
    };
    const abortActive = async () => {
        if (!state.activeChatRunId) {
            chatLog.addSystem("no active run");
            tui.requestRender();
            return;
        }
        try {
            await client.abortChat({
                sessionKey: state.currentSessionKey,
                runId: state.activeChatRunId,
            });
            setActivityStatus("aborted");
        }
        catch (err) {
            chatLog.addSystem(`abort failed: ${String(err)}`);
            setActivityStatus("abort failed");
        }
        tui.requestRender();
    };
    return {
        applyAgentsResult,
        refreshAgents,
        refreshSessionInfo,
        applySessionInfoFromPatch,
        loadHistory,
        setSession,
        abortActive,
    };
}
