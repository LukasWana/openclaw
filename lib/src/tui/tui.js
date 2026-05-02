"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.shouldEnableWindowsGitBashPasteFallback = exports.createSubmitBurstCoalescer = exports.createEditorSubmitHandler = exports.resolveFinalAssistantText = void 0;
exports.resolveTuiSessionKey = resolveTuiSessionKey;
exports.resolveInitialTuiAgentId = resolveInitialTuiAgentId;
exports.resolveGatewayDisconnectState = resolveGatewayDisconnectState;
exports.createBackspaceDeduper = createBackspaceDeduper;
exports.isIgnorableTuiStopError = isIgnorableTuiStopError;
exports.stopTuiSafely = stopTuiSafely;
exports.drainAndStopTuiSafely = drainAndStopTuiSafely;
exports.resolveCtrlCAction = resolveCtrlCAction;
exports.runTui = runTui;
const pi_tui_1 = require("@mariozechner/pi-tui");
const agent_scope_js_1 = require("../agents/agent-scope.js");
const config_js_1 = require("../config/config.js");
const session_key_js_1 = require("../routing/session-key.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const commands_js_1 = require("./commands.js");
const chat_log_js_1 = require("./components/chat-log.js");
const custom_editor_js_1 = require("./components/custom-editor.js");
const gateway_chat_js_1 = require("./gateway-chat.js");
const theme_js_1 = require("./theme/theme.js");
const tui_command_handlers_js_1 = require("./tui-command-handlers.js");
const tui_event_handlers_js_1 = require("./tui-event-handlers.js");
const tui_formatters_js_1 = require("./tui-formatters.js");
const tui_local_shell_js_1 = require("./tui-local-shell.js");
const tui_overlays_js_1 = require("./tui-overlays.js");
const tui_session_actions_js_1 = require("./tui-session-actions.js");
const tui_submit_js_1 = require("./tui-submit.js");
const tui_waiting_js_1 = require("./tui-waiting.js");
var tui_formatters_js_2 = require("./tui-formatters.js");
Object.defineProperty(exports, "resolveFinalAssistantText", { enumerable: true, get: function () { return tui_formatters_js_2.resolveFinalAssistantText; } });
var tui_submit_js_2 = require("./tui-submit.js");
Object.defineProperty(exports, "createEditorSubmitHandler", { enumerable: true, get: function () { return tui_submit_js_2.createEditorSubmitHandler; } });
Object.defineProperty(exports, "createSubmitBurstCoalescer", { enumerable: true, get: function () { return tui_submit_js_2.createSubmitBurstCoalescer; } });
Object.defineProperty(exports, "shouldEnableWindowsGitBashPasteFallback", { enumerable: true, get: function () { return tui_submit_js_2.shouldEnableWindowsGitBashPasteFallback; } });
function resolveTuiSessionKey(params) {
    const trimmed = (params.raw ?? "").trim();
    if (!trimmed) {
        if (params.sessionScope === "global") {
            return "global";
        }
        return (0, session_key_js_1.buildAgentMainSessionKey)({
            agentId: params.currentAgentId,
            mainKey: params.sessionMainKey,
        });
    }
    if (trimmed === "global" || trimmed === "unknown") {
        return trimmed;
    }
    if (trimmed.startsWith("agent:")) {
        return (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(trimmed);
    }
    return `agent:${params.currentAgentId}:${(0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(trimmed)}`;
}
function resolveInitialTuiAgentId(params) {
    const parsed = (0, session_key_js_1.parseAgentSessionKey)((params.initialSessionInput ?? "").trim());
    if (parsed?.agentId) {
        return (0, session_key_js_1.normalizeAgentId)(parsed.agentId);
    }
    const inferredFromWorkspace = (0, agent_scope_js_1.resolveAgentIdByWorkspacePath)(params.cfg, params.cwd ?? process.cwd());
    if (inferredFromWorkspace) {
        return inferredFromWorkspace;
    }
    return (0, session_key_js_1.normalizeAgentId)(params.fallbackAgentId);
}
function resolveGatewayDisconnectState(reason) {
    const reasonLabel = reason?.trim() ? reason.trim() : "closed";
    if (/pairing required/i.test(reasonLabel)) {
        return {
            connectionStatus: `gateway disconnected: ${reasonLabel}`,
            activityStatus: "pairing required: run openclaw devices list",
            pairingHint: "Pairing required. Run `openclaw devices list`, approve your request ID, then reconnect.",
        };
    }
    return {
        connectionStatus: `gateway disconnected: ${reasonLabel}`,
        activityStatus: "idle",
    };
}
function createBackspaceDeduper(params) {
    const dedupeWindowMs = Math.max(0, Math.floor(params?.dedupeWindowMs ?? 8));
    const now = params?.now ?? (() => Date.now());
    let lastBackspaceAt = -1;
    return (data) => {
        if (!(0, pi_tui_1.matchesKey)(data, pi_tui_1.Key.backspace)) {
            return data;
        }
        const ts = now();
        if (lastBackspaceAt >= 0 && ts - lastBackspaceAt <= dedupeWindowMs) {
            return "";
        }
        lastBackspaceAt = ts;
        return data;
    };
}
function isIgnorableTuiStopError(error) {
    if (!error || typeof error !== "object") {
        return false;
    }
    const err = error;
    const code = typeof err.code === "string" ? err.code : "";
    const syscall = typeof err.syscall === "string" ? err.syscall : "";
    const message = typeof err.message === "string" ? err.message : "";
    if (code === "EBADF" && syscall === "setRawMode") {
        return true;
    }
    return /setRawMode/i.test(message) && /EBADF/i.test(message);
}
function stopTuiSafely(stop) {
    try {
        stop();
    }
    catch (error) {
        if (!isIgnorableTuiStopError(error)) {
            throw error;
        }
    }
}
async function drainAndStopTuiSafely(tui) {
    if (typeof tui.terminal?.drainInput === "function") {
        try {
            await tui.terminal.drainInput();
        }
        catch {
            // Best-effort only. A failed drain should not skip terminal shutdown.
        }
    }
    stopTuiSafely(() => tui.stop());
}
function resolveCtrlCAction(params) {
    const exitWindowMs = Math.max(1, Math.floor(params.exitWindowMs ?? 1000));
    if (params.hasInput) {
        return {
            action: "clear",
            nextLastCtrlCAt: params.now,
        };
    }
    if (params.now - params.lastCtrlCAt <= exitWindowMs) {
        return {
            action: "exit",
            nextLastCtrlCAt: params.lastCtrlCAt,
        };
    }
    return {
        action: "warn",
        nextLastCtrlCAt: params.now,
    };
}
async function runTui(opts) {
    const config = (0, config_js_1.loadConfig)();
    const initialSessionInput = (opts.session ?? "").trim();
    let sessionScope = (config.session?.scope ?? "per-sender");
    let sessionMainKey = (0, session_key_js_1.normalizeMainKey)(config.session?.mainKey);
    let agentDefaultId = (0, agent_scope_js_1.resolveDefaultAgentId)(config);
    let currentAgentId = resolveInitialTuiAgentId({
        cfg: config,
        fallbackAgentId: agentDefaultId,
        initialSessionInput,
        cwd: process.cwd(),
    });
    let agents = [];
    const agentNames = new Map();
    let currentSessionKey = "";
    let initialSessionApplied = false;
    let currentSessionId = null;
    let activeChatRunId = null;
    let pendingOptimisticUserMessage = false;
    let historyLoaded = false;
    let isConnected = false;
    let wasDisconnected = false;
    let toolsExpanded = false;
    let showThinking = false;
    let pairingHintShown = false;
    const localRunIds = new Set();
    const localBtwRunIds = new Set();
    const deliverDefault = opts.deliver ?? false;
    const autoMessage = opts.message?.trim();
    let autoMessageSent = false;
    let sessionInfo = {};
    let lastCtrlCAt = 0;
    let exitRequested = false;
    let activityStatus = "idle";
    let connectionStatus = "connecting";
    let statusTimeout = null;
    let statusTimer = null;
    let statusStartedAt = null;
    let lastActivityStatus = activityStatus;
    const state = {
        get agentDefaultId() {
            return agentDefaultId;
        },
        set agentDefaultId(value) {
            agentDefaultId = value;
        },
        get sessionMainKey() {
            return sessionMainKey;
        },
        set sessionMainKey(value) {
            sessionMainKey = value;
        },
        get sessionScope() {
            return sessionScope;
        },
        set sessionScope(value) {
            sessionScope = value;
        },
        get agents() {
            return agents;
        },
        set agents(value) {
            agents = value;
        },
        get currentAgentId() {
            return currentAgentId;
        },
        set currentAgentId(value) {
            currentAgentId = value;
        },
        get currentSessionKey() {
            return currentSessionKey;
        },
        set currentSessionKey(value) {
            currentSessionKey = value;
        },
        get currentSessionId() {
            return currentSessionId;
        },
        set currentSessionId(value) {
            currentSessionId = value;
        },
        get activeChatRunId() {
            return activeChatRunId;
        },
        set activeChatRunId(value) {
            activeChatRunId = value;
        },
        get pendingOptimisticUserMessage() {
            return pendingOptimisticUserMessage;
        },
        set pendingOptimisticUserMessage(value) {
            pendingOptimisticUserMessage = value;
        },
        get historyLoaded() {
            return historyLoaded;
        },
        set historyLoaded(value) {
            historyLoaded = value;
        },
        get sessionInfo() {
            return sessionInfo;
        },
        set sessionInfo(value) {
            sessionInfo = value;
        },
        get initialSessionApplied() {
            return initialSessionApplied;
        },
        set initialSessionApplied(value) {
            initialSessionApplied = value;
        },
        get isConnected() {
            return isConnected;
        },
        set isConnected(value) {
            isConnected = value;
        },
        get autoMessageSent() {
            return autoMessageSent;
        },
        set autoMessageSent(value) {
            autoMessageSent = value;
        },
        get toolsExpanded() {
            return toolsExpanded;
        },
        set toolsExpanded(value) {
            toolsExpanded = value;
        },
        get showThinking() {
            return showThinking;
        },
        set showThinking(value) {
            showThinking = value;
        },
        get connectionStatus() {
            return connectionStatus;
        },
        set connectionStatus(value) {
            connectionStatus = value;
        },
        get activityStatus() {
            return activityStatus;
        },
        set activityStatus(value) {
            activityStatus = value;
        },
        get statusTimeout() {
            return statusTimeout;
        },
        set statusTimeout(value) {
            statusTimeout = value;
        },
        get lastCtrlCAt() {
            return lastCtrlCAt;
        },
        set lastCtrlCAt(value) {
            lastCtrlCAt = value;
        },
    };
    const noteLocalRunId = (runId) => {
        if (!runId) {
            return;
        }
        localRunIds.add(runId);
        if (localRunIds.size > 200) {
            const [first] = localRunIds;
            if (first) {
                localRunIds.delete(first);
            }
        }
    };
    const forgetLocalRunId = (runId) => {
        localRunIds.delete(runId);
    };
    const isLocalRunId = (runId) => localRunIds.has(runId);
    const clearLocalRunIds = () => {
        localRunIds.clear();
    };
    const noteLocalBtwRunId = (runId) => {
        if (!runId) {
            return;
        }
        localBtwRunIds.add(runId);
        if (localBtwRunIds.size > 200) {
            const [first] = localBtwRunIds;
            if (first) {
                localBtwRunIds.delete(first);
            }
        }
    };
    const forgetLocalBtwRunId = (runId) => {
        localBtwRunIds.delete(runId);
    };
    const isLocalBtwRunId = (runId) => localBtwRunIds.has(runId);
    const clearLocalBtwRunIds = () => {
        localBtwRunIds.clear();
    };
    const client = await gateway_chat_js_1.GatewayChatClient.connect({
        url: opts.url,
        token: opts.token,
        password: opts.password,
    });
    const tui = new pi_tui_1.TUI(new pi_tui_1.ProcessTerminal());
    const dedupeBackspace = createBackspaceDeduper();
    tui.addInputListener((data) => {
        const next = dedupeBackspace(data);
        if (next.length === 0) {
            return { consume: true };
        }
        return { data: next };
    });
    const header = new pi_tui_1.Text("", 1, 0);
    const statusContainer = new pi_tui_1.Container();
    const footer = new pi_tui_1.Text("", 1, 0);
    const chatLog = new chat_log_js_1.ChatLog();
    const editor = new custom_editor_js_1.CustomEditor(tui, theme_js_1.editorTheme);
    const root = new pi_tui_1.Container();
    root.addChild(header);
    root.addChild(chatLog);
    root.addChild(statusContainer);
    root.addChild(footer);
    root.addChild(editor);
    const updateAutocompleteProvider = () => {
        editor.setAutocompleteProvider(new pi_tui_1.CombinedAutocompleteProvider((0, commands_js_1.getSlashCommands)({
            cfg: config,
            provider: sessionInfo.modelProvider,
            model: sessionInfo.model,
        }), process.cwd()));
    };
    tui.addChild(root);
    tui.setFocus(editor);
    const formatSessionKey = (key) => {
        if (key === "global" || key === "unknown") {
            return key;
        }
        const parsed = (0, session_key_js_1.parseAgentSessionKey)(key);
        return parsed?.rest ?? key;
    };
    const formatAgentLabel = (id) => {
        const name = agentNames.get(id);
        return name ? `${id} (${name})` : id;
    };
    const resolveSessionKey = (raw) => {
        return resolveTuiSessionKey({
            raw,
            sessionScope,
            currentAgentId,
            sessionMainKey,
        });
    };
    currentSessionKey = resolveSessionKey(initialSessionInput);
    const updateHeader = () => {
        const sessionLabel = formatSessionKey(currentSessionKey);
        const agentLabel = formatAgentLabel(currentAgentId);
        header.setText(theme_js_1.theme.header(`openclaw tui - ${client.connection.url} - agent ${agentLabel} - session ${sessionLabel}`));
    };
    const busyStates = new Set(["sending", "waiting", "streaming", "running"]);
    let statusText = null;
    let statusLoader = null;
    const formatElapsed = (startMs) => {
        const totalSeconds = Math.max(0, Math.floor((Date.now() - startMs) / 1000));
        if (totalSeconds < 60) {
            return `${totalSeconds}s`;
        }
        const minutes = Math.floor(totalSeconds / 60);
        const seconds = totalSeconds % 60;
        return `${minutes}m ${seconds}s`;
    };
    const ensureStatusText = () => {
        if (statusText) {
            return;
        }
        statusContainer.clear();
        statusLoader?.stop();
        statusLoader = null;
        statusText = new pi_tui_1.Text("", 1, 0);
        statusContainer.addChild(statusText);
    };
    const ensureStatusLoader = () => {
        if (statusLoader) {
            return;
        }
        statusContainer.clear();
        statusText = null;
        statusLoader = new pi_tui_1.Loader(tui, (spinner) => theme_js_1.theme.accent(spinner), (text) => theme_js_1.theme.bold(theme_js_1.theme.accentSoft(text)), "");
        statusContainer.addChild(statusLoader);
    };
    let waitingTick = 0;
    let waitingTimer = null;
    let waitingPhrase = null;
    const updateBusyStatusMessage = () => {
        if (!statusLoader || !statusStartedAt) {
            return;
        }
        const elapsed = formatElapsed(statusStartedAt);
        if (activityStatus === "waiting") {
            waitingTick++;
            statusLoader.setMessage((0, tui_waiting_js_1.buildWaitingStatusMessage)({
                theme: theme_js_1.theme,
                tick: waitingTick,
                elapsed,
                connectionStatus,
                phrases: waitingPhrase ? [waitingPhrase] : undefined,
            }));
            return;
        }
        statusLoader.setMessage(`${activityStatus} • ${elapsed} | ${connectionStatus}`);
    };
    const startStatusTimer = () => {
        if (statusTimer) {
            return;
        }
        statusTimer = setInterval(() => {
            if (!busyStates.has(activityStatus)) {
                return;
            }
            updateBusyStatusMessage();
        }, 1000);
    };
    const stopStatusTimer = () => {
        if (!statusTimer) {
            return;
        }
        clearInterval(statusTimer);
        statusTimer = null;
    };
    const startWaitingTimer = () => {
        if (waitingTimer) {
            return;
        }
        // Pick a phrase once per waiting session.
        if (!waitingPhrase) {
            const idx = Math.floor(Math.random() * tui_waiting_js_1.defaultWaitingPhrases.length);
            waitingPhrase = tui_waiting_js_1.defaultWaitingPhrases[idx] ?? tui_waiting_js_1.defaultWaitingPhrases[0] ?? "waiting";
        }
        waitingTick = 0;
        waitingTimer = setInterval(() => {
            if (activityStatus !== "waiting") {
                return;
            }
            updateBusyStatusMessage();
        }, 120);
    };
    const stopWaitingTimer = () => {
        if (!waitingTimer) {
            return;
        }
        clearInterval(waitingTimer);
        waitingTimer = null;
        waitingPhrase = null;
    };
    const renderStatus = () => {
        const isBusy = busyStates.has(activityStatus);
        if (isBusy) {
            if (!statusStartedAt || lastActivityStatus !== activityStatus) {
                statusStartedAt = Date.now();
            }
            ensureStatusLoader();
            if (activityStatus === "waiting") {
                stopStatusTimer();
                startWaitingTimer();
            }
            else {
                stopWaitingTimer();
                startStatusTimer();
            }
            updateBusyStatusMessage();
        }
        else {
            statusStartedAt = null;
            stopStatusTimer();
            stopWaitingTimer();
            statusLoader?.stop();
            statusLoader = null;
            ensureStatusText();
            const text = activityStatus ? `${connectionStatus} | ${activityStatus}` : connectionStatus;
            statusText?.setText(theme_js_1.theme.dim(text));
        }
        lastActivityStatus = activityStatus;
    };
    const setConnectionStatus = (text, ttlMs) => {
        connectionStatus = text;
        renderStatus();
        if (statusTimeout) {
            clearTimeout(statusTimeout);
        }
        if (ttlMs && ttlMs > 0) {
            statusTimeout = setTimeout(() => {
                connectionStatus = isConnected ? "connected" : "disconnected";
                renderStatus();
            }, ttlMs);
        }
    };
    const setActivityStatus = (text) => {
        activityStatus = text;
        renderStatus();
    };
    const updateFooter = () => {
        const sessionKeyLabel = formatSessionKey(currentSessionKey);
        const sessionLabel = sessionInfo.displayName
            ? `${sessionKeyLabel} (${sessionInfo.displayName})`
            : sessionKeyLabel;
        const agentLabel = formatAgentLabel(currentAgentId);
        const modelLabel = sessionInfo.model
            ? sessionInfo.modelProvider
                ? `${sessionInfo.modelProvider}/${sessionInfo.model}`
                : sessionInfo.model
            : "unknown";
        const tokens = (0, tui_formatters_js_1.formatTokens)(sessionInfo.totalTokens ?? null, sessionInfo.contextTokens ?? null);
        const think = sessionInfo.thinkingLevel ?? "off";
        const fast = sessionInfo.fastMode === true;
        const verbose = sessionInfo.verboseLevel ?? "off";
        const reasoning = sessionInfo.reasoningLevel ?? "off";
        const reasoningLabel = reasoning === "on" ? "reasoning" : reasoning === "stream" ? "reasoning:stream" : null;
        const footerParts = [
            `agent ${agentLabel}`,
            `session ${sessionLabel}`,
            modelLabel,
            think !== "off" ? `think ${think}` : null,
            fast ? "fast" : null,
            verbose !== "off" ? `verbose ${verbose}` : null,
            reasoningLabel,
            tokens,
        ].filter(Boolean);
        footer.setText(theme_js_1.theme.dim(footerParts.join(" | ")));
    };
    const { openOverlay, closeOverlay } = (0, tui_overlays_js_1.createOverlayHandlers)(tui, editor);
    const btw = {
        showResult: (params) => {
            chatLog.showBtw(params);
        },
        clear: () => {
            chatLog.dismissBtw();
        },
    };
    const initialSessionAgentId = (() => {
        if (!initialSessionInput) {
            return null;
        }
        const parsed = (0, session_key_js_1.parseAgentSessionKey)(initialSessionInput);
        return parsed ? (0, session_key_js_1.normalizeAgentId)(parsed.agentId) : null;
    })();
    const sessionActions = (0, tui_session_actions_js_1.createSessionActions)({
        client,
        chatLog,
        btw,
        tui,
        opts,
        state,
        agentNames,
        initialSessionInput,
        initialSessionAgentId,
        resolveSessionKey,
        updateHeader,
        updateFooter,
        updateAutocompleteProvider,
        setActivityStatus,
        clearLocalRunIds,
    });
    const { refreshAgents, refreshSessionInfo, applySessionInfoFromPatch, loadHistory, setSession, abortActive, } = sessionActions;
    const { handleChatEvent, handleAgentEvent, handleBtwEvent } = (0, tui_event_handlers_js_1.createEventHandlers)({
        chatLog,
        btw,
        tui,
        state,
        setActivityStatus,
        refreshSessionInfo,
        loadHistory,
        noteLocalRunId,
        isLocalRunId,
        forgetLocalRunId,
        clearLocalRunIds,
        isLocalBtwRunId,
        forgetLocalBtwRunId,
        clearLocalBtwRunIds,
    });
    const requestExit = () => {
        if (exitRequested) {
            return;
        }
        exitRequested = true;
        client.stop();
        void drainAndStopTuiSafely(tui).then(() => {
            process.exit(0);
        });
    };
    const { handleCommand, sendMessage, openModelSelector, openAgentSelector, openSessionSelector } = (0, tui_command_handlers_js_1.createCommandHandlers)({
        client,
        chatLog,
        tui,
        opts,
        state,
        deliverDefault,
        openOverlay,
        closeOverlay,
        refreshSessionInfo,
        applySessionInfoFromPatch,
        loadHistory,
        setSession,
        refreshAgents,
        abortActive,
        setActivityStatus,
        formatSessionKey,
        noteLocalRunId,
        noteLocalBtwRunId,
        forgetLocalRunId,
        forgetLocalBtwRunId,
        requestExit,
    });
    const { runLocalShellLine } = (0, tui_local_shell_js_1.createLocalShellRunner)({
        chatLog,
        tui,
        openOverlay,
        closeOverlay,
    });
    updateAutocompleteProvider();
    const submitHandler = (0, tui_submit_js_1.createEditorSubmitHandler)({
        editor,
        handleCommand,
        sendMessage,
        handleBangLine: runLocalShellLine,
    });
    editor.onSubmit = (0, tui_submit_js_1.createSubmitBurstCoalescer)({
        submit: submitHandler,
        enabled: (0, tui_submit_js_1.shouldEnableWindowsGitBashPasteFallback)(),
    });
    editor.onEscape = () => {
        if (chatLog.hasVisibleBtw()) {
            chatLog.dismissBtw();
            tui.requestRender();
            return;
        }
        void abortActive();
    };
    const handleCtrlC = () => {
        const now = Date.now();
        const decision = resolveCtrlCAction({
            hasInput: editor.getText().trim().length > 0,
            now,
            lastCtrlCAt,
        });
        lastCtrlCAt = decision.nextLastCtrlCAt;
        if (decision.action === "clear") {
            editor.setText("");
            setActivityStatus("cleared input; press ctrl+c again to exit");
            tui.requestRender();
            return;
        }
        if (decision.action === "exit") {
            requestExit();
            return;
        }
        setActivityStatus("press ctrl+c again to exit");
        tui.requestRender();
    };
    editor.onCtrlC = () => {
        handleCtrlC();
    };
    editor.onCtrlD = () => {
        requestExit();
    };
    editor.onCtrlO = () => {
        toolsExpanded = !toolsExpanded;
        chatLog.setToolsExpanded(toolsExpanded);
        setActivityStatus(toolsExpanded ? "tools expanded" : "tools collapsed");
        tui.requestRender();
    };
    editor.onCtrlL = () => {
        void openModelSelector();
    };
    editor.onCtrlG = () => {
        void openAgentSelector();
    };
    editor.onCtrlP = () => {
        void openSessionSelector();
    };
    editor.onCtrlT = () => {
        showThinking = !showThinking;
        void loadHistory();
    };
    tui.addInputListener((data) => {
        if (!chatLog.hasVisibleBtw()) {
            return undefined;
        }
        if (editor.getText().length > 0) {
            return undefined;
        }
        if ((0, pi_tui_1.matchesKey)(data, "enter")) {
            chatLog.dismissBtw();
            tui.requestRender();
            return { consume: true };
        }
        return undefined;
    });
    client.onEvent = (evt) => {
        if (evt.event === "chat") {
            handleChatEvent(evt.payload);
        }
        if (evt.event === "chat.side_result") {
            handleBtwEvent(evt.payload);
        }
        if (evt.event === "agent") {
            handleAgentEvent(evt.payload);
        }
    };
    client.onConnected = () => {
        isConnected = true;
        pairingHintShown = false;
        const reconnected = wasDisconnected;
        wasDisconnected = false;
        setConnectionStatus("connected");
        void (async () => {
            await refreshAgents();
            updateHeader();
            await loadHistory();
            setConnectionStatus(reconnected ? "gateway reconnected" : "gateway connected", 4000);
            tui.requestRender();
            if (!autoMessageSent && autoMessage) {
                autoMessageSent = true;
                await sendMessage(autoMessage);
            }
            updateFooter();
            tui.requestRender();
        })();
    };
    client.onDisconnected = (reason) => {
        isConnected = false;
        wasDisconnected = true;
        historyLoaded = false;
        const disconnectState = resolveGatewayDisconnectState(reason);
        setConnectionStatus(disconnectState.connectionStatus, 5000);
        setActivityStatus(disconnectState.activityStatus);
        if (disconnectState.pairingHint && !pairingHintShown) {
            pairingHintShown = true;
            chatLog.addSystem(disconnectState.pairingHint);
        }
        updateFooter();
        tui.requestRender();
    };
    client.onGap = (info) => {
        setConnectionStatus(`event gap: expected ${info.expected}, got ${info.received}`, 5000);
        tui.requestRender();
    };
    updateHeader();
    setConnectionStatus("connecting");
    updateFooter();
    const sigintHandler = () => {
        handleCtrlC();
    };
    const sigtermHandler = () => {
        requestExit();
    };
    process.on("SIGINT", sigintHandler);
    process.on("SIGTERM", sigtermHandler);
    tui.start();
    client.start();
    await new Promise((resolve) => {
        const finish = () => {
            process.removeListener("SIGINT", sigintHandler);
            process.removeListener("SIGTERM", sigtermHandler);
            resolve();
        };
        process.once("exit", finish);
    });
}
