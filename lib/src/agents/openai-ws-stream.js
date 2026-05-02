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
exports.__testing = exports.planTurnInput = exports.convertTools = exports.convertMessagesToInputItems = exports.buildAssistantMessageFromResponse = void 0;
exports.releaseWsSession = releaseWsSession;
exports.hasWsSession = hasWsSession;
exports.createOpenAIWebSocketStreamFn = createOpenAIWebSocketStreamFn;
const node_crypto_1 = require("node:crypto");
const piAi = __importStar(require("@mariozechner/pi-ai"));
/**
 * OpenAI WebSocket StreamFn Integration
 *
 * Wraps `OpenAIWebSocketManager` in a `StreamFn` that can be plugged into the
 * pi-embedded-runner agent in place of the default `streamSimple` HTTP function.
 *
 * Key behaviours:
 *  - Per-session `OpenAIWebSocketManager` (keyed by sessionId)
 *  - Tracks `previous_response_id` to send only incremental tool-result inputs
 *  - Falls back to `streamSimple` (HTTP) if the WebSocket connection fails
 *  - Cleanup helpers for releasing sessions after the run completes
 *
 * Complexity budget & risk mitigation:
 *  - **Transport aware**: respects `transport` (`auto` | `websocket` | `sse`)
 *  - **Transparent fallback in `auto` mode**: connect/send failures fall back to
 *    the existing HTTP `streamSimple`; forced `websocket` mode surfaces WS errors
 *  - **Zero shared state**: per-session registry; session cleanup on dispose prevents leaks
 *  - **Full parity**: all generation options (temperature, top_p, max_output_tokens,
 *    tool_choice, reasoning) forwarded identically to the HTTP path
 *
 * @see src/agents/openai-ws-connection.ts for the connection manager
 */
const errors_js_1 = require("../infra/errors.js");
const provider_runtime_js_1 = require("../plugins/provider-runtime.js");
const chat_message_content_js_1 = require("../shared/chat-message-content.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const openai_tool_schema_js_1 = require("./openai-tool-schema.js");
const openai_ws_connection_js_1 = require("./openai-ws-connection.js");
const openai_ws_message_conversion_js_1 = require("./openai-ws-message-conversion.js");
const openai_ws_request_js_1 = require("./openai-ws-request.js");
const logger_js_1 = require("./pi-embedded-runner/logger.js");
const provider_id_js_1 = require("./provider-id.js");
const provider_transport_stream_js_1 = require("./provider-transport-stream.js");
const stream_message_shared_js_1 = require("./stream-message-shared.js");
const system_prompt_cache_boundary_js_1 = require("./system-prompt-cache-boundary.js");
const transport_stream_shared_js_1 = require("./transport-stream-shared.js");
function resolveOpenAIWebSocketStrictToolSetting(model) {
    return (0, openai_tool_schema_js_1.resolveOpenAIStrictToolSetting)(model, {
        transport: "websocket",
        supportsStrictMode: model.compat && typeof model.compat === "object"
            ? model.compat.supportsStrictMode
            : undefined,
    });
}
/** Module-level registry: sessionId → WsSession */
const wsRegistry = new Map();
const defaultOpenAIWsStreamDeps = {
    createManager: (options) => new openai_ws_connection_js_1.OpenAIWebSocketManager(options),
    createHttpFallbackStreamFn: (model) => (0, provider_transport_stream_js_1.createBoundaryAwareStreamFnForModel)(model),
    streamSimple: (...args) => piAi.streamSimple(...args),
};
let openAIWsStreamDeps = defaultOpenAIWsStreamDeps;
class LocalAssistantMessageEventStream {
    constructor() {
        this.queue = [];
        this.waiting = [];
        this.done = false;
        this.finalResultPromise = new Promise((resolve) => {
            this.resolveFinalResult = resolve;
        });
    }
    push(event) {
        if (this.done) {
            return;
        }
        if (event.type === "done") {
            this.done = true;
            this.resolveFinalResult(event.message);
        }
        else if (event.type === "error") {
            this.done = true;
            this.resolveFinalResult(event.error);
        }
        const waiter = this.waiting.shift();
        if (waiter) {
            waiter({ value: event, done: false });
            return;
        }
        this.queue.push(event);
    }
    end(result) {
        this.done = true;
        if (result) {
            this.resolveFinalResult(result);
        }
        while (this.waiting.length > 0) {
            const waiter = this.waiting.shift();
            waiter?.({ value: undefined, done: true });
        }
    }
    async *[Symbol.asyncIterator]() {
        while (true) {
            if (this.queue.length > 0) {
                yield this.queue.shift();
                continue;
            }
            if (this.done) {
                return;
            }
            const result = await new Promise((resolve) => {
                this.waiting.push(resolve);
            });
            if (result.done) {
                return;
            }
            yield result.value;
        }
    }
    result() {
        return this.finalResultPromise;
    }
}
function createEventStream() {
    return typeof piAi.createAssistantMessageEventStream === "function"
        ? piAi.createAssistantMessageEventStream()
        : new LocalAssistantMessageEventStream();
}
// ─────────────────────────────────────────────────────────────────────────────
// Public registry helpers
// ─────────────────────────────────────────────────────────────────────────────
/**
 * Release and close the WebSocket session for the given sessionId.
 * Call this after the agent run completes to free the connection.
 */
function releaseWsSession(sessionId) {
    const session = wsRegistry.get(sessionId);
    if (session) {
        try {
            session.manager.close();
        }
        catch {
            // Ignore close errors — connection may already be gone.
        }
        wsRegistry.delete(sessionId);
    }
}
/**
 * Returns true if a live WebSocket session exists for the given sessionId.
 */
function hasWsSession(sessionId) {
    const s = wsRegistry.get(sessionId);
    return !!(s && !s.broken && s.manager.isConnected());
}
var openai_ws_message_conversion_js_2 = require("./openai-ws-message-conversion.js");
Object.defineProperty(exports, "buildAssistantMessageFromResponse", { enumerable: true, get: function () { return openai_ws_message_conversion_js_2.buildAssistantMessageFromResponse; } });
Object.defineProperty(exports, "convertMessagesToInputItems", { enumerable: true, get: function () { return openai_ws_message_conversion_js_2.convertMessagesToInputItems; } });
Object.defineProperty(exports, "convertTools", { enumerable: true, get: function () { return openai_ws_message_conversion_js_2.convertTools; } });
Object.defineProperty(exports, "planTurnInput", { enumerable: true, get: function () { return openai_ws_message_conversion_js_2.planTurnInput; } });
const WARM_UP_TIMEOUT_MS = 8000;
const MAX_AUTO_WS_RUNTIME_RETRIES = 1;
const DEFAULT_WS_DEGRADE_COOLDOWN_MS = 60000;
let wsDegradeCooldownMsOverride;
class OpenAIWebSocketRuntimeError extends Error {
    constructor(message, params) {
        super(message);
        this.name = "OpenAIWebSocketRuntimeError";
        this.kind = params.kind;
        this.retryable = params.retryable;
        this.closeCode = params.closeCode;
        this.closeReason = params.closeReason;
    }
}
function resolveWsTransport(options) {
    const transport = options?.transport;
    return transport === "sse" || transport === "websocket" || transport === "auto"
        ? transport
        : "auto";
}
function resolveWsWarmup(options) {
    const warmup = options?.openaiWsWarmup;
    return warmup === true;
}
function resetWsSession(params) {
    try {
        params.session.manager.close();
    }
    catch {
        /* ignore */
    }
    params.session.manager = params.createManager();
    params.session.everConnected = false;
    params.session.warmUpAttempted = false;
    params.session.broken = false;
    if (!params.preserveDegradeUntil) {
        params.session.degradedUntil = null;
    }
}
function markWsSessionDegraded(session) {
    session.degradedUntil = Date.now() + session.degradeCooldownMs;
}
function isWsSessionDegraded(session) {
    if (!session.degradedUntil) {
        return false;
    }
    if (session.degradedUntil <= Date.now()) {
        session.degradedUntil = null;
        return false;
    }
    return true;
}
function createWsManager(managerOptions, sessionHeaders) {
    return openAIWsStreamDeps.createManager({
        ...managerOptions,
        ...(sessionHeaders
            ? {
                headers: {
                    ...managerOptions?.headers,
                    ...sessionHeaders,
                },
            }
            : {}),
    });
}
function stringifyStable(value) {
    if (value === null || typeof value !== "object") {
        return JSON.stringify(value);
    }
    if (Array.isArray(value)) {
        return `[${value.map((entry) => stringifyStable(entry)).join(",")}]`;
    }
    const entries = Object.entries(value).toSorted(([left], [right]) => left.localeCompare(right));
    return `{${entries
        .map(([key, entry]) => `${JSON.stringify(key)}:${stringifyStable(entry)}`)
        .join(",")}}`;
}
function resolveWsManagerConfigSignature(managerOptions, sessionHeaders) {
    return stringifyStable({
        headers: sessionHeaders,
        request: managerOptions?.request,
        url: managerOptions?.url,
    });
}
const AZURE_OPENAI_PROVIDER_IDS = new Set(["azure-openai", "azure-openai-responses"]);
const OPENAI_CODEX_PROVIDER_ID = "openai-codex";
function isOpenAIApiBaseUrl(baseUrl) {
    const trimmed = baseUrl?.trim();
    if (!trimmed) {
        return false;
    }
    try {
        const url = new URL(trimmed);
        return (url.protocol === "https:" &&
            (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(url.hostname) === "api.openai.com" &&
            /^\/v1\/?$/u.test(url.pathname));
    }
    catch {
        return false;
    }
}
function isOpenAICodexBaseUrl(baseUrl) {
    const trimmed = baseUrl?.trim();
    if (!trimmed) {
        return false;
    }
    return /^https?:\/\/chatgpt\.com\/backend-api\/?$/iu.test(trimmed);
}
function isAzureOpenAIBaseUrl(baseUrl) {
    const trimmed = baseUrl?.trim();
    if (!trimmed) {
        return false;
    }
    try {
        return (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(new URL(trimmed).hostname).endsWith(".openai.azure.com");
    }
    catch {
        return false;
    }
}
function normalizeTransportIdentityValue(value, maxLength = 160) {
    const trimmed = value.trim().replace(/[\r\n]+/gu, " ");
    return trimmed.length > maxLength ? trimmed.slice(0, maxLength) : trimmed;
}
function usesNativeOpenAIRoute(provider, baseUrl) {
    const normalizedProvider = (0, provider_id_js_1.normalizeProviderId)(provider);
    if (!normalizedProvider) {
        return false;
    }
    if (normalizedProvider === "openai") {
        return !baseUrl || isOpenAIApiBaseUrl(baseUrl);
    }
    if (AZURE_OPENAI_PROVIDER_IDS.has(normalizedProvider)) {
        return !baseUrl || isAzureOpenAIBaseUrl(baseUrl);
    }
    if (normalizedProvider === OPENAI_CODEX_PROVIDER_ID) {
        return !baseUrl || isOpenAIApiBaseUrl(baseUrl) || isOpenAICodexBaseUrl(baseUrl);
    }
    return false;
}
function resolveNativeOpenAISessionHeaders(params) {
    if (!params.sessionId || !usesNativeOpenAIRoute(params.provider, params.baseUrl)) {
        return undefined;
    }
    const sessionId = normalizeTransportIdentityValue(params.sessionId);
    if (!sessionId) {
        return undefined;
    }
    return {
        "x-client-request-id": sessionId,
        "x-openclaw-session-id": sessionId,
    };
}
function resolveNativeOpenAITransportTurnState(params) {
    const sessionHeaders = resolveNativeOpenAISessionHeaders({
        provider: params.provider,
        baseUrl: params.baseUrl,
        sessionId: params.sessionId,
    });
    if (!sessionHeaders) {
        return undefined;
    }
    const turnId = normalizeTransportIdentityValue(params.turnId);
    const attempt = String(Math.max(1, params.attempt));
    return {
        headers: {
            ...sessionHeaders,
            "x-openclaw-turn-id": turnId,
            "x-openclaw-turn-attempt": attempt,
        },
        metadata: {
            openclaw_session_id: sessionHeaders["x-openclaw-session-id"] ?? "",
            openclaw_turn_id: turnId,
            openclaw_turn_attempt: attempt,
            openclaw_transport: params.transport,
        },
    };
}
function resolveProviderTransportTurnState(model, params) {
    if (usesNativeOpenAIRoute(model.provider, model.baseUrl)) {
        return resolveNativeOpenAITransportTurnState({
            provider: model.provider,
            baseUrl: model.baseUrl,
            sessionId: params.sessionId,
            turnId: params.turnId,
            attempt: params.attempt,
            transport: params.transport,
        });
    }
    return ((0, provider_runtime_js_1.resolveProviderTransportTurnStateWithPlugin)({
        provider: model.provider,
        context: {
            provider: model.provider,
            modelId: model.id,
            model: model,
            sessionId: params.sessionId,
            turnId: params.turnId,
            attempt: params.attempt,
            transport: params.transport,
        },
    }) ?? undefined);
}
function resolveWebSocketSessionPolicy(model, sessionId) {
    if (usesNativeOpenAIRoute(model.provider, model.baseUrl)) {
        return {
            headers: resolveNativeOpenAISessionHeaders({
                provider: model.provider,
                baseUrl: model.baseUrl,
                sessionId,
            }),
            degradeCooldownMs: Math.max(0, wsDegradeCooldownMsOverride ?? DEFAULT_WS_DEGRADE_COOLDOWN_MS),
        };
    }
    const policy = (0, provider_runtime_js_1.resolveProviderWebSocketSessionPolicyWithPlugin)({
        provider: model.provider,
        context: {
            provider: model.provider,
            modelId: model.id,
            model: model,
            sessionId,
        },
    });
    return {
        headers: policy?.headers,
        degradeCooldownMs: Math.max(0, wsDegradeCooldownMsOverride ?? policy?.degradeCooldownMs ?? DEFAULT_WS_DEGRADE_COOLDOWN_MS),
    };
}
function formatOpenAIWebSocketError(event) {
    const details = (0, openai_ws_connection_js_1.getOpenAIWebSocketErrorDetails)(event);
    const code = details.code ?? "unknown";
    const message = details.message ?? "Unknown error";
    const extras = [
        typeof details.status === "number" ? `status=${details.status}` : null,
        details.type ? `type=${details.type}` : null,
        details.param ? `param=${details.param}` : null,
    ].filter(Boolean);
    return extras.length > 0
        ? `${message} (code=${code}; ${extras.join(", ")})`
        : `${message} (code=${code})`;
}
function formatOpenAIWebSocketResponseFailure(response) {
    if (response.error) {
        return `${response.error.code || "unknown"}: ${response.error.message || "no message"}`;
    }
    if (response.incomplete_details?.reason) {
        return `incomplete: ${response.incomplete_details.reason}`;
    }
    return "Unknown error (no error details in response)";
}
function normalizeWsRunError(err) {
    if (err instanceof OpenAIWebSocketRuntimeError) {
        return err;
    }
    return new OpenAIWebSocketRuntimeError((0, errors_js_1.formatErrorMessage)(err), {
        kind: "server",
        retryable: false,
    });
}
function buildRetryableSendError(err) {
    return new OpenAIWebSocketRuntimeError(err instanceof Error ? err.message : `WebSocket send failed: ${String(err)}`, {
        kind: "send",
        retryable: true,
    });
}
async function runWarmUp(params) {
    if (params.signal?.aborted) {
        throw new Error("aborted");
    }
    await new Promise((resolve, reject) => {
        const timeout = setTimeout(() => {
            cleanup();
            reject(new Error(`warm-up timed out after ${WARM_UP_TIMEOUT_MS}ms`));
        }, WARM_UP_TIMEOUT_MS);
        const abortHandler = () => {
            cleanup();
            reject(new Error("aborted"));
        };
        const closeHandler = (code, reason) => {
            cleanup();
            reject(new Error(`warm-up closed (code=${code}, reason=${reason || "unknown"})`));
        };
        const unsubscribe = params.manager.onMessage((event) => {
            if (event.type === "response.completed") {
                cleanup();
                resolve();
            }
            else if (event.type === "response.failed") {
                cleanup();
                reject(new Error(`warm-up failed: ${formatOpenAIWebSocketResponseFailure(event.response)}`));
            }
            else if (event.type === "error") {
                cleanup();
                reject(new Error(`warm-up error: ${formatOpenAIWebSocketError(event)}`));
            }
        });
        const cleanup = () => {
            clearTimeout(timeout);
            params.signal?.removeEventListener("abort", abortHandler);
            params.manager.off("close", closeHandler);
            unsubscribe();
        };
        params.signal?.addEventListener("abort", abortHandler, { once: true });
        params.manager.on("close", closeHandler);
        params.manager.warmUp({
            model: params.modelId,
            tools: params.tools.length > 0 ? params.tools : undefined,
            instructions: params.instructions,
            ...(params.metadata ? { metadata: params.metadata } : {}),
        });
    });
}
/**
 * Creates a `StreamFn` backed by a persistent WebSocket connection to the
 * OpenAI Responses API.  The first call for a given `sessionId` opens the
 * connection; subsequent calls reuse it, sending only incremental tool-result
 * inputs with `previous_response_id`.
 *
 * If the WebSocket connection is unavailable, the function falls back to the
 * standard `streamSimple` HTTP path and logs a warning.
 *
 * @param apiKey     OpenAI API key
 * @param sessionId  Agent session ID (used as the registry key)
 * @param opts       Optional manager + abort signal overrides
 */
function createOpenAIWebSocketStreamFn(apiKey, sessionId, opts = {}) {
    return (model, context, options) => {
        const eventStream = createEventStream();
        const run = async () => {
            const transport = resolveWsTransport(options);
            if (transport === "sse") {
                return fallbackToHttp(model, context, options, apiKey, eventStream, opts.signal);
            }
            const signal = opts.signal ?? options?.signal;
            let emittedStart = false;
            let runtimeRetries = 0;
            const turnId = (0, node_crypto_1.randomUUID)();
            let turnAttempt = 0;
            const wsSessionPolicy = resolveWebSocketSessionPolicy(model, sessionId);
            const sessionHeaders = wsSessionPolicy.headers;
            while (true) {
                let session = wsRegistry.get(sessionId);
                const managerConfigSignature = resolveWsManagerConfigSignature(opts.managerOptions, sessionHeaders);
                if (!session) {
                    const manager = createWsManager(opts.managerOptions, sessionHeaders);
                    session = {
                        manager,
                        managerConfigSignature,
                        lastContextLength: 0,
                        everConnected: false,
                        warmUpAttempted: false,
                        broken: false,
                        degradedUntil: null,
                        degradeCooldownMs: wsSessionPolicy.degradeCooldownMs,
                    };
                    wsRegistry.set(sessionId, session);
                }
                else if (session.managerConfigSignature !== managerConfigSignature) {
                    resetWsSession({
                        session,
                        createManager: () => createWsManager(opts.managerOptions, sessionHeaders),
                    });
                    session.managerConfigSignature = managerConfigSignature;
                    session.degradeCooldownMs = wsSessionPolicy.degradeCooldownMs;
                }
                if (transport !== "websocket" && isWsSessionDegraded(session)) {
                    logger_js_1.log.debug(`[ws-stream] session=${sessionId} in websocket cool-down; using HTTP fallback until ${new Date(session.degradedUntil).toISOString()}`);
                    return fallbackToHttp(model, context, options, apiKey, eventStream, opts.signal, {
                        suppressStart: emittedStart,
                        turnState: resolveProviderTransportTurnState(model, {
                            sessionId,
                            turnId,
                            attempt: Math.max(1, turnAttempt),
                            transport: "stream",
                        }),
                    });
                }
                if (!session.manager.isConnected() && !session.broken) {
                    try {
                        await session.manager.connect(apiKey);
                        session.everConnected = true;
                        session.degradedUntil = null;
                        logger_js_1.log.debug(`[ws-stream] connected for session=${sessionId}`);
                    }
                    catch (connErr) {
                        markWsSessionDegraded(session);
                        resetWsSession({
                            session,
                            createManager: () => createWsManager(opts.managerOptions, sessionHeaders),
                            preserveDegradeUntil: true,
                        });
                        if (transport === "websocket") {
                            throw connErr instanceof Error ? connErr : new Error(String(connErr));
                        }
                        logger_js_1.log.warn(`[ws-stream] WebSocket connect failed for session=${sessionId}; falling back to HTTP. error=${String(connErr)}`);
                        return fallbackToHttp(model, context, options, apiKey, eventStream, opts.signal, {
                            suppressStart: emittedStart,
                            turnState: resolveProviderTransportTurnState(model, {
                                sessionId,
                                turnId,
                                attempt: Math.max(1, turnAttempt),
                                transport: "stream",
                            }),
                        });
                    }
                }
                if (session.broken || !session.manager.isConnected()) {
                    if (transport === "websocket") {
                        throw new Error("WebSocket session disconnected");
                    }
                    logger_js_1.log.warn(`[ws-stream] session=${sessionId} broken/disconnected; falling back to HTTP`);
                    markWsSessionDegraded(session);
                    resetWsSession({
                        session,
                        createManager: () => createWsManager(opts.managerOptions, sessionHeaders),
                        preserveDegradeUntil: true,
                    });
                    return fallbackToHttp(model, context, options, apiKey, eventStream, opts.signal, {
                        suppressStart: emittedStart,
                        turnState: resolveProviderTransportTurnState(model, {
                            sessionId,
                            turnId,
                            attempt: Math.max(1, turnAttempt),
                            transport: "stream",
                        }),
                    });
                }
                if (resolveWsWarmup(options) && !session.warmUpAttempted) {
                    session.warmUpAttempted = true;
                    let warmupFailed = false;
                    try {
                        await runWarmUp({
                            manager: session.manager,
                            modelId: model.id,
                            tools: (0, openai_ws_message_conversion_js_1.convertTools)(context.tools, {
                                strict: resolveOpenAIWebSocketStrictToolSetting(model),
                            }),
                            instructions: context.systemPrompt
                                ? (0, system_prompt_cache_boundary_js_1.stripSystemPromptCacheBoundary)(context.systemPrompt)
                                : undefined,
                            metadata: resolveProviderTransportTurnState(model, {
                                sessionId,
                                turnId,
                                attempt: Math.max(1, turnAttempt),
                                transport: "websocket",
                            })?.metadata,
                            signal,
                        });
                        logger_js_1.log.debug(`[ws-stream] warm-up completed for session=${sessionId}`);
                    }
                    catch (warmErr) {
                        if (signal?.aborted) {
                            throw warmErr instanceof Error ? warmErr : new Error(String(warmErr));
                        }
                        warmupFailed = true;
                        logger_js_1.log.warn(`[ws-stream] warm-up failed for session=${sessionId}; continuing without warm-up. error=${String(warmErr)}`);
                    }
                    if (warmupFailed && !session.manager.isConnected()) {
                        try {
                            session.manager.close();
                        }
                        catch {
                            /* ignore */
                        }
                        try {
                            session.manager = createWsManager(opts.managerOptions, sessionHeaders);
                            await session.manager.connect(apiKey);
                            session.everConnected = true;
                            session.degradedUntil = null;
                            logger_js_1.log.debug(`[ws-stream] reconnected after warm-up failure for session=${sessionId}`);
                        }
                        catch (reconnectErr) {
                            markWsSessionDegraded(session);
                            resetWsSession({
                                session,
                                createManager: () => createWsManager(opts.managerOptions, sessionHeaders),
                                preserveDegradeUntil: true,
                            });
                            if (transport === "websocket") {
                                throw reconnectErr instanceof Error
                                    ? reconnectErr
                                    : new Error(String(reconnectErr));
                            }
                            logger_js_1.log.warn(`[ws-stream] reconnect after warm-up failed for session=${sessionId}; falling back to HTTP. error=${String(reconnectErr)}`);
                            return fallbackToHttp(model, context, options, apiKey, eventStream, opts.signal, {
                                suppressStart: emittedStart,
                                turnState: resolveProviderTransportTurnState(model, {
                                    sessionId,
                                    turnId,
                                    attempt: Math.max(1, turnAttempt),
                                    transport: "stream",
                                }),
                            });
                        }
                    }
                }
                const turnInput = (0, openai_ws_message_conversion_js_1.planTurnInput)({
                    context,
                    model,
                    previousResponseId: session.manager.previousResponseId,
                    lastContextLength: session.lastContextLength,
                });
                if (turnInput.mode === "incremental_tool_results") {
                    logger_js_1.log.debug(`[ws-stream] session=${sessionId}: incremental send (${turnInput.inputItems.length} tool results) previous_response_id=${turnInput.previousResponseId}`);
                }
                else if (turnInput.mode === "full_context_restart") {
                    logger_js_1.log.debug(`[ws-stream] session=${sessionId}: no new tool results found; sending full context without previous_response_id`);
                }
                else {
                    logger_js_1.log.debug(`[ws-stream] session=${sessionId}: full context send (${turnInput.inputItems.length} items)`);
                }
                turnAttempt++;
                const turnState = resolveProviderTransportTurnState(model, {
                    sessionId,
                    turnId,
                    attempt: turnAttempt,
                    transport: "websocket",
                });
                let payload = (0, openai_ws_request_js_1.buildOpenAIWebSocketResponseCreatePayload)({
                    model,
                    context,
                    options: options,
                    turnInput,
                    tools: (0, openai_ws_message_conversion_js_1.convertTools)(context.tools, {
                        strict: resolveOpenAIWebSocketStrictToolSetting(model),
                    }),
                    metadata: turnState?.metadata,
                });
                const nextPayload = await options?.onPayload?.(payload, model);
                payload = (0, transport_stream_shared_js_1.mergeTransportMetadata)((nextPayload ?? payload), turnState?.metadata);
                const requestPayload = payload;
                try {
                    session.manager.send(requestPayload);
                }
                catch (sendErr) {
                    const normalizedErr = buildRetryableSendError(sendErr);
                    if (transport !== "websocket" &&
                        !signal?.aborted &&
                        runtimeRetries < MAX_AUTO_WS_RUNTIME_RETRIES) {
                        runtimeRetries++;
                        logger_js_1.log.warn(`[ws-stream] retrying websocket turn after send failure for session=${sessionId} (${runtimeRetries}/${MAX_AUTO_WS_RUNTIME_RETRIES}). error=${normalizedErr.message}`);
                        resetWsSession({
                            session,
                            createManager: () => createWsManager(opts.managerOptions, sessionHeaders),
                        });
                        continue;
                    }
                    if (transport !== "websocket") {
                        logger_js_1.log.warn(`[ws-stream] send failed for session=${sessionId}; falling back to HTTP. error=${normalizedErr.message}`);
                        markWsSessionDegraded(session);
                        resetWsSession({
                            session,
                            createManager: () => createWsManager(opts.managerOptions, sessionHeaders),
                            preserveDegradeUntil: true,
                        });
                        return fallbackToHttp(model, context, options, apiKey, eventStream, opts.signal, {
                            suppressStart: emittedStart,
                            turnState: resolveProviderTransportTurnState(model, {
                                sessionId,
                                turnId,
                                attempt: turnAttempt,
                                transport: "stream",
                            }),
                        });
                    }
                    throw normalizedErr;
                }
                if (!emittedStart) {
                    eventStream.push({
                        type: "start",
                        partial: (0, stream_message_shared_js_1.buildAssistantMessageWithZeroUsage)({
                            model,
                            content: [],
                            stopReason: "stop",
                        }),
                    });
                    emittedStart = true;
                }
                const outputItemPhaseById = new Map();
                const outputTextByPart = new Map();
                const emittedTextByPart = new Map();
                const getOutputTextKey = (itemId, contentIndex) => `${itemId}:${contentIndex}`;
                const emitTextDelta = (params) => {
                    const resolvedItemId = params.itemId;
                    const contentIndex = params.contentIndex ?? 0;
                    const itemPhase = resolvedItemId
                        ? (0, chat_message_content_js_1.normalizeAssistantPhase)(outputItemPhaseById.get(resolvedItemId))
                        : undefined;
                    const partialBase = (0, stream_message_shared_js_1.buildAssistantMessageWithZeroUsage)({
                        model,
                        content: [
                            {
                                type: "text",
                                text: params.fullText,
                                ...(resolvedItemId
                                    ? {
                                        textSignature: (0, chat_message_content_js_1.encodeAssistantTextSignature)({
                                            id: resolvedItemId,
                                            ...(itemPhase ? { phase: itemPhase } : {}),
                                        }),
                                    }
                                    : {}),
                            },
                        ],
                        stopReason: "stop",
                    });
                    const partialMsg = itemPhase
                        ? { ...partialBase, phase: itemPhase }
                        : partialBase;
                    eventStream.push({
                        type: "text_delta",
                        contentIndex,
                        delta: params.deltaText,
                        partial: partialMsg,
                    });
                };
                const emitBufferedTextDelta = (params) => {
                    const key = getOutputTextKey(params.itemId, params.contentIndex);
                    const fullText = outputTextByPart.get(key) ?? "";
                    const emittedText = emittedTextByPart.get(key) ?? "";
                    if (!fullText || fullText === emittedText) {
                        return;
                    }
                    const deltaText = fullText.startsWith(emittedText)
                        ? fullText.slice(emittedText.length)
                        : fullText;
                    emittedTextByPart.set(key, fullText);
                    emitTextDelta({
                        fullText,
                        deltaText,
                        itemId: params.itemId,
                        contentIndex: params.contentIndex,
                    });
                };
                const capturedContextLength = context.messages.length;
                let sawWsOutput = false;
                try {
                    await new Promise((resolve, reject) => {
                        const abortHandler = () => {
                            outputItemPhaseById.clear();
                            outputTextByPart.clear();
                            emittedTextByPart.clear();
                            cleanup();
                            reject(new Error("aborted"));
                        };
                        if (signal?.aborted) {
                            reject(new Error("aborted"));
                            return;
                        }
                        signal?.addEventListener("abort", abortHandler, { once: true });
                        const closeHandler = (code, reason) => {
                            outputItemPhaseById.clear();
                            outputTextByPart.clear();
                            emittedTextByPart.clear();
                            cleanup();
                            const closeInfo = session.manager.lastCloseInfo;
                            reject(new OpenAIWebSocketRuntimeError(`WebSocket closed mid-request (code=${code}, reason=${reason || "unknown"})`, {
                                kind: "disconnect",
                                retryable: closeInfo?.retryable ?? true,
                                closeCode: closeInfo?.code ?? code,
                                closeReason: closeInfo?.reason ?? reason,
                            }));
                        };
                        session.manager.on("close", closeHandler);
                        const cleanup = () => {
                            signal?.removeEventListener("abort", abortHandler);
                            session.manager.off("close", closeHandler);
                            unsubscribe();
                        };
                        const unsubscribe = session.manager.onMessage((event) => {
                            if (event.type === "response.output_item.added" ||
                                event.type === "response.output_item.done" ||
                                event.type === "response.content_part.added" ||
                                event.type === "response.content_part.done" ||
                                event.type === "response.output_text.delta" ||
                                event.type === "response.output_text.done" ||
                                event.type === "response.function_call_arguments.delta" ||
                                event.type === "response.function_call_arguments.done") {
                                sawWsOutput = true;
                            }
                            if (event.type === "response.output_item.added" ||
                                event.type === "response.output_item.done") {
                                if (typeof event.item.id === "string") {
                                    const itemPhase = event.item.type === "message"
                                        ? (0, chat_message_content_js_1.normalizeAssistantPhase)(event.item.phase)
                                        : undefined;
                                    outputItemPhaseById.set(event.item.id, itemPhase);
                                    if (itemPhase !== undefined) {
                                        for (const key of outputTextByPart.keys()) {
                                            if (key.startsWith(`${event.item.id}:`)) {
                                                const [, contentIndexText] = key.split(":");
                                                emitBufferedTextDelta({
                                                    itemId: event.item.id,
                                                    contentIndex: Number.parseInt(contentIndexText ?? "0", 10) || 0,
                                                });
                                            }
                                        }
                                    }
                                }
                                return;
                            }
                            if (event.type === "response.output_text.delta") {
                                const key = getOutputTextKey(event.item_id, event.content_index);
                                const nextText = `${outputTextByPart.get(key) ?? ""}${event.delta}`;
                                outputTextByPart.set(key, nextText);
                                if (outputItemPhaseById.get(event.item_id) !== undefined) {
                                    emitBufferedTextDelta({
                                        itemId: event.item_id,
                                        contentIndex: event.content_index,
                                    });
                                }
                                return;
                            }
                            if (event.type === "response.output_text.done") {
                                const key = getOutputTextKey(event.item_id, event.content_index);
                                if (event.text && event.text !== outputTextByPart.get(key)) {
                                    outputTextByPart.set(key, event.text);
                                }
                                if (outputItemPhaseById.get(event.item_id) !== undefined) {
                                    emitBufferedTextDelta({
                                        itemId: event.item_id,
                                        contentIndex: event.content_index,
                                    });
                                }
                                return;
                            }
                            if (event.type === "response.completed") {
                                outputItemPhaseById.clear();
                                outputTextByPart.clear();
                                emittedTextByPart.clear();
                                cleanup();
                                session.lastContextLength = capturedContextLength;
                                const assistantMsg = (0, openai_ws_message_conversion_js_1.buildAssistantMessageFromResponse)(event.response, {
                                    api: model.api,
                                    provider: model.provider,
                                    id: model.id,
                                });
                                const reason = assistantMsg.stopReason === "toolUse" ? "toolUse" : "stop";
                                eventStream.push({ type: "done", reason, message: assistantMsg });
                                resolve();
                            }
                            else if (event.type === "response.failed") {
                                outputItemPhaseById.clear();
                                outputTextByPart.clear();
                                emittedTextByPart.clear();
                                cleanup();
                                reject(new OpenAIWebSocketRuntimeError(`OpenAI WebSocket response failed: ${formatOpenAIWebSocketResponseFailure(event.response)}`, {
                                    kind: "server",
                                    retryable: false,
                                }));
                            }
                            else if (event.type === "error") {
                                outputItemPhaseById.clear();
                                outputTextByPart.clear();
                                emittedTextByPart.clear();
                                cleanup();
                                reject(new OpenAIWebSocketRuntimeError(`OpenAI WebSocket error: ${formatOpenAIWebSocketError(event)}`, {
                                    kind: "server",
                                    retryable: false,
                                }));
                            }
                        });
                    });
                    return;
                }
                catch (wsRunErr) {
                    const normalizedErr = normalizeWsRunError(wsRunErr);
                    if (transport !== "websocket" &&
                        !signal?.aborted &&
                        normalizedErr.retryable &&
                        !sawWsOutput &&
                        runtimeRetries < MAX_AUTO_WS_RUNTIME_RETRIES) {
                        runtimeRetries++;
                        logger_js_1.log.warn(`[ws-stream] retrying websocket turn after retryable runtime failure for session=${sessionId} (${runtimeRetries}/${MAX_AUTO_WS_RUNTIME_RETRIES}). error=${normalizedErr.message}`);
                        resetWsSession({
                            session,
                            createManager: () => createWsManager(opts.managerOptions, sessionHeaders),
                        });
                        continue;
                    }
                    if (transport !== "websocket" && !signal?.aborted && !sawWsOutput) {
                        logger_js_1.log.warn(`[ws-stream] session=${sessionId} runtime failure before output; falling back to HTTP. error=${normalizedErr.message}`);
                        markWsSessionDegraded(session);
                        resetWsSession({
                            session,
                            createManager: () => createWsManager(opts.managerOptions, sessionHeaders),
                            preserveDegradeUntil: true,
                        });
                        return fallbackToHttp(model, context, options, apiKey, eventStream, opts.signal, {
                            suppressStart: true,
                            turnState: resolveProviderTransportTurnState(model, {
                                sessionId,
                                turnId,
                                attempt: turnAttempt,
                                transport: "stream",
                            }),
                        });
                    }
                    throw normalizedErr;
                }
            }
        };
        queueMicrotask(() => run().catch((err) => {
            const errorMessage = (0, errors_js_1.formatErrorMessage)(err);
            logger_js_1.log.warn(`[ws-stream] session=${sessionId} run error: ${errorMessage}`);
            eventStream.push({
                type: "error",
                reason: "error",
                error: (0, stream_message_shared_js_1.buildStreamErrorAssistantMessage)({
                    model,
                    errorMessage,
                }),
            });
            eventStream.end();
        }));
        return eventStream;
    };
}
/**
 * Fall back to HTTP and pipe events into the existing stream.
 * This is called when the WebSocket is broken or unavailable.
 */
async function fallbackToHttp(model, context, streamOptions, apiKey, eventStream, signal, fallbackOptions) {
    const baseOnPayload = streamOptions?.onPayload;
    const mergedOptions = {
        ...streamOptions,
        apiKey,
        ...(fallbackOptions?.turnState?.headers
            ? {
                headers: {
                    ...streamOptions?.headers,
                    ...fallbackOptions.turnState.headers,
                },
            }
            : {}),
        ...(fallbackOptions?.turnState?.metadata
            ? {
                onPayload: async (payload, payloadModel) => {
                    const nextPayload = await baseOnPayload?.(payload, payloadModel);
                    const resolvedPayload = (nextPayload ?? payload);
                    return (0, transport_stream_shared_js_1.mergeTransportMetadata)(resolvedPayload, fallbackOptions.turnState?.metadata);
                },
            }
            : {}),
        ...(signal ? { signal } : {}),
    };
    const httpStreamFn = openAIWsStreamDeps.createHttpFallbackStreamFn(model) ??
        openAIWsStreamDeps.streamSimple;
    const httpStream = await httpStreamFn(model, context, mergedOptions);
    for await (const event of httpStream) {
        if (fallbackOptions?.suppressStart && event.type === "start") {
            continue;
        }
        eventStream.push(event);
    }
}
exports.__testing = {
    setDepsForTest(overrides) {
        openAIWsStreamDeps = overrides
            ? {
                ...defaultOpenAIWsStreamDeps,
                ...overrides,
            }
            : defaultOpenAIWsStreamDeps;
    },
    setWsDegradeCooldownMsForTest(nextMs) {
        wsDegradeCooldownMsOverride = nextMs;
    },
};
