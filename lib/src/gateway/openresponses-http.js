"use strict";
/**
 * OpenResponses HTTP Handler
 *
 * Implements the OpenResponses `/v1/responses` endpoint for OpenClaw Gateway.
 *
 * @see https://www.open-responses.com/
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildAgentPrompt = exports.__testing = void 0;
exports.handleOpenResponsesHttpRequest = handleOpenResponsesHttpRequest;
const node_crypto_1 = require("node:crypto");
const pi_tool_definition_adapter_js_1 = require("../agents/pi-tool-definition-adapter.js");
const deps_js_1 = require("../cli/deps.js");
const agent_js_1 = require("../commands/agent.js");
const agent_events_js_1 = require("../infra/agent-events.js");
const logger_js_1 = require("../logger.js");
const file_context_js_1 = require("../media/file-context.js");
const input_files_js_1 = require("../media/input-files.js");
const runtime_js_1 = require("../runtime.js");
const agent_event_assistant_text_js_1 = require("./agent-event-assistant-text.js");
const http_common_js_1 = require("./http-common.js");
const http_endpoint_helpers_js_1 = require("./http-endpoint-helpers.js");
const http_utils_js_1 = require("./http-utils.js");
const input_allowlist_js_1 = require("./input-allowlist.js");
const open_responses_schema_js_1 = require("./open-responses.schema.js");
const openresponses_file_content_js_1 = require("./openresponses-file-content.js");
const openresponses_prompt_js_1 = require("./openresponses-prompt.js");
const openresponses_shape_js_1 = require("./openresponses-shape.js");
const DEFAULT_BODY_BYTES = 20 * 1024 * 1024;
const DEFAULT_MAX_URL_PARTS = 8;
// In-memory map from responseId -> sessionKey for previous_response_id continuity.
// Entries are evicted after 30 minutes to bound memory usage.
const RESPONSE_SESSION_TTL_MS = 30 * 60 * 1000;
const MAX_RESPONSE_SESSION_ENTRIES = 500;
const responseSessionMap = new Map();
function normalizeResponseSessionScope(scope) {
    const authSubject = scope.authSubject.trim();
    const requestedSessionKey = scope.requestedSessionKey?.trim();
    return {
        authSubject,
        agentId: scope.agentId,
        requestedSessionKey: requestedSessionKey || undefined,
    };
}
function resolveResponseSessionAuthSubject(params) {
    const bearer = (0, http_utils_js_1.getBearerToken)(params.req);
    if (bearer) {
        return `bearer:${(0, node_crypto_1.createHash)("sha256").update(bearer).digest("hex")}`;
    }
    if (params.auth.mode === "trusted-proxy" && params.auth.trustedProxy?.userHeader) {
        const user = (0, http_utils_js_1.getHeader)(params.req, params.auth.trustedProxy.userHeader)?.trim();
        if (user) {
            return `trusted-proxy:${user}`;
        }
    }
    return `gateway-auth:${params.auth.mode}`;
}
function createResponseSessionScope(params) {
    return normalizeResponseSessionScope({
        authSubject: resolveResponseSessionAuthSubject({ req: params.req, auth: params.auth }),
        agentId: params.agentId,
        requestedSessionKey: (0, http_utils_js_1.getHeader)(params.req, "x-openclaw-session-key"),
    });
}
function matchesResponseSessionScope(entry, scope) {
    return (entry.authSubject === scope.authSubject &&
        entry.agentId === scope.agentId &&
        entry.requestedSessionKey === scope.requestedSessionKey);
}
function pruneExpiredResponseSessions(now) {
    while (responseSessionMap.size > 0) {
        const oldest = responseSessionMap.entries().next().value;
        if (!oldest) {
            return;
        }
        const [oldestKey, oldestValue] = oldest;
        if (now - oldestValue.ts <= RESPONSE_SESSION_TTL_MS) {
            return;
        }
        responseSessionMap.delete(oldestKey);
    }
}
function evictOverflowResponseSessions() {
    while (responseSessionMap.size > MAX_RESPONSE_SESSION_ENTRIES) {
        const oldestKey = responseSessionMap.keys().next().value;
        if (!oldestKey) {
            return;
        }
        responseSessionMap.delete(oldestKey);
    }
}
function storeResponseSession(responseId, sessionKey, scope, now = Date.now()) {
    // Reinsert existing keys so the map stays ordered by freshest timestamp.
    responseSessionMap.delete(responseId);
    responseSessionMap.set(responseId, { ...scope, sessionKey, ts: now });
    pruneExpiredResponseSessions(now);
    evictOverflowResponseSessions();
}
function lookupResponseSession(responseId, scope, now = Date.now()) {
    if (!responseId) {
        return undefined;
    }
    const entry = responseSessionMap.get(responseId);
    if (!entry) {
        return undefined;
    }
    if (now - entry.ts > RESPONSE_SESSION_TTL_MS) {
        responseSessionMap.delete(responseId);
        return undefined;
    }
    if (!matchesResponseSessionScope(entry, scope)) {
        return undefined;
    }
    return entry.sessionKey;
}
exports.__testing = {
    resetResponseSessionState() {
        responseSessionMap.clear();
    },
    wrapUntrustedFileContent: openresponses_file_content_js_1.wrapUntrustedFileContent,
    storeResponseSessionAt(responseId, sessionKey, now, scope = { authSubject: "test", agentId: "main" }) {
        storeResponseSession(responseId, sessionKey, normalizeResponseSessionScope(scope), now);
    },
    lookupResponseSessionAt(responseId, now, scope = { authSubject: "test", agentId: "main" }) {
        return lookupResponseSession(responseId, normalizeResponseSessionScope(scope), now);
    },
    getResponseSessionIds() {
        return [...responseSessionMap.keys()];
    },
};
function writeSseEvent(res, event) {
    res.write(`event: ${event.type}\n`);
    res.write(`data: ${JSON.stringify(event)}\n\n`);
}
function resolveResponsesLimits(config) {
    const files = config?.files;
    const images = config?.images;
    const fileLimits = (0, input_files_js_1.resolveInputFileLimits)(files);
    return {
        maxBodyBytes: config?.maxBodyBytes ?? DEFAULT_BODY_BYTES,
        maxUrlParts: typeof config?.maxUrlParts === "number"
            ? Math.max(0, Math.floor(config.maxUrlParts))
            : DEFAULT_MAX_URL_PARTS,
        files: {
            ...fileLimits,
            urlAllowlist: (0, input_allowlist_js_1.normalizeInputHostnameAllowlist)(files?.urlAllowlist),
        },
        images: {
            allowUrl: images?.allowUrl ?? true,
            urlAllowlist: (0, input_allowlist_js_1.normalizeInputHostnameAllowlist)(images?.urlAllowlist),
            allowedMimes: (0, input_files_js_1.normalizeMimeList)(images?.allowedMimes, input_files_js_1.DEFAULT_INPUT_IMAGE_MIMES),
            maxBytes: images?.maxBytes ?? input_files_js_1.DEFAULT_INPUT_IMAGE_MAX_BYTES,
            maxRedirects: images?.maxRedirects ?? input_files_js_1.DEFAULT_INPUT_MAX_REDIRECTS,
            timeoutMs: images?.timeoutMs ?? input_files_js_1.DEFAULT_INPUT_TIMEOUT_MS,
        },
    };
}
function extractClientTools(body) {
    // Normalize from Responses API flat format to the internal wrapped format.
    return (body.tools ?? []).map((tool) => ({
        type: "function",
        function: {
            name: tool.name,
            description: tool.description,
            parameters: tool.parameters,
            strict: tool.strict,
        },
    }));
}
function applyToolChoice(params) {
    const { tools, toolChoice } = params;
    if (!toolChoice) {
        return { tools };
    }
    if (toolChoice === "none") {
        return { tools: [] };
    }
    if (toolChoice === "required") {
        if (tools.length === 0) {
            throw new Error("tool_choice=required but no tools were provided");
        }
        return {
            tools,
            extraSystemPrompt: "You must call one of the available tools before responding.",
        };
    }
    if (typeof toolChoice === "object" && toolChoice.type === "function") {
        const targetName = toolChoice.function?.name?.trim();
        if (!targetName) {
            throw new Error("tool_choice.function.name is required");
        }
        const matched = tools.filter((tool) => tool.function?.name === targetName);
        if (matched.length === 0) {
            throw new Error(`tool_choice requested unknown tool: ${targetName}`);
        }
        return {
            tools: matched,
            extraSystemPrompt: `You must call the ${targetName} tool before responding.`,
        };
    }
    return { tools };
}
var openresponses_prompt_js_2 = require("./openresponses-prompt.js");
Object.defineProperty(exports, "buildAgentPrompt", { enumerable: true, get: function () { return openresponses_prompt_js_2.buildAgentPrompt; } });
function createEmptyUsage() {
    return { input_tokens: 0, output_tokens: 0, total_tokens: 0 };
}
function toUsage(value) {
    if (!value) {
        return createEmptyUsage();
    }
    const input = value.input ?? 0;
    const output = value.output ?? 0;
    const cacheRead = value.cacheRead ?? 0;
    const cacheWrite = value.cacheWrite ?? 0;
    const total = value.total ?? input + output + cacheRead + cacheWrite;
    return {
        input_tokens: Math.max(0, input),
        output_tokens: Math.max(0, output),
        total_tokens: Math.max(0, total),
    };
}
function extractUsageFromResult(result) {
    const meta = result?.meta;
    const usage = meta && typeof meta === "object" ? meta.agentMeta?.usage : undefined;
    return toUsage(usage);
}
function resolveStopReasonAndPendingToolCalls(meta) {
    if (!meta || typeof meta !== "object") {
        return { stopReason: undefined, pendingToolCalls: undefined };
    }
    const record = meta;
    return { stopReason: record.stopReason, pendingToolCalls: record.pendingToolCalls };
}
function createResponseResource(params) {
    return {
        id: params.id,
        object: "response",
        created_at: Math.floor(Date.now() / 1000),
        status: params.status,
        model: params.model,
        output: params.output,
        usage: params.usage ?? createEmptyUsage(),
        error: params.error,
    };
}
async function runResponsesAgentCommand(params) {
    return (0, agent_js_1.agentCommandFromIngress)({
        message: params.message,
        images: params.images.length > 0 ? params.images : undefined,
        clientTools: params.clientTools.length > 0 ? params.clientTools : undefined,
        extraSystemPrompt: params.extraSystemPrompt || undefined,
        model: params.modelOverride,
        streamParams: params.streamParams ?? undefined,
        sessionKey: params.sessionKey,
        runId: params.runId,
        deliver: false,
        messageChannel: params.messageChannel,
        bestEffortDeliver: false,
        senderIsOwner: params.senderIsOwner,
        allowModelOverride: true,
        abortSignal: params.abortSignal,
    }, runtime_js_1.defaultRuntime, params.deps);
}
async function handleOpenResponsesHttpRequest(req, res, opts) {
    const limits = resolveResponsesLimits(opts.config);
    const maxBodyBytes = opts.maxBodyBytes ??
        (opts.config?.maxBodyBytes
            ? limits.maxBodyBytes
            : Math.max(limits.maxBodyBytes, limits.files.maxBytes * 2, limits.images.maxBytes * 2));
    const handled = await (0, http_endpoint_helpers_js_1.handleGatewayPostJsonEndpoint)(req, res, {
        pathname: "/v1/responses",
        requiredOperatorMethod: "chat.send",
        // Compat HTTP uses a different scope model from generic HTTP helpers:
        // shared-secret bearer auth is treated as full operator access here.
        resolveOperatorScopes: http_utils_js_1.resolveOpenAiCompatibleHttpOperatorScopes,
        auth: opts.auth,
        trustedProxies: opts.trustedProxies,
        allowRealIpFallback: opts.allowRealIpFallback,
        rateLimiter: opts.rateLimiter,
        maxBodyBytes,
    });
    if (handled === false) {
        return false;
    }
    if (!handled) {
        return true;
    }
    // On the compat surface, shared-secret bearer auth is also treated as an
    // owner sender so owner-only tool policy matches the documented contract.
    const senderIsOwner = (0, http_utils_js_1.resolveOpenAiCompatibleHttpSenderIsOwner)(req, handled.requestAuth);
    // Validate request body with Zod
    const parseResult = open_responses_schema_js_1.CreateResponseBodySchema.safeParse(handled.body);
    if (!parseResult.success) {
        const issue = parseResult.error.issues[0];
        const message = issue ? `${issue.path.join(".")}: ${issue.message}` : "Invalid request body";
        (0, http_common_js_1.sendJson)(res, 400, {
            error: { message, type: "invalid_request_error" },
        });
        return true;
    }
    const payload = parseResult.data;
    const stream = Boolean(payload.stream);
    const model = payload.model;
    const user = payload.user;
    const agentId = (0, http_utils_js_1.resolveAgentIdForRequest)({ req, model });
    const { modelOverride, errorMessage: modelError } = await (0, http_utils_js_1.resolveOpenAiCompatModelOverride)({
        req,
        agentId,
        model,
    });
    if (modelError) {
        (0, http_common_js_1.sendJson)(res, 400, {
            error: { message: modelError, type: "invalid_request_error" },
        });
        return true;
    }
    // Extract images + files from input (Phase 2)
    let images = [];
    let fileContexts = [];
    let urlParts = 0;
    const markUrlPart = () => {
        urlParts += 1;
        if (urlParts > limits.maxUrlParts) {
            throw new Error(`Too many URL-based input sources: ${urlParts} (limit: ${limits.maxUrlParts})`);
        }
    };
    try {
        if (Array.isArray(payload.input)) {
            for (const item of payload.input) {
                if (item.type === "message" && typeof item.content !== "string") {
                    for (const part of item.content) {
                        if (part.type === "input_image") {
                            const source = part.source;
                            const sourceType = source.type === "base64" || source.type === "url" ? source.type : undefined;
                            if (!sourceType) {
                                throw new Error("input_image must have 'source.url' or 'source.data'");
                            }
                            if (sourceType === "url") {
                                markUrlPart();
                            }
                            const imageSource = sourceType === "url"
                                ? {
                                    type: "url",
                                    url: source.url ?? "",
                                    mediaType: source.media_type,
                                }
                                : {
                                    type: "base64",
                                    data: source.data ?? "",
                                    mediaType: source.media_type,
                                };
                            const image = await (0, input_files_js_1.extractImageContentFromSource)(imageSource, limits.images);
                            images.push(image);
                            continue;
                        }
                        if (part.type === "input_file") {
                            const source = part.source;
                            const sourceType = source.type === "base64" || source.type === "url" ? source.type : undefined;
                            if (!sourceType) {
                                throw new Error("input_file must have 'source.url' or 'source.data'");
                            }
                            if (sourceType === "url") {
                                markUrlPart();
                            }
                            const file = await (0, input_files_js_1.extractFileContentFromSource)({
                                source: sourceType === "url"
                                    ? {
                                        type: "url",
                                        url: source.url ?? "",
                                        mediaType: source.media_type,
                                        filename: source.filename,
                                    }
                                    : {
                                        type: "base64",
                                        data: source.data ?? "",
                                        mediaType: source.media_type,
                                        filename: source.filename,
                                    },
                                limits: limits.files,
                            });
                            const rawText = file.text;
                            if (rawText?.trim()) {
                                fileContexts.push((0, file_context_js_1.renderFileContextBlock)({
                                    filename: file.filename,
                                    content: (0, openresponses_file_content_js_1.wrapUntrustedFileContent)(rawText),
                                }));
                            }
                            else if (file.images && file.images.length > 0) {
                                fileContexts.push((0, file_context_js_1.renderFileContextBlock)({
                                    filename: file.filename,
                                    content: "[PDF content rendered to images]",
                                    surroundContentWithNewlines: false,
                                }));
                            }
                            if (file.images && file.images.length > 0) {
                                images = images.concat(file.images);
                            }
                        }
                    }
                }
            }
        }
    }
    catch (err) {
        (0, logger_js_1.logWarn)(`openresponses: request parsing failed: ${String(err)}`);
        (0, http_common_js_1.sendJson)(res, 400, {
            error: { message: "invalid request", type: "invalid_request_error" },
        });
        return true;
    }
    const clientTools = extractClientTools(payload);
    let toolChoicePrompt;
    let resolvedClientTools = clientTools;
    try {
        const toolChoiceResult = applyToolChoice({
            tools: clientTools,
            toolChoice: payload.tool_choice,
        });
        resolvedClientTools = toolChoiceResult.tools;
        toolChoicePrompt = toolChoiceResult.extraSystemPrompt;
    }
    catch (err) {
        (0, logger_js_1.logWarn)(`openresponses: tool configuration failed: ${String(err)}`);
        (0, http_common_js_1.sendJson)(res, 400, {
            error: { message: "invalid tool configuration", type: "invalid_request_error" },
        });
        return true;
    }
    const resolved = (0, http_utils_js_1.resolveGatewayRequestContext)({
        req,
        model,
        user,
        sessionPrefix: "openresponses",
        defaultMessageChannel: "webchat",
        useMessageChannelHeader: true,
    });
    const responseSessionScope = createResponseSessionScope({
        req,
        auth: opts.auth,
        agentId: resolved.agentId,
    });
    // Resolve session key: reuse previous_response_id only when it matches the
    // same auth-subject/agent/requested-session scope as the current request.
    const previousSessionKey = lookupResponseSession(payload.previous_response_id, responseSessionScope);
    const sessionKey = previousSessionKey ?? resolved.sessionKey;
    const messageChannel = resolved.messageChannel;
    // Build prompt from input
    const prompt = (0, openresponses_prompt_js_1.buildAgentPrompt)(payload.input);
    const fileContext = fileContexts.length > 0 ? fileContexts.join("\n\n") : undefined;
    const toolChoiceContext = toolChoicePrompt?.trim();
    // Handle instructions + file context as extra system prompt
    const extraSystemPrompt = [
        payload.instructions,
        prompt.extraSystemPrompt,
        toolChoiceContext,
        fileContext,
    ]
        .filter(Boolean)
        .join("\n\n");
    if (!prompt.message) {
        (0, http_common_js_1.sendJson)(res, 400, {
            error: {
                message: "Missing user message in `input`.",
                type: "invalid_request_error",
            },
        });
        return true;
    }
    const responseId = `resp_${(0, node_crypto_1.randomUUID)()}`;
    const rememberResponseSession = () => storeResponseSession(responseId, sessionKey, responseSessionScope);
    const outputItemId = `msg_${(0, node_crypto_1.randomUUID)()}`;
    const deps = (0, deps_js_1.createDefaultDeps)();
    const abortController = new AbortController();
    const streamParams = typeof payload.max_output_tokens === "number"
        ? { maxTokens: payload.max_output_tokens }
        : undefined;
    if (!stream) {
        const stopWatchingDisconnect = (0, http_common_js_1.watchClientDisconnect)(req, res, abortController);
        try {
            const result = await runResponsesAgentCommand({
                message: prompt.message,
                images,
                clientTools: resolvedClientTools,
                extraSystemPrompt,
                modelOverride,
                streamParams,
                sessionKey,
                runId: responseId,
                messageChannel,
                senderIsOwner,
                deps,
                abortSignal: abortController.signal,
            });
            if (abortController.signal.aborted) {
                return true;
            }
            const payloads = result?.payloads;
            const usage = extractUsageFromResult(result);
            const meta = result?.meta;
            const { stopReason, pendingToolCalls } = resolveStopReasonAndPendingToolCalls(meta);
            // If agent called a client tool, return function_call (and any assistant text) to caller
            if (stopReason === "tool_calls" && pendingToolCalls && pendingToolCalls.length > 0) {
                const functionCall = pendingToolCalls[0];
                const functionCallItemId = `call_${(0, node_crypto_1.randomUUID)()}`;
                const assistantText = Array.isArray(payloads) && payloads.length > 0
                    ? payloads
                        .map((p) => (typeof p.text === "string" ? p.text : ""))
                        .filter(Boolean)
                        .join("\n\n")
                    : "";
                const output = [];
                if (assistantText) {
                    output.push((0, openresponses_shape_js_1.createAssistantOutputItem)({
                        id: outputItemId,
                        text: assistantText,
                        phase: "commentary",
                        status: "completed",
                    }));
                }
                output.push((0, openresponses_shape_js_1.createFunctionCallOutputItem)({
                    id: functionCallItemId,
                    callId: functionCall.id,
                    name: functionCall.name,
                    arguments: functionCall.arguments,
                }));
                const response = createResponseResource({
                    id: responseId,
                    model,
                    status: "incomplete",
                    output,
                    usage,
                });
                rememberResponseSession();
                (0, http_common_js_1.sendJson)(res, 200, response);
                return true;
            }
            const content = Array.isArray(payloads) && payloads.length > 0
                ? payloads
                    .map((p) => (typeof p.text === "string" ? p.text : ""))
                    .filter(Boolean)
                    .join("\n\n")
                : "No response from OpenClaw.";
            const response = createResponseResource({
                id: responseId,
                model,
                status: "completed",
                output: [
                    (0, openresponses_shape_js_1.createAssistantOutputItem)({
                        id: outputItemId,
                        text: content,
                        phase: "final_answer",
                        status: "completed",
                    }),
                ],
                usage,
            });
            rememberResponseSession();
            (0, http_common_js_1.sendJson)(res, 200, response);
        }
        catch (err) {
            if (abortController.signal.aborted) {
                return true;
            }
            (0, logger_js_1.logWarn)(`openresponses: non-stream response failed: ${String(err)}`);
            if ((0, pi_tool_definition_adapter_js_1.isClientToolNameConflictError)(err)) {
                const response = createResponseResource({
                    id: responseId,
                    model,
                    status: "failed",
                    output: [],
                    error: { code: "invalid_request_error", message: "invalid tool configuration" },
                });
                (0, http_common_js_1.sendJson)(res, 400, response);
                return true;
            }
            const response = createResponseResource({
                id: responseId,
                model,
                status: "failed",
                output: [],
                error: { code: "api_error", message: "internal error" },
            });
            rememberResponseSession();
            (0, http_common_js_1.sendJson)(res, 500, response);
        }
        finally {
            stopWatchingDisconnect();
        }
        return true;
    }
    // ─────────────────────────────────────────────────────────────────────────
    // Streaming mode
    // ─────────────────────────────────────────────────────────────────────────
    (0, http_common_js_1.setSseHeaders)(res);
    let accumulatedText = "";
    let sawAssistantDelta = false;
    let closed = false;
    let unsubscribe = () => { };
    let stopWatchingDisconnect = () => { };
    let finalUsage;
    let finalizeRequested = null;
    const maybeFinalize = () => {
        if (closed) {
            return;
        }
        if (!finalizeRequested) {
            return;
        }
        if (!finalUsage) {
            return;
        }
        const usage = finalUsage;
        closed = true;
        stopWatchingDisconnect();
        unsubscribe();
        writeSseEvent(res, {
            type: "response.output_text.done",
            item_id: outputItemId,
            output_index: 0,
            content_index: 0,
            text: finalizeRequested.text,
        });
        writeSseEvent(res, {
            type: "response.content_part.done",
            item_id: outputItemId,
            output_index: 0,
            content_index: 0,
            part: { type: "output_text", text: finalizeRequested.text },
        });
        const completedItem = (0, openresponses_shape_js_1.createAssistantOutputItem)({
            id: outputItemId,
            text: finalizeRequested.text,
            phase: finalizeRequested.status === "completed" ? "final_answer" : "commentary",
            status: "completed",
        });
        writeSseEvent(res, {
            type: "response.output_item.done",
            output_index: 0,
            item: completedItem,
        });
        const finalResponse = createResponseResource({
            id: responseId,
            model,
            status: finalizeRequested.status,
            output: [completedItem],
            usage,
        });
        rememberResponseSession();
        writeSseEvent(res, { type: "response.completed", response: finalResponse });
        (0, http_common_js_1.writeDone)(res);
        res.end();
    };
    const requestFinalize = (status, text) => {
        if (finalizeRequested) {
            return;
        }
        finalizeRequested = { status, text };
        maybeFinalize();
    };
    // Send initial events
    const initialResponse = createResponseResource({
        id: responseId,
        model,
        status: "in_progress",
        output: [],
    });
    writeSseEvent(res, { type: "response.created", response: initialResponse });
    writeSseEvent(res, { type: "response.in_progress", response: initialResponse });
    // Add output item
    const outputItem = (0, openresponses_shape_js_1.createAssistantOutputItem)({
        id: outputItemId,
        text: "",
        status: "in_progress",
    });
    writeSseEvent(res, {
        type: "response.output_item.added",
        output_index: 0,
        item: outputItem,
    });
    // Add content part
    writeSseEvent(res, {
        type: "response.content_part.added",
        item_id: outputItemId,
        output_index: 0,
        content_index: 0,
        part: { type: "output_text", text: "" },
    });
    unsubscribe = (0, agent_events_js_1.onAgentEvent)((evt) => {
        if (evt.runId !== responseId) {
            return;
        }
        if (closed) {
            return;
        }
        if (evt.stream === "assistant") {
            const text = evt.data?.text;
            const replace = evt.data?.replace === true;
            if (replace && typeof text === "string") {
                accumulatedText = text;
            }
            const content = (0, agent_event_assistant_text_js_1.resolveAssistantStreamDeltaText)(evt);
            if (!content) {
                return;
            }
            sawAssistantDelta = true;
            accumulatedText += content;
            writeSseEvent(res, {
                type: "response.output_text.delta",
                item_id: outputItemId,
                output_index: 0,
                content_index: 0,
                delta: content,
            });
            return;
        }
        if (evt.stream === "lifecycle") {
            const phase = evt.data?.phase;
            if (phase === "end" || phase === "error") {
                const finalText = accumulatedText || "No response from OpenClaw.";
                const finalStatus = phase === "error" ? "failed" : "completed";
                requestFinalize(finalStatus, finalText);
            }
        }
    });
    stopWatchingDisconnect = (0, http_common_js_1.watchClientDisconnect)(req, res, abortController, () => {
        closed = true;
        unsubscribe();
    });
    void (async () => {
        try {
            const result = await runResponsesAgentCommand({
                message: prompt.message,
                images,
                clientTools: resolvedClientTools,
                extraSystemPrompt,
                modelOverride,
                streamParams,
                sessionKey,
                runId: responseId,
                messageChannel,
                senderIsOwner,
                deps,
                abortSignal: abortController.signal,
            });
            finalUsage = extractUsageFromResult(result);
            // Check for pending client tool calls BEFORE maybeFinalize() because the
            // lifecycle:end event may already have requested finalization.
            const resultAny = result;
            const meta = resultAny.meta;
            const { stopReason, pendingToolCalls } = resolveStopReasonAndPendingToolCalls(meta);
            if (!closed &&
                stopReason === "tool_calls" &&
                pendingToolCalls &&
                pendingToolCalls.length > 0) {
                const functionCall = pendingToolCalls[0];
                const usage = finalUsage ?? createEmptyUsage();
                const finalText = accumulatedText ||
                    (Array.isArray(resultAny.payloads)
                        ? resultAny.payloads
                            .map((p) => (typeof p.text === "string" ? p.text : ""))
                            .filter(Boolean)
                            .join("\n\n")
                        : "");
                writeSseEvent(res, {
                    type: "response.output_text.done",
                    item_id: outputItemId,
                    output_index: 0,
                    content_index: 0,
                    text: finalText,
                });
                writeSseEvent(res, {
                    type: "response.content_part.done",
                    item_id: outputItemId,
                    output_index: 0,
                    content_index: 0,
                    part: { type: "output_text", text: finalText },
                });
                const completedItem = (0, openresponses_shape_js_1.createAssistantOutputItem)({
                    id: outputItemId,
                    text: finalText,
                    phase: "commentary",
                    status: "completed",
                });
                writeSseEvent(res, {
                    type: "response.output_item.done",
                    output_index: 0,
                    item: completedItem,
                });
                const functionCallItemId = `call_${(0, node_crypto_1.randomUUID)()}`;
                const functionCallItem = (0, openresponses_shape_js_1.createFunctionCallOutputItem)({
                    id: functionCallItemId,
                    callId: functionCall.id,
                    name: functionCall.name,
                    arguments: functionCall.arguments,
                });
                writeSseEvent(res, {
                    type: "response.output_item.added",
                    output_index: 1,
                    item: functionCallItem,
                });
                const completedFunctionCallItem = (0, openresponses_shape_js_1.createFunctionCallOutputItem)({
                    id: functionCallItemId,
                    callId: functionCall.id,
                    name: functionCall.name,
                    arguments: functionCall.arguments,
                    status: "completed",
                });
                writeSseEvent(res, {
                    type: "response.output_item.done",
                    output_index: 1,
                    item: completedFunctionCallItem,
                });
                const incompleteResponse = createResponseResource({
                    id: responseId,
                    model,
                    status: "incomplete",
                    output: [completedItem, functionCallItem],
                    usage,
                });
                closed = true;
                stopWatchingDisconnect();
                unsubscribe();
                rememberResponseSession();
                writeSseEvent(res, { type: "response.completed", response: incompleteResponse });
                (0, http_common_js_1.writeDone)(res);
                res.end();
                return;
            }
            maybeFinalize();
            if (closed) {
                return;
            }
            // Fallback: if no streaming deltas were received, send the full response as text
            if (!sawAssistantDelta) {
                const payloads = resultAny.payloads;
                const content = Array.isArray(payloads) && payloads.length > 0
                    ? payloads
                        .map((p) => (typeof p.text === "string" ? p.text : ""))
                        .filter(Boolean)
                        .join("\n\n")
                    : "No response from OpenClaw.";
                accumulatedText = content;
                sawAssistantDelta = true;
                writeSseEvent(res, {
                    type: "response.output_text.delta",
                    item_id: outputItemId,
                    output_index: 0,
                    content_index: 0,
                    delta: content,
                });
            }
        }
        catch (err) {
            if (closed || abortController.signal.aborted) {
                return;
            }
            (0, logger_js_1.logWarn)(`openresponses: streaming response failed: ${String(err)}`);
            finalUsage = finalUsage ?? createEmptyUsage();
            if ((0, pi_tool_definition_adapter_js_1.isClientToolNameConflictError)(err)) {
                const errorResponse = createResponseResource({
                    id: responseId,
                    model,
                    status: "failed",
                    output: [],
                    error: { code: "invalid_request_error", message: "invalid tool configuration" },
                    usage: finalUsage,
                });
                writeSseEvent(res, { type: "response.failed", response: errorResponse });
                (0, agent_events_js_1.emitAgentEvent)({
                    runId: responseId,
                    stream: "lifecycle",
                    data: { phase: "error" },
                });
                return;
            }
            const errorResponse = createResponseResource({
                id: responseId,
                model,
                status: "failed",
                output: [],
                error: { code: "api_error", message: "internal error" },
                usage: finalUsage,
            });
            rememberResponseSession();
            writeSseEvent(res, { type: "response.failed", response: errorResponse });
            (0, agent_events_js_1.emitAgentEvent)({
                runId: responseId,
                stream: "lifecycle",
                data: { phase: "error" },
            });
        }
        finally {
            if (!closed) {
                // Emit lifecycle end to trigger completion
                (0, agent_events_js_1.emitAgentEvent)({
                    runId: responseId,
                    stream: "lifecycle",
                    data: { phase: "end" },
                });
            }
        }
    })();
    return true;
}
