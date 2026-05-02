"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AcpGatewayAgent = void 0;
const node_crypto_1 = require("node:crypto");
const node_os_1 = __importDefault(require("node:os"));
const sdk_1 = require("@agentclientprotocol/sdk");
const thinking_js_1 = require("../auto-reply/thinking.js");
const fixed_window_rate_limit_js_1 = require("../infra/fixed-window-rate-limit.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const utils_js_1 = require("../utils.js");
const commands_js_1 = require("./commands.js");
const event_mapper_js_1 = require("./event-mapper.js");
const meta_js_1 = require("./meta.js");
const session_mapper_js_1 = require("./session-mapper.js");
const session_js_1 = require("./session.js");
const types_js_1 = require("./types.js");
// Maximum allowed prompt size (2MB) to prevent DoS via memory exhaustion (CWE-400, GHSA-cxpw-2g23-2vgw)
const MAX_PROMPT_BYTES = 2 * 1024 * 1024;
const ACP_THOUGHT_LEVEL_CONFIG_ID = "thought_level";
const ACP_FAST_MODE_CONFIG_ID = "fast_mode";
const ACP_VERBOSE_LEVEL_CONFIG_ID = "verbose_level";
const ACP_TRACE_LEVEL_CONFIG_ID = "trace_level";
const ACP_REASONING_LEVEL_CONFIG_ID = "reasoning_level";
const ACP_RESPONSE_USAGE_CONFIG_ID = "response_usage";
const ACP_ELEVATED_LEVEL_CONFIG_ID = "elevated_level";
const ACP_LOAD_SESSION_REPLAY_LIMIT = 1000000;
const ACP_GATEWAY_DISCONNECT_GRACE_MS = 5000;
function isAdminScopeProvenanceRejection(err) {
    if (!(err instanceof Error)) {
        return false;
    }
    const gatewayCode = typeof err.gatewayCode === "string"
        ? err.gatewayCode
        : undefined;
    return (err.name === "GatewayClientRequestError" &&
        gatewayCode === "INVALID_REQUEST" &&
        err.message.includes("system provenance fields require admin scope"));
}
function isGatewayCloseError(err) {
    return err instanceof Error && err.message.startsWith("gateway closed (");
}
const SESSION_CREATE_RATE_LIMIT_DEFAULT_MAX_REQUESTS = 120;
const SESSION_CREATE_RATE_LIMIT_DEFAULT_WINDOW_MS = 10000;
function formatThinkingLevelName(level) {
    switch (level) {
        case "xhigh":
            return "Extra High";
        case "adaptive":
            return "Adaptive";
        default:
            return level.length > 0 ? `${level[0].toUpperCase()}${level.slice(1)}` : "Unknown";
    }
}
function buildThinkingModeDescription(level) {
    if (level === "adaptive") {
        return "Use the Gateway session default thought level.";
    }
    return undefined;
}
function formatConfigValueName(value) {
    switch (value) {
        case "xhigh":
            return "Extra High";
        default:
            return value.length > 0 ? `${value[0].toUpperCase()}${value.slice(1)}` : "Unknown";
    }
}
function buildSelectConfigOption(params) {
    return {
        type: "select",
        id: params.id,
        name: params.name,
        category: params.category,
        description: params.description,
        currentValue: params.currentValue,
        options: params.values.map((value) => ({
            value,
            name: formatConfigValueName(value),
        })),
    };
}
function buildSessionPresentation(params) {
    const row = {
        ...params.row,
        ...params.overrides,
    };
    const availableLevelIds = [...(0, thinking_js_1.listThinkingLevels)(row.modelProvider, row.model)];
    const currentModeId = (0, string_coerce_js_1.normalizeOptionalString)(row.thinkingLevel) || "adaptive";
    if (!availableLevelIds.includes(currentModeId)) {
        availableLevelIds.push(currentModeId);
    }
    const modes = {
        currentModeId,
        availableModes: availableLevelIds.map((level) => ({
            id: level,
            name: formatThinkingLevelName(level),
            description: buildThinkingModeDescription(level),
        })),
    };
    const configOptions = [
        buildSelectConfigOption({
            id: ACP_THOUGHT_LEVEL_CONFIG_ID,
            name: "Thought level",
            category: "thought_level",
            description: "Controls how much deliberate reasoning OpenClaw requests from the Gateway model.",
            currentValue: currentModeId,
            values: availableLevelIds,
        }),
        buildSelectConfigOption({
            id: ACP_FAST_MODE_CONFIG_ID,
            name: "Fast mode",
            description: "Controls whether OpenAI sessions use the Gateway fast-mode profile.",
            currentValue: row.fastMode ? "on" : "off",
            values: ["off", "on"],
        }),
        buildSelectConfigOption({
            id: ACP_VERBOSE_LEVEL_CONFIG_ID,
            name: "Tool verbosity",
            description: "Controls how much tool progress and output detail OpenClaw keeps enabled for the session.",
            currentValue: (0, string_coerce_js_1.normalizeOptionalString)(row.verboseLevel) || "off",
            values: ["off", "on", "full"],
        }),
        buildSelectConfigOption({
            id: ACP_TRACE_LEVEL_CONFIG_ID,
            name: "Plugin trace",
            description: "Controls whether plugin-owned trace lines are shown for the session.",
            currentValue: (0, string_coerce_js_1.normalizeOptionalString)(row.traceLevel) || "off",
            values: ["off", "on"],
        }),
        buildSelectConfigOption({
            id: ACP_REASONING_LEVEL_CONFIG_ID,
            name: "Reasoning stream",
            description: "Controls whether reasoning-capable models emit reasoning text for the session.",
            currentValue: (0, string_coerce_js_1.normalizeOptionalString)(row.reasoningLevel) || "off",
            values: ["off", "on", "stream"],
        }),
        buildSelectConfigOption({
            id: ACP_RESPONSE_USAGE_CONFIG_ID,
            name: "Usage detail",
            description: "Controls how much usage information OpenClaw attaches to responses for the session.",
            currentValue: (0, string_coerce_js_1.normalizeOptionalString)(row.responseUsage) || "off",
            values: ["off", "tokens", "full"],
        }),
        buildSelectConfigOption({
            id: ACP_ELEVATED_LEVEL_CONFIG_ID,
            name: "Elevated actions",
            description: "Controls how aggressively the session allows elevated execution behavior.",
            currentValue: (0, string_coerce_js_1.normalizeOptionalString)(row.elevatedLevel) || "off",
            values: ["off", "on", "ask", "full"],
        }),
    ];
    return { configOptions, modes };
}
function extractReplayChunks(message) {
    const role = typeof message.role === "string" ? message.role : "";
    if (role !== "user" && role !== "assistant") {
        return [];
    }
    if (typeof message.content === "string") {
        return message.content.length > 0
            ? [
                {
                    sessionUpdate: role === "user" ? "user_message_chunk" : "agent_message_chunk",
                    text: message.content,
                },
            ]
            : [];
    }
    if (!Array.isArray(message.content)) {
        return [];
    }
    const replayChunks = [];
    for (const block of message.content) {
        if (!block || typeof block !== "object" || Array.isArray(block)) {
            continue;
        }
        const typedBlock = block;
        if (typedBlock.type === "text" && typeof typedBlock.text === "string" && typedBlock.text) {
            replayChunks.push({
                sessionUpdate: role === "user" ? "user_message_chunk" : "agent_message_chunk",
                text: typedBlock.text,
            });
            continue;
        }
        if (role === "assistant" &&
            typedBlock.type === "thinking" &&
            typeof typedBlock.thinking === "string" &&
            typedBlock.thinking) {
            replayChunks.push({
                sessionUpdate: "agent_thought_chunk",
                text: typedBlock.thinking,
            });
        }
    }
    return replayChunks;
}
function buildSessionMetadata(params) {
    const title = (0, string_coerce_js_1.normalizeOptionalString)(params.row?.derivedTitle) ||
        (0, string_coerce_js_1.normalizeOptionalString)(params.row?.displayName) ||
        (0, string_coerce_js_1.normalizeOptionalString)(params.row?.label) ||
        params.sessionKey;
    const updatedAt = typeof params.row?.updatedAt === "number" && Number.isFinite(params.row.updatedAt)
        ? new Date(params.row.updatedAt).toISOString()
        : null;
    return { title, updatedAt };
}
function buildSessionUsageSnapshot(row) {
    const totalTokens = row?.totalTokens;
    const contextTokens = row?.contextTokens;
    if (row?.totalTokensFresh !== true ||
        typeof totalTokens !== "number" ||
        !Number.isFinite(totalTokens) ||
        typeof contextTokens !== "number" ||
        !Number.isFinite(contextTokens) ||
        contextTokens <= 0) {
        return undefined;
    }
    const size = Math.max(0, Math.floor(contextTokens));
    const used = Math.max(0, Math.min(Math.floor(totalTokens), size));
    return { size, used };
}
function buildSystemInputProvenance(originSessionId) {
    return {
        kind: "external_user",
        originSessionId,
        sourceChannel: "acp",
        sourceTool: "openclaw_acp",
    };
}
function buildSystemProvenanceReceipt(params) {
    return [
        "[Source Receipt]",
        "bridge=openclaw-acp",
        `originHost=${node_os_1.default.hostname()}`,
        `originCwd=${(0, utils_js_1.shortenHomePath)(params.cwd)}`,
        `acpSessionId=${params.sessionId}`,
        `originSessionId=${params.sessionId}`,
        `targetSession=${params.sessionKey}`,
        "[/Source Receipt]",
    ].join("\n");
}
class AcpGatewayAgent {
    getPendingPrompt(sessionId, runId) {
        const pending = this.pendingPrompts.get(sessionId);
        if (pending?.idempotencyKey !== runId) {
            return undefined;
        }
        return pending;
    }
    constructor(connection, gateway, opts = {}) {
        this.pendingPrompts = new Map();
        this.disconnectTimer = null;
        this.activeDisconnectContext = null;
        this.disconnectGeneration = 0;
        this.connection = connection;
        this.gateway = gateway;
        this.opts = opts;
        this.log = opts.verbose ? (msg) => process.stderr.write(`[acp] ${msg}\n`) : () => { };
        this.sessionStore = opts.sessionStore ?? session_js_1.defaultAcpSessionStore;
        this.sessionCreateRateLimiter = (0, fixed_window_rate_limit_js_1.createFixedWindowRateLimiter)({
            maxRequests: Math.max(1, opts.sessionCreateRateLimit?.maxRequests ?? SESSION_CREATE_RATE_LIMIT_DEFAULT_MAX_REQUESTS),
            windowMs: Math.max(1000, opts.sessionCreateRateLimit?.windowMs ?? SESSION_CREATE_RATE_LIMIT_DEFAULT_WINDOW_MS),
        });
    }
    start() {
        this.log("ready");
    }
    handleGatewayReconnect() {
        this.log("gateway reconnected");
        const disconnectContext = this.activeDisconnectContext;
        this.activeDisconnectContext = null;
        if (!disconnectContext) {
            return;
        }
        void this.reconcilePendingPrompts(disconnectContext.generation, false);
    }
    handleGatewayDisconnect(reason) {
        this.log(`gateway disconnected: ${reason}`);
        const disconnectContext = {
            generation: this.disconnectGeneration + 1,
            reason,
        };
        this.disconnectGeneration = disconnectContext.generation;
        this.activeDisconnectContext = disconnectContext;
        if (this.pendingPrompts.size === 0) {
            return;
        }
        for (const pending of this.pendingPrompts.values()) {
            pending.disconnectContext = disconnectContext;
        }
        this.armDisconnectTimer(disconnectContext);
    }
    async handleGatewayEvent(evt) {
        if (evt.event === "chat") {
            await this.handleChatEvent(evt);
            return;
        }
        if (evt.event === "agent") {
            await this.handleAgentEvent(evt);
        }
    }
    async initialize(_params) {
        return {
            protocolVersion: sdk_1.PROTOCOL_VERSION,
            agentCapabilities: {
                loadSession: true,
                promptCapabilities: {
                    image: true,
                    audio: false,
                    embeddedContext: true,
                },
                mcpCapabilities: {
                    http: false,
                    sse: false,
                },
                sessionCapabilities: {
                    list: {},
                },
            },
            agentInfo: types_js_1.ACP_AGENT_INFO,
            authMethods: [],
        };
    }
    async newSession(params) {
        this.assertSupportedSessionSetup(params.mcpServers);
        this.enforceSessionCreateRateLimit("newSession");
        const sessionId = (0, node_crypto_1.randomUUID)();
        const meta = (0, session_mapper_js_1.parseSessionMeta)(params._meta);
        const sessionKey = await this.resolveSessionKeyFromMeta({
            meta,
            fallbackKey: `acp:${sessionId}`,
        });
        const session = this.sessionStore.createSession({
            sessionId,
            sessionKey,
            cwd: params.cwd,
        });
        this.log(`newSession: ${session.sessionId} -> ${session.sessionKey}`);
        const sessionSnapshot = await this.getSessionSnapshot(session.sessionKey);
        await this.sendSessionSnapshotUpdate(session.sessionId, sessionSnapshot, {
            includeControls: false,
        });
        await this.sendAvailableCommands(session.sessionId);
        const { configOptions, modes } = sessionSnapshot;
        return {
            sessionId: session.sessionId,
            configOptions,
            modes,
        };
    }
    async loadSession(params) {
        this.assertSupportedSessionSetup(params.mcpServers);
        if (!this.sessionStore.hasSession(params.sessionId)) {
            this.enforceSessionCreateRateLimit("loadSession");
        }
        const meta = (0, session_mapper_js_1.parseSessionMeta)(params._meta);
        const sessionKey = await this.resolveSessionKeyFromMeta({
            meta,
            fallbackKey: params.sessionId,
        });
        const session = this.sessionStore.createSession({
            sessionId: params.sessionId,
            sessionKey,
            cwd: params.cwd,
        });
        this.log(`loadSession: ${session.sessionId} -> ${session.sessionKey}`);
        const [sessionSnapshot, transcript] = await Promise.all([
            this.getSessionSnapshot(session.sessionKey),
            this.getSessionTranscript(session.sessionKey).catch((err) => {
                this.log(`session transcript fallback for ${session.sessionKey}: ${String(err)}`);
                return [];
            }),
        ]);
        await this.replaySessionTranscript(session.sessionId, transcript);
        await this.sendSessionSnapshotUpdate(session.sessionId, sessionSnapshot, {
            includeControls: false,
        });
        await this.sendAvailableCommands(session.sessionId);
        const { configOptions, modes } = sessionSnapshot;
        return { configOptions, modes };
    }
    async unstable_listSessions(params) {
        const limit = (0, meta_js_1.readNumber)(params._meta, ["limit"]) ?? 100;
        const result = await this.gateway.request("sessions.list", { limit });
        const cwd = params.cwd ?? process.cwd();
        return {
            sessions: result.sessions.map((session) => ({
                sessionId: session.key,
                cwd,
                title: session.displayName ?? session.label ?? session.key,
                updatedAt: session.updatedAt ? new Date(session.updatedAt).toISOString() : undefined,
                _meta: {
                    sessionKey: session.key,
                    kind: session.kind,
                    channel: session.channel,
                },
            })),
            nextCursor: null,
        };
    }
    async authenticate(_params) {
        return {};
    }
    async setSessionMode(params) {
        const session = this.sessionStore.getSession(params.sessionId);
        if (!session) {
            throw new Error(`Session ${params.sessionId} not found`);
        }
        if (!params.modeId) {
            return {};
        }
        try {
            await this.gateway.request("sessions.patch", {
                key: session.sessionKey,
                thinkingLevel: params.modeId,
            });
            this.log(`setSessionMode: ${session.sessionId} -> ${params.modeId}`);
            const sessionSnapshot = await this.getSessionSnapshot(session.sessionKey, {
                thinkingLevel: params.modeId,
            });
            await this.sendSessionSnapshotUpdate(session.sessionId, sessionSnapshot, {
                includeControls: true,
            });
        }
        catch (err) {
            this.log(`setSessionMode error: ${String(err)}`);
            throw err instanceof Error ? err : new Error(String(err));
        }
        return {};
    }
    async setSessionConfigOption(params) {
        const session = this.sessionStore.getSession(params.sessionId);
        if (!session) {
            throw new Error(`Session ${params.sessionId} not found`);
        }
        const sessionPatch = this.resolveSessionConfigPatch(params.configId, params.value);
        try {
            await this.gateway.request("sessions.patch", {
                key: session.sessionKey,
                ...sessionPatch.patch,
            });
            this.log(`setSessionConfigOption: ${session.sessionId} -> ${params.configId}=${params.value}`);
            const sessionSnapshot = await this.getSessionSnapshot(session.sessionKey, sessionPatch.overrides);
            await this.sendSessionSnapshotUpdate(session.sessionId, sessionSnapshot, {
                includeControls: true,
            });
            return {
                configOptions: sessionSnapshot.configOptions,
            };
        }
        catch (err) {
            this.log(`setSessionConfigOption error: ${String(err)}`);
            throw err instanceof Error ? err : new Error(String(err));
        }
    }
    async prompt(params) {
        const session = this.sessionStore.getSession(params.sessionId);
        if (!session) {
            throw new Error(`Session ${params.sessionId} not found`);
        }
        if (session.abortController) {
            this.sessionStore.cancelActiveRun(params.sessionId);
        }
        const meta = (0, session_mapper_js_1.parseSessionMeta)(params._meta);
        // Pass MAX_PROMPT_BYTES so extractTextFromPrompt rejects oversized content
        // block-by-block, before the full string is ever assembled in memory (CWE-400)
        const userText = (0, event_mapper_js_1.extractTextFromPrompt)(params.prompt, MAX_PROMPT_BYTES);
        const attachments = (0, event_mapper_js_1.extractAttachmentsFromPrompt)(params.prompt);
        const prefixCwd = meta.prefixCwd ?? this.opts.prefixCwd ?? true;
        const displayCwd = (0, utils_js_1.shortenHomePath)(session.cwd);
        const message = prefixCwd ? `[Working directory: ${displayCwd}]\n\n${userText}` : userText;
        const provenanceMode = this.opts.provenanceMode ?? "off";
        const systemInputProvenance = provenanceMode === "off" ? undefined : buildSystemInputProvenance(params.sessionId);
        const systemProvenanceReceipt = provenanceMode === "meta+receipt"
            ? buildSystemProvenanceReceipt({
                cwd: session.cwd,
                sessionId: params.sessionId,
                sessionKey: session.sessionKey,
            })
            : undefined;
        // Defense-in-depth: also check the final assembled message (includes cwd prefix)
        if (Buffer.byteLength(message, "utf-8") > MAX_PROMPT_BYTES) {
            throw new Error(`Prompt exceeds maximum allowed size of ${MAX_PROMPT_BYTES} bytes`);
        }
        const abortController = new AbortController();
        const runId = (0, node_crypto_1.randomUUID)();
        this.sessionStore.setActiveRun(params.sessionId, runId, abortController);
        const requestParams = {
            sessionKey: session.sessionKey,
            message,
            attachments: attachments.length > 0 ? attachments : undefined,
            idempotencyKey: runId,
            thinking: (0, meta_js_1.readString)(params._meta, ["thinking", "thinkingLevel"]),
            deliver: (0, meta_js_1.readBool)(params._meta, ["deliver"]),
            timeoutMs: (0, meta_js_1.readNumber)(params._meta, ["timeoutMs"]),
        };
        return new Promise((resolve, reject) => {
            this.pendingPrompts.set(params.sessionId, {
                sessionId: params.sessionId,
                sessionKey: session.sessionKey,
                idempotencyKey: runId,
                disconnectContext: this.activeDisconnectContext ?? undefined,
                resolve,
                reject,
            });
            if (this.activeDisconnectContext && !this.disconnectTimer) {
                this.armDisconnectTimer(this.activeDisconnectContext);
            }
            const sendWithProvenanceFallback = async () => {
                try {
                    await this.gateway.request("chat.send", {
                        ...requestParams,
                        systemInputProvenance,
                        systemProvenanceReceipt,
                    }, { timeoutMs: null });
                    const pending = this.getPendingPrompt(params.sessionId, runId);
                    if (pending) {
                        pending.sendAccepted = true;
                    }
                }
                catch (err) {
                    if ((systemInputProvenance || systemProvenanceReceipt) &&
                        isAdminScopeProvenanceRejection(err)) {
                        await this.gateway.request("chat.send", requestParams, { timeoutMs: null });
                        const pending = this.getPendingPrompt(params.sessionId, runId);
                        if (pending) {
                            pending.sendAccepted = true;
                        }
                        return;
                    }
                    throw err;
                }
            };
            void sendWithProvenanceFallback().catch((err) => {
                if (isGatewayCloseError(err) && this.getPendingPrompt(params.sessionId, runId)) {
                    return;
                }
                this.pendingPrompts.delete(params.sessionId);
                this.sessionStore.clearActiveRun(params.sessionId);
                if (this.pendingPrompts.size === 0) {
                    this.clearDisconnectTimer();
                }
                reject(err instanceof Error ? err : new Error(String(err)));
            });
        });
    }
    async cancel(params) {
        const session = this.sessionStore.getSession(params.sessionId);
        if (!session) {
            return;
        }
        // Capture runId before cancelActiveRun clears session.activeRunId.
        const activeRunId = session.activeRunId;
        this.sessionStore.cancelActiveRun(params.sessionId);
        const pending = this.pendingPrompts.get(params.sessionId);
        const scopedRunId = activeRunId ?? pending?.idempotencyKey;
        if (!scopedRunId) {
            return;
        }
        try {
            await this.gateway.request("chat.abort", {
                sessionKey: session.sessionKey,
                runId: scopedRunId,
            });
        }
        catch (err) {
            this.log(`cancel error: ${String(err)}`);
        }
        if (pending) {
            this.pendingPrompts.delete(params.sessionId);
            if (this.pendingPrompts.size === 0) {
                this.clearDisconnectTimer();
            }
            pending.resolve({ stopReason: "cancelled" });
        }
    }
    async resolveSessionKeyFromMeta(params) {
        const sessionKey = await (0, session_mapper_js_1.resolveSessionKey)({
            meta: params.meta,
            fallbackKey: params.fallbackKey,
            gateway: this.gateway,
            opts: this.opts,
        });
        await (0, session_mapper_js_1.resetSessionIfNeeded)({
            meta: params.meta,
            sessionKey,
            gateway: this.gateway,
            opts: this.opts,
        });
        return sessionKey;
    }
    async handleAgentEvent(evt) {
        const payload = evt.payload;
        if (!payload) {
            return;
        }
        const stream = payload.stream;
        const runId = payload.runId;
        const data = payload.data;
        const sessionKey = payload.sessionKey;
        if (!stream || !data || !sessionKey) {
            return;
        }
        if (stream !== "tool") {
            return;
        }
        const phase = data.phase;
        const name = data.name;
        const toolCallId = data.toolCallId;
        if (!toolCallId) {
            return;
        }
        const pending = this.findPendingBySessionKey(sessionKey, runId);
        if (!pending) {
            return;
        }
        if (phase === "start") {
            if (!pending.toolCalls) {
                pending.toolCalls = new Map();
            }
            if (pending.toolCalls.has(toolCallId)) {
                return;
            }
            const args = data.args;
            const title = (0, event_mapper_js_1.formatToolTitle)(name, args);
            const kind = (0, event_mapper_js_1.inferToolKind)(name);
            const locations = (0, event_mapper_js_1.extractToolCallLocations)(args);
            pending.toolCalls.set(toolCallId, {
                title,
                kind,
                rawInput: args,
                locations,
            });
            await this.connection.sessionUpdate({
                sessionId: pending.sessionId,
                update: {
                    sessionUpdate: "tool_call",
                    toolCallId,
                    title,
                    status: "in_progress",
                    rawInput: args,
                    kind,
                    locations,
                },
            });
            return;
        }
        if (phase === "update") {
            const toolState = pending.toolCalls?.get(toolCallId);
            const partialResult = data.partialResult;
            await this.connection.sessionUpdate({
                sessionId: pending.sessionId,
                update: {
                    sessionUpdate: "tool_call_update",
                    toolCallId,
                    status: "in_progress",
                    rawOutput: partialResult,
                    content: (0, event_mapper_js_1.extractToolCallContent)(partialResult),
                    locations: (0, event_mapper_js_1.extractToolCallLocations)(toolState?.locations, partialResult),
                },
            });
            return;
        }
        if (phase === "result") {
            const isError = Boolean(data.isError);
            const toolState = pending.toolCalls?.get(toolCallId);
            pending.toolCalls?.delete(toolCallId);
            await this.connection.sessionUpdate({
                sessionId: pending.sessionId,
                update: {
                    sessionUpdate: "tool_call_update",
                    toolCallId,
                    status: isError ? "failed" : "completed",
                    rawOutput: data.result,
                    content: (0, event_mapper_js_1.extractToolCallContent)(data.result),
                    locations: (0, event_mapper_js_1.extractToolCallLocations)(toolState?.locations, data.result),
                },
            });
        }
    }
    async handleChatEvent(evt) {
        const payload = evt.payload;
        if (!payload) {
            return;
        }
        const sessionKey = payload.sessionKey;
        const state = payload.state;
        const runId = payload.runId;
        const messageData = payload.message;
        if (!sessionKey || !state) {
            return;
        }
        const pending = this.findPendingBySessionKey(sessionKey, runId);
        if (!pending) {
            return;
        }
        const shouldHandleMessageSnapshot = messageData && (state === "delta" || state === "final");
        if (shouldHandleMessageSnapshot) {
            // Gateway chat events can carry the latest full assistant snapshot on both
            // incremental updates and the terminal final event. Process the snapshot
            // first so ACP clients never drop the last visible assistant text.
            await this.handleDeltaEvent(pending.sessionId, messageData);
            if (state === "delta") {
                return;
            }
        }
        if (state === "final") {
            const rawStopReason = payload.stopReason;
            const stopReason = rawStopReason === "max_tokens" ? "max_tokens" : "end_turn";
            await this.finishPrompt(pending.sessionId, pending, stopReason);
            return;
        }
        if (state === "aborted") {
            await this.finishPrompt(pending.sessionId, pending, "cancelled");
            return;
        }
        if (state === "error") {
            const errorKind = payload.errorKind;
            const stopReason = errorKind === "refusal" ? "refusal" : "end_turn";
            void this.finishPrompt(pending.sessionId, pending, stopReason);
        }
    }
    async handleDeltaEvent(sessionId, messageData) {
        const content = messageData.content;
        const pending = this.pendingPrompts.get(sessionId);
        if (!pending) {
            return;
        }
        const fullThought = content
            ?.filter((block) => block?.type === "thinking")
            .map((block) => block.thinking ?? "")
            .join("\n")
            .trimEnd();
        const sentThoughtSoFar = pending.sentThoughtLength ?? 0;
        if (fullThought && fullThought.length > sentThoughtSoFar) {
            const newThought = fullThought.slice(sentThoughtSoFar);
            pending.sentThoughtLength = fullThought.length;
            pending.sentThought = fullThought;
            await this.connection.sessionUpdate({
                sessionId,
                update: {
                    sessionUpdate: "agent_thought_chunk",
                    content: { type: "text", text: newThought },
                },
            });
        }
        const fullText = content
            ?.filter((block) => block?.type === "text")
            .map((block) => block.text ?? "")
            .join("\n")
            .trimEnd();
        const sentSoFar = pending.sentTextLength ?? 0;
        if (!fullText || fullText.length <= sentSoFar) {
            return;
        }
        const newText = fullText.slice(sentSoFar);
        pending.sentTextLength = fullText.length;
        pending.sentText = fullText;
        await this.connection.sessionUpdate({
            sessionId,
            update: {
                sessionUpdate: "agent_message_chunk",
                content: { type: "text", text: newText },
            },
        });
    }
    async finishPrompt(sessionId, pending, stopReason) {
        this.pendingPrompts.delete(sessionId);
        this.sessionStore.clearActiveRun(sessionId);
        if (this.pendingPrompts.size === 0) {
            this.clearDisconnectTimer();
        }
        const sessionSnapshot = await this.getSessionSnapshot(pending.sessionKey);
        try {
            await this.sendSessionSnapshotUpdate(sessionId, sessionSnapshot, {
                includeControls: false,
            });
        }
        catch (err) {
            this.log(`session snapshot update failed for ${sessionId}: ${String(err)}`);
        }
        pending.resolve({ stopReason });
    }
    findPendingBySessionKey(sessionKey, runId) {
        for (const pending of this.pendingPrompts.values()) {
            if (pending.sessionKey !== sessionKey) {
                continue;
            }
            if (runId && pending.idempotencyKey !== runId) {
                continue;
            }
            return pending;
        }
        return undefined;
    }
    clearDisconnectTimer() {
        if (!this.disconnectTimer) {
            return;
        }
        clearTimeout(this.disconnectTimer);
        this.disconnectTimer = null;
    }
    armDisconnectTimer(disconnectContext) {
        this.clearDisconnectTimer();
        this.disconnectTimer = setTimeout(() => {
            this.disconnectTimer = null;
            void this.reconcilePendingPrompts(disconnectContext.generation, true);
        }, ACP_GATEWAY_DISCONNECT_GRACE_MS);
        this.disconnectTimer.unref?.();
    }
    rejectPendingPrompt(pending, error) {
        const currentPending = this.getPendingPrompt(pending.sessionId, pending.idempotencyKey);
        if (currentPending !== pending) {
            return;
        }
        this.pendingPrompts.delete(pending.sessionId);
        this.sessionStore.clearActiveRun(pending.sessionId);
        if (this.pendingPrompts.size === 0) {
            this.clearDisconnectTimer();
        }
        pending.reject(error);
    }
    clearPendingDisconnectState(pending, disconnectContext) {
        if (pending.disconnectContext !== disconnectContext) {
            return;
        }
        pending.disconnectContext = undefined;
    }
    shouldRejectPendingAtDisconnectDeadline(pending, disconnectContext) {
        return (pending.disconnectContext === disconnectContext &&
            (!pending.sendAccepted ||
                this.activeDisconnectContext?.generation === disconnectContext.generation));
    }
    async reconcilePendingPrompts(observedDisconnectGeneration, deadlineExpired) {
        if (this.pendingPrompts.size === 0) {
            if (this.disconnectGeneration === observedDisconnectGeneration) {
                this.clearDisconnectTimer();
            }
            return;
        }
        const pendingEntries = [...this.pendingPrompts.entries()];
        let keepDisconnectTimer = false;
        for (const [sessionId, pending] of pendingEntries) {
            if (this.pendingPrompts.get(sessionId) !== pending) {
                continue;
            }
            if (pending.disconnectContext?.generation !== observedDisconnectGeneration) {
                continue;
            }
            const shouldKeepPending = await this.reconcilePendingPrompt(sessionId, pending, deadlineExpired);
            if (shouldKeepPending) {
                keepDisconnectTimer = true;
            }
        }
        if (!keepDisconnectTimer && this.disconnectGeneration === observedDisconnectGeneration) {
            this.clearDisconnectTimer();
        }
    }
    async reconcilePendingPrompt(sessionId, pending, deadlineExpired) {
        const disconnectContext = pending.disconnectContext;
        if (!disconnectContext) {
            return false;
        }
        let result;
        try {
            result = await this.gateway.request("agent.wait", {
                runId: pending.idempotencyKey,
                timeoutMs: 0,
            }, { timeoutMs: null });
        }
        catch (err) {
            this.log(`agent.wait reconcile failed for ${pending.idempotencyKey}: ${String(err)}`);
            if (deadlineExpired) {
                if (this.shouldRejectPendingAtDisconnectDeadline(pending, disconnectContext)) {
                    this.rejectPendingPrompt(pending, new Error(`Gateway disconnected: ${disconnectContext.reason}`));
                    return false;
                }
                this.clearPendingDisconnectState(pending, disconnectContext);
                return false;
            }
            return true;
        }
        const currentPending = this.getPendingPrompt(sessionId, pending.idempotencyKey);
        if (!currentPending) {
            return false;
        }
        if (result?.status === "ok") {
            await this.finishPrompt(sessionId, currentPending, "end_turn");
            return false;
        }
        if (result?.status === "error") {
            void this.finishPrompt(sessionId, currentPending, "end_turn");
            return false;
        }
        if (deadlineExpired) {
            if (this.shouldRejectPendingAtDisconnectDeadline(currentPending, disconnectContext)) {
                const currentDisconnectContext = currentPending.disconnectContext;
                if (!currentDisconnectContext) {
                    return false;
                }
                this.rejectPendingPrompt(currentPending, new Error(`Gateway disconnected: ${currentDisconnectContext.reason}`));
                return false;
            }
            this.clearPendingDisconnectState(currentPending, disconnectContext);
            return false;
        }
        return true;
    }
    async sendAvailableCommands(sessionId) {
        await this.connection.sessionUpdate({
            sessionId,
            update: {
                sessionUpdate: "available_commands_update",
                availableCommands: (0, commands_js_1.getAvailableCommands)(),
            },
        });
    }
    async getSessionSnapshot(sessionKey, overrides) {
        try {
            const row = await this.getGatewaySessionRow(sessionKey);
            return {
                ...buildSessionPresentation({ row, overrides }),
                metadata: buildSessionMetadata({ row, sessionKey }),
                usage: buildSessionUsageSnapshot(row),
            };
        }
        catch (err) {
            this.log(`session presentation fallback for ${sessionKey}: ${String(err)}`);
            return {
                ...buildSessionPresentation({ overrides }),
                metadata: buildSessionMetadata({ sessionKey }),
            };
        }
    }
    async getGatewaySessionRow(sessionKey) {
        const result = await this.gateway.request("sessions.list", {
            limit: 200,
            search: sessionKey,
            includeDerivedTitles: true,
        });
        const session = result.sessions.find((entry) => entry.key === sessionKey);
        if (!session) {
            return undefined;
        }
        return {
            displayName: session.displayName,
            label: session.label,
            derivedTitle: session.derivedTitle,
            updatedAt: session.updatedAt,
            thinkingLevel: session.thinkingLevel,
            modelProvider: session.modelProvider,
            model: session.model,
            fastMode: session.fastMode,
            verboseLevel: session.verboseLevel,
            traceLevel: session.traceLevel,
            reasoningLevel: session.reasoningLevel,
            responseUsage: session.responseUsage,
            elevatedLevel: session.elevatedLevel,
            totalTokens: session.totalTokens,
            totalTokensFresh: session.totalTokensFresh,
            contextTokens: session.contextTokens,
        };
    }
    resolveSessionConfigPatch(configId, value) {
        if (typeof value !== "string") {
            throw new Error(`ACP bridge does not support non-string session config option values for "${configId}".`);
        }
        switch (configId) {
            case ACP_THOUGHT_LEVEL_CONFIG_ID:
                return {
                    patch: { thinkingLevel: value },
                    overrides: { thinkingLevel: value },
                };
            case ACP_FAST_MODE_CONFIG_ID:
                return {
                    patch: { fastMode: value === "on" },
                    overrides: { fastMode: value === "on" },
                };
            case ACP_VERBOSE_LEVEL_CONFIG_ID:
                return {
                    patch: { verboseLevel: value },
                    overrides: { verboseLevel: value },
                };
            case ACP_TRACE_LEVEL_CONFIG_ID:
                return {
                    patch: { traceLevel: value },
                    overrides: { traceLevel: value },
                };
            case ACP_REASONING_LEVEL_CONFIG_ID:
                return {
                    patch: { reasoningLevel: value },
                    overrides: { reasoningLevel: value },
                };
            case ACP_RESPONSE_USAGE_CONFIG_ID:
                return {
                    patch: { responseUsage: value },
                    overrides: { responseUsage: value },
                };
            case ACP_ELEVATED_LEVEL_CONFIG_ID:
                return {
                    patch: { elevatedLevel: value },
                    overrides: { elevatedLevel: value },
                };
            default:
                throw new Error(`ACP bridge mode does not support session config option "${configId}".`);
        }
    }
    async getSessionTranscript(sessionKey) {
        const result = await this.gateway.request("sessions.get", {
            key: sessionKey,
            limit: ACP_LOAD_SESSION_REPLAY_LIMIT,
        });
        if (!Array.isArray(result.messages)) {
            return [];
        }
        return result.messages;
    }
    async replaySessionTranscript(sessionId, transcript) {
        for (const message of transcript) {
            const replayChunks = extractReplayChunks(message);
            for (const chunk of replayChunks) {
                await this.connection.sessionUpdate({
                    sessionId,
                    update: {
                        sessionUpdate: chunk.sessionUpdate,
                        content: { type: "text", text: chunk.text },
                    },
                });
            }
        }
    }
    async sendSessionSnapshotUpdate(sessionId, sessionSnapshot, options) {
        if (options.includeControls) {
            await this.connection.sessionUpdate({
                sessionId,
                update: {
                    sessionUpdate: "current_mode_update",
                    currentModeId: sessionSnapshot.modes.currentModeId,
                },
            });
            await this.connection.sessionUpdate({
                sessionId,
                update: {
                    sessionUpdate: "config_option_update",
                    configOptions: sessionSnapshot.configOptions,
                },
            });
        }
        if (sessionSnapshot.metadata) {
            await this.connection.sessionUpdate({
                sessionId,
                update: {
                    sessionUpdate: "session_info_update",
                    ...sessionSnapshot.metadata,
                },
            });
        }
        if (sessionSnapshot.usage) {
            await this.connection.sessionUpdate({
                sessionId,
                update: {
                    sessionUpdate: "usage_update",
                    used: sessionSnapshot.usage.used,
                    size: sessionSnapshot.usage.size,
                    _meta: {
                        source: "gateway-session-store",
                        approximate: true,
                    },
                },
            });
        }
    }
    assertSupportedSessionSetup(mcpServers) {
        if (mcpServers.length === 0) {
            return;
        }
        throw new Error("ACP bridge mode does not support per-session MCP servers. Configure MCP on the OpenClaw gateway or agent instead.");
    }
    enforceSessionCreateRateLimit(method) {
        const budget = this.sessionCreateRateLimiter.consume();
        if (budget.allowed) {
            return;
        }
        throw new Error(`ACP session creation rate limit exceeded for ${method}; retry after ${Math.ceil(budget.retryAfterMs / 1000)}s.`);
    }
}
exports.AcpGatewayAgent = AcpGatewayAgent;
