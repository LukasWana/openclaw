"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createCommandHandlers = createCommandHandlers;
const node_crypto_1 = require("node:crypto");
const group_activation_js_1 = require("../auto-reply/group-activation.js");
const thinking_js_1 = require("../auto-reply/thinking.js");
const format_relative_ts_1 = require("../infra/format-time/format-relative.ts");
const session_key_js_1 = require("../routing/session-key.js");
const commands_js_1 = require("./commands.js");
const selectors_js_1 = require("./components/selectors.js");
const tui_formatters_js_1 = require("./tui-formatters.js");
const tui_status_summary_js_1 = require("./tui-status-summary.js");
function isBtwCommand(text) {
    return /^\/btw(?::|\s|$)/i.test(text.trim());
}
function createCommandHandlers(context) {
    const { client, chatLog, tui, opts, state, deliverDefault, openOverlay, closeOverlay, refreshSessionInfo, loadHistory, setSession, refreshAgents, abortActive, setActivityStatus, formatSessionKey, applySessionInfoFromPatch, noteLocalBtwRunId, forgetLocalRunId, forgetLocalBtwRunId, requestExit, } = context;
    const setAgent = async (id) => {
        state.currentAgentId = (0, session_key_js_1.normalizeAgentId)(id);
        await setSession("");
    };
    const closeOverlayAndRender = () => {
        closeOverlay();
        tui.requestRender();
    };
    const openSelector = (selector, onSelect) => {
        selector.onSelect = (item) => {
            void (async () => {
                await onSelect(item.value);
                closeOverlayAndRender();
            })();
        };
        selector.onCancel = closeOverlayAndRender;
        openOverlay(selector);
        tui.requestRender();
    };
    const openModelSelector = async () => {
        try {
            const models = await client.listModels();
            if (models.length === 0) {
                chatLog.addSystem("no models available");
                tui.requestRender();
                return;
            }
            const items = models.map((model) => ({
                value: `${model.provider}/${model.id}`,
                label: `${model.provider}/${model.id}`,
                description: model.name && model.name !== model.id ? model.name : "",
            }));
            const selector = (0, selectors_js_1.createSearchableSelectList)(items, 9);
            openSelector(selector, async (value) => {
                try {
                    const result = await client.patchSession({
                        key: state.currentSessionKey,
                        model: value,
                    });
                    chatLog.addSystem(`model set to ${value}`);
                    applySessionInfoFromPatch(result);
                    await refreshSessionInfo();
                }
                catch (err) {
                    chatLog.addSystem(`model set failed: ${String(err)}`);
                }
            });
        }
        catch (err) {
            chatLog.addSystem(`model list failed: ${String(err)}`);
            tui.requestRender();
        }
    };
    const openAgentSelector = async () => {
        await refreshAgents();
        if (state.agents.length === 0) {
            chatLog.addSystem("no agents found");
            tui.requestRender();
            return;
        }
        const items = state.agents.map((agent) => ({
            value: agent.id,
            label: agent.name ? `${agent.id} (${agent.name})` : agent.id,
            description: agent.id === state.agentDefaultId ? "default" : "",
        }));
        const selector = (0, selectors_js_1.createSearchableSelectList)(items, 9);
        openSelector(selector, async (value) => {
            await setAgent(value);
        });
    };
    const openSessionSelector = async () => {
        try {
            const result = await client.listSessions({
                includeGlobal: false,
                includeUnknown: false,
                includeDerivedTitles: true,
                includeLastMessage: true,
                agentId: state.currentAgentId,
            });
            const items = result.sessions.map((session) => {
                const title = session.derivedTitle ?? session.displayName;
                const formattedKey = formatSessionKey(session.key);
                // Avoid redundant "title (key)" when title matches key
                const label = title && title !== formattedKey ? `${title} (${formattedKey})` : formattedKey;
                // Build description: time + message preview
                const timePart = session.updatedAt
                    ? (0, format_relative_ts_1.formatRelativeTimestamp)(session.updatedAt, { dateFallback: true, fallback: "" })
                    : "";
                const preview = session.lastMessagePreview?.replace(/\s+/g, " ").trim();
                const description = timePart && preview ? `${timePart} · ${preview}` : (preview ?? timePart);
                return {
                    value: session.key,
                    label,
                    description,
                    searchText: [
                        session.displayName,
                        session.label,
                        session.subject,
                        session.sessionId,
                        session.key,
                        session.lastMessagePreview,
                    ]
                        .filter(Boolean)
                        .join(" "),
                };
            });
            const selector = (0, selectors_js_1.createFilterableSelectList)(items, 9);
            openSelector(selector, async (value) => {
                await setSession(value);
            });
        }
        catch (err) {
            chatLog.addSystem(`sessions list failed: ${String(err)}`);
            tui.requestRender();
        }
    };
    const openSettings = () => {
        const items = [
            {
                id: "tools",
                label: "Tool output",
                currentValue: state.toolsExpanded ? "expanded" : "collapsed",
                values: ["collapsed", "expanded"],
            },
            {
                id: "thinking",
                label: "Show thinking",
                currentValue: state.showThinking ? "on" : "off",
                values: ["off", "on"],
            },
        ];
        const settings = (0, selectors_js_1.createSettingsList)(items, (id, value) => {
            if (id === "tools") {
                state.toolsExpanded = value === "expanded";
                chatLog.setToolsExpanded(state.toolsExpanded);
            }
            if (id === "thinking") {
                state.showThinking = value === "on";
                void loadHistory();
            }
            tui.requestRender();
        }, () => {
            closeOverlay();
            tui.requestRender();
        });
        openOverlay(settings);
        tui.requestRender();
    };
    const handleCommand = async (raw) => {
        const { name, args } = (0, commands_js_1.parseCommand)(raw);
        if (!name) {
            return;
        }
        switch (name) {
            case "help":
                chatLog.addSystem((0, commands_js_1.helpText)({
                    provider: state.sessionInfo.modelProvider,
                    model: state.sessionInfo.model,
                }));
                break;
            case "gateway-status":
                try {
                    const status = await client.getGatewayStatus();
                    if (typeof status === "string") {
                        chatLog.addSystem(status);
                        break;
                    }
                    if (status && typeof status === "object") {
                        const lines = (0, tui_status_summary_js_1.formatStatusSummary)(status);
                        for (const line of lines) {
                            chatLog.addSystem(line);
                        }
                        break;
                    }
                    chatLog.addSystem("status: unknown response");
                }
                catch (err) {
                    chatLog.addSystem(`status failed: ${String(err)}`);
                }
                break;
            case "agent":
                if (!args) {
                    await openAgentSelector();
                }
                else {
                    await setAgent(args);
                }
                break;
            case "agents":
                await openAgentSelector();
                break;
            case "session":
                if (!args) {
                    await openSessionSelector();
                }
                else {
                    await setSession(args);
                }
                break;
            case "sessions":
                await openSessionSelector();
                break;
            case "model":
                if (!args) {
                    await openModelSelector();
                }
                else {
                    try {
                        const result = await client.patchSession({
                            key: state.currentSessionKey,
                            model: args,
                        });
                        chatLog.addSystem(`model set to ${args}`);
                        applySessionInfoFromPatch(result);
                        await refreshSessionInfo();
                    }
                    catch (err) {
                        chatLog.addSystem(`model set failed: ${String(err)}`);
                    }
                }
                break;
            case "models":
                await openModelSelector();
                break;
            case "think":
                if (!args) {
                    const levels = (0, thinking_js_1.formatThinkingLevels)(state.sessionInfo.modelProvider, state.sessionInfo.model, "|");
                    chatLog.addSystem(`usage: /think <${levels}>`);
                    break;
                }
                try {
                    const result = await client.patchSession({
                        key: state.currentSessionKey,
                        thinkingLevel: args,
                    });
                    chatLog.addSystem(`thinking set to ${args}`);
                    applySessionInfoFromPatch(result);
                    await refreshSessionInfo();
                }
                catch (err) {
                    chatLog.addSystem(`think failed: ${String(err)}`);
                }
                break;
            case "verbose":
                if (!args) {
                    chatLog.addSystem("usage: /verbose <on|off>");
                    break;
                }
                try {
                    const result = await client.patchSession({
                        key: state.currentSessionKey,
                        verboseLevel: args,
                    });
                    chatLog.addSystem(`verbose set to ${args}`);
                    applySessionInfoFromPatch(result);
                    await loadHistory();
                }
                catch (err) {
                    chatLog.addSystem(`verbose failed: ${String(err)}`);
                }
                break;
            case "trace":
                if (!args) {
                    chatLog.addSystem("usage: /trace <on|off>");
                    break;
                }
                try {
                    const result = await client.patchSession({
                        key: state.currentSessionKey,
                        traceLevel: args,
                    });
                    chatLog.addSystem(`trace set to ${args}`);
                    applySessionInfoFromPatch(result);
                    await loadHistory();
                }
                catch (err) {
                    chatLog.addSystem(`trace failed: ${String(err)}`);
                }
                break;
            case "fast":
                if (!args || args === "status") {
                    chatLog.addSystem(`fast mode: ${state.sessionInfo.fastMode ? "on" : "off"}`);
                    break;
                }
                if (args !== "on" && args !== "off") {
                    chatLog.addSystem("usage: /fast <status|on|off>");
                    break;
                }
                try {
                    const result = await client.patchSession({
                        key: state.currentSessionKey,
                        fastMode: args === "on",
                    });
                    chatLog.addSystem(`fast mode ${args === "on" ? "enabled" : "disabled"}`);
                    applySessionInfoFromPatch(result);
                    await refreshSessionInfo();
                }
                catch (err) {
                    chatLog.addSystem(`fast failed: ${String(err)}`);
                }
                break;
            case "reasoning":
                if (!args) {
                    chatLog.addSystem("usage: /reasoning <on|off>");
                    break;
                }
                try {
                    const result = await client.patchSession({
                        key: state.currentSessionKey,
                        reasoningLevel: args,
                    });
                    chatLog.addSystem(`reasoning set to ${args}`);
                    applySessionInfoFromPatch(result);
                    await refreshSessionInfo();
                }
                catch (err) {
                    chatLog.addSystem(`reasoning failed: ${String(err)}`);
                }
                break;
            case "usage": {
                const normalized = args ? (0, thinking_js_1.normalizeUsageDisplay)(args) : undefined;
                if (args && !normalized) {
                    chatLog.addSystem("usage: /usage <off|tokens|full>");
                    break;
                }
                const currentRaw = state.sessionInfo.responseUsage;
                const current = (0, thinking_js_1.resolveResponseUsageMode)(currentRaw);
                const next = normalized ?? (current === "off" ? "tokens" : current === "tokens" ? "full" : "off");
                try {
                    const result = await client.patchSession({
                        key: state.currentSessionKey,
                        responseUsage: next === "off" ? null : next,
                    });
                    chatLog.addSystem(`usage footer: ${next}`);
                    applySessionInfoFromPatch(result);
                    await refreshSessionInfo();
                }
                catch (err) {
                    chatLog.addSystem(`usage failed: ${String(err)}`);
                }
                break;
            }
            case "elevated":
                if (!args) {
                    chatLog.addSystem("usage: /elevated <on|off|ask|full>");
                    break;
                }
                if (!["on", "off", "ask", "full"].includes(args)) {
                    chatLog.addSystem("usage: /elevated <on|off|ask|full>");
                    break;
                }
                try {
                    const result = await client.patchSession({
                        key: state.currentSessionKey,
                        elevatedLevel: args,
                    });
                    chatLog.addSystem(`elevated set to ${args}`);
                    applySessionInfoFromPatch(result);
                    await refreshSessionInfo();
                }
                catch (err) {
                    chatLog.addSystem(`elevated failed: ${String(err)}`);
                }
                break;
            case "activation":
                if (!args) {
                    chatLog.addSystem("usage: /activation <mention|always>");
                    break;
                }
                const activation = (0, group_activation_js_1.normalizeGroupActivation)(args);
                if (!activation) {
                    chatLog.addSystem("usage: /activation <mention|always>");
                    break;
                }
                try {
                    const result = await client.patchSession({
                        key: state.currentSessionKey,
                        groupActivation: activation,
                    });
                    chatLog.addSystem(`activation set to ${activation}`);
                    applySessionInfoFromPatch(result);
                    await refreshSessionInfo();
                }
                catch (err) {
                    chatLog.addSystem(`activation failed: ${String(err)}`);
                }
                break;
            case "new":
                try {
                    // Clear token counts immediately to avoid stale display (#1523)
                    state.sessionInfo.inputTokens = null;
                    state.sessionInfo.outputTokens = null;
                    state.sessionInfo.totalTokens = null;
                    tui.requestRender();
                    // Generate unique session key to isolate this TUI client (#39217)
                    // This ensures /new creates a fresh session that doesn't broadcast
                    // to other connected TUI clients sharing the original session key.
                    const uniqueKey = `tui-${(0, node_crypto_1.randomUUID)()}`;
                    await setSession(uniqueKey);
                    chatLog.addSystem(`new session: ${uniqueKey}`);
                }
                catch (err) {
                    chatLog.addSystem(`new session failed: ${(0, tui_formatters_js_1.sanitizeRenderableText)(String(err))}`);
                }
                break;
            case "reset":
                try {
                    // Clear token counts immediately to avoid stale display (#1523)
                    state.sessionInfo.inputTokens = null;
                    state.sessionInfo.outputTokens = null;
                    state.sessionInfo.totalTokens = null;
                    tui.requestRender();
                    await client.resetSession(state.currentSessionKey, name);
                    chatLog.addSystem(`session ${state.currentSessionKey} reset`);
                    await loadHistory();
                }
                catch (err) {
                    chatLog.addSystem(`reset failed: ${(0, tui_formatters_js_1.sanitizeRenderableText)(String(err))}`);
                }
                break;
            case "abort":
                await abortActive();
                break;
            case "settings":
                openSettings();
                break;
            case "exit":
            case "quit":
                requestExit();
                break;
            default:
                await sendMessage(raw);
                break;
        }
        tui.requestRender();
    };
    const sendMessage = async (text) => {
        if (!state.isConnected) {
            chatLog.addSystem("not connected to gateway — message not sent");
            setActivityStatus("disconnected");
            tui.requestRender();
            return;
        }
        const isBtw = isBtwCommand(text);
        const runId = (0, node_crypto_1.randomUUID)();
        try {
            if (!isBtw) {
                chatLog.addUser(text);
                state.pendingOptimisticUserMessage = true;
                setActivityStatus("sending");
            }
            else {
                noteLocalBtwRunId?.(runId);
            }
            tui.requestRender();
            await client.sendChat({
                sessionKey: state.currentSessionKey,
                message: text,
                thinking: opts.thinking,
                deliver: deliverDefault,
                timeoutMs: opts.timeoutMs,
                runId,
            });
            if (!isBtw) {
                setActivityStatus("waiting");
                tui.requestRender();
            }
        }
        catch (err) {
            if (isBtw) {
                forgetLocalBtwRunId?.(runId);
            }
            if (!isBtw && state.activeChatRunId) {
                forgetLocalRunId?.(state.activeChatRunId);
            }
            if (!isBtw) {
                state.pendingOptimisticUserMessage = false;
                state.activeChatRunId = null;
            }
            chatLog.addSystem(`${isBtw ? "btw failed" : "send failed"}: ${String(err)}`);
            if (!isBtw) {
                setActivityStatus("error");
            }
            tui.requestRender();
        }
    };
    return {
        handleCommand,
        sendMessage,
        openModelSelector,
        openAgentSelector,
        openSessionSelector,
        openSettings,
        setAgent,
    };
}
