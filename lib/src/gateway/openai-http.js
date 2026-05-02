"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.__testOnlyOpenAiHttp = void 0;
exports.handleOpenAiHttpRequest = handleOpenAiHttpRequest;
const node_crypto_1 = require("node:crypto");
const usage_js_1 = require("../agents/usage.js");
const deps_js_1 = require("../cli/deps.js");
const agent_js_1 = require("../commands/agent.js");
const agent_events_js_1 = require("../infra/agent-events.js");
const logger_js_1 = require("../logger.js");
const base64_js_1 = require("../media/base64.js");
const input_files_js_1 = require("../media/input-files.js");
const runtime_js_1 = require("../runtime.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const agent_event_assistant_text_js_1 = require("./agent-event-assistant-text.js");
const agent_prompt_js_1 = require("./agent-prompt.js");
const http_common_js_1 = require("./http-common.js");
const http_endpoint_helpers_js_1 = require("./http-endpoint-helpers.js");
const http_utils_js_1 = require("./http-utils.js");
const input_allowlist_js_1 = require("./input-allowlist.js");
const DEFAULT_OPENAI_CHAT_COMPLETIONS_BODY_BYTES = 20 * 1024 * 1024;
const IMAGE_ONLY_USER_MESSAGE = "User sent image(s) with no text.";
const DEFAULT_OPENAI_MAX_IMAGE_PARTS = 8;
const DEFAULT_OPENAI_MAX_TOTAL_IMAGE_BYTES = 20 * 1024 * 1024;
const DEFAULT_OPENAI_IMAGE_LIMITS = {
    allowUrl: false,
    allowedMimes: new Set(input_files_js_1.DEFAULT_INPUT_IMAGE_MIMES),
    maxBytes: input_files_js_1.DEFAULT_INPUT_IMAGE_MAX_BYTES,
    maxRedirects: input_files_js_1.DEFAULT_INPUT_MAX_REDIRECTS,
    timeoutMs: input_files_js_1.DEFAULT_INPUT_TIMEOUT_MS,
};
function resolveOpenAiChatCompletionsLimits(config) {
    const imageConfig = config?.images;
    return {
        maxBodyBytes: config?.maxBodyBytes ?? DEFAULT_OPENAI_CHAT_COMPLETIONS_BODY_BYTES,
        maxImageParts: typeof config?.maxImageParts === "number"
            ? Math.max(0, Math.floor(config.maxImageParts))
            : DEFAULT_OPENAI_MAX_IMAGE_PARTS,
        maxTotalImageBytes: typeof config?.maxTotalImageBytes === "number"
            ? Math.max(1, Math.floor(config.maxTotalImageBytes))
            : DEFAULT_OPENAI_MAX_TOTAL_IMAGE_BYTES,
        images: {
            allowUrl: imageConfig?.allowUrl ?? DEFAULT_OPENAI_IMAGE_LIMITS.allowUrl,
            urlAllowlist: (0, input_allowlist_js_1.normalizeInputHostnameAllowlist)(imageConfig?.urlAllowlist),
            allowedMimes: (0, input_files_js_1.normalizeMimeList)(imageConfig?.allowedMimes, input_files_js_1.DEFAULT_INPUT_IMAGE_MIMES),
            maxBytes: imageConfig?.maxBytes ?? input_files_js_1.DEFAULT_INPUT_IMAGE_MAX_BYTES,
            maxRedirects: imageConfig?.maxRedirects ?? input_files_js_1.DEFAULT_INPUT_MAX_REDIRECTS,
            timeoutMs: imageConfig?.timeoutMs ?? input_files_js_1.DEFAULT_INPUT_TIMEOUT_MS,
        },
    };
}
function writeSse(res, data) {
    res.write(`data: ${JSON.stringify(data)}\n\n`);
}
function buildAgentCommandInput(params) {
    return {
        message: params.prompt.message,
        extraSystemPrompt: params.prompt.extraSystemPrompt,
        images: params.prompt.images,
        model: params.modelOverride,
        sessionKey: params.sessionKey,
        runId: params.runId,
        deliver: false,
        messageChannel: params.messageChannel,
        bestEffortDeliver: false,
        senderIsOwner: params.senderIsOwner,
        allowModelOverride: true,
        abortSignal: params.abortSignal,
    };
}
function writeAssistantRoleChunk(res, params) {
    writeSse(res, {
        id: params.runId,
        object: "chat.completion.chunk",
        created: Math.floor(Date.now() / 1000),
        model: params.model,
        choices: [{ index: 0, delta: { role: "assistant" } }],
    });
}
function writeAssistantContentChunk(res, params) {
    writeSse(res, {
        id: params.runId,
        object: "chat.completion.chunk",
        created: Math.floor(Date.now() / 1000),
        model: params.model,
        choices: [
            {
                index: 0,
                delta: { content: params.content },
                finish_reason: params.finishReason,
            },
        ],
    });
}
function writeAssistantStopChunk(res, params) {
    writeSse(res, {
        id: params.runId,
        object: "chat.completion.chunk",
        created: Math.floor(Date.now() / 1000),
        model: params.model,
        choices: [
            {
                index: 0,
                delta: {},
                finish_reason: "stop",
            },
        ],
    });
}
function writeUsageChunk(res, params) {
    writeSse(res, {
        id: params.runId,
        object: "chat.completion.chunk",
        created: Math.floor(Date.now() / 1000),
        model: params.model,
        choices: [],
        usage: params.usage,
    });
}
function asMessages(val) {
    return Array.isArray(val) ? val : [];
}
function extractTextContent(content) {
    if (typeof content === "string") {
        return content;
    }
    if (Array.isArray(content)) {
        return content
            .map((part) => {
            if (!part || typeof part !== "object") {
                return "";
            }
            const type = part.type;
            const text = part.text;
            const inputText = part.input_text;
            if (type === "text" && typeof text === "string") {
                return text;
            }
            if (type === "input_text" && typeof text === "string") {
                return text;
            }
            if (typeof inputText === "string") {
                return inputText;
            }
            return "";
        })
            .filter(Boolean)
            .join("\n");
    }
    return "";
}
function resolveImageUrlPart(part) {
    if (!part || typeof part !== "object") {
        return undefined;
    }
    const imageUrl = part.image_url;
    if (typeof imageUrl === "string") {
        const trimmed = imageUrl.trim();
        return trimmed.length > 0 ? trimmed : undefined;
    }
    if (!imageUrl || typeof imageUrl !== "object") {
        return undefined;
    }
    const rawUrl = imageUrl.url;
    if (typeof rawUrl !== "string") {
        return undefined;
    }
    const trimmed = rawUrl.trim();
    return trimmed.length > 0 ? trimmed : undefined;
}
function extractImageUrls(content) {
    if (!Array.isArray(content)) {
        return [];
    }
    const urls = [];
    for (const part of content) {
        if (!part || typeof part !== "object") {
            continue;
        }
        if (part.type !== "image_url") {
            continue;
        }
        const url = resolveImageUrlPart(part);
        if (url) {
            urls.push(url);
        }
    }
    return urls;
}
function parseImageUrlToSource(url) {
    const dataUriMatch = /^data:([^,]*?),(.*)$/is.exec(url);
    if (dataUriMatch) {
        const metadata = (0, string_coerce_js_1.normalizeOptionalString)(dataUriMatch[1]) ?? "";
        const data = dataUriMatch[2] ?? "";
        const metadataParts = metadata
            .split(";")
            .map((part) => (0, string_coerce_js_1.normalizeOptionalString)(part) ?? "")
            .filter(Boolean);
        const isBase64 = metadataParts.some((part) => (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(part) === "base64");
        if (!isBase64) {
            throw new Error("image_url data URI must be base64 encoded");
        }
        if (!((0, string_coerce_js_1.normalizeOptionalString)(data) ?? "")) {
            throw new Error("image_url data URI is missing payload data");
        }
        const mediaTypeRaw = metadataParts.find((part) => part.includes("/"));
        return {
            type: "base64",
            mediaType: mediaTypeRaw,
            data,
        };
    }
    return { type: "url", url };
}
function resolveActiveTurnContext(messagesUnknown) {
    const messages = asMessages(messagesUnknown);
    for (let i = messages.length - 1; i >= 0; i -= 1) {
        const msg = messages[i];
        if (!msg || typeof msg !== "object") {
            continue;
        }
        const role = (0, string_coerce_js_1.normalizeOptionalString)(msg.role) ?? "";
        const normalizedRole = role === "function" ? "tool" : role;
        if (normalizedRole !== "user" && normalizedRole !== "tool") {
            continue;
        }
        return {
            activeTurnIndex: i,
            activeUserMessageIndex: normalizedRole === "user" ? i : -1,
            urls: normalizedRole === "user" ? extractImageUrls(msg.content) : [],
        };
    }
    return { activeTurnIndex: -1, activeUserMessageIndex: -1, urls: [] };
}
async function resolveImagesForRequest(activeTurnContext, limits) {
    const urls = activeTurnContext.urls;
    if (urls.length === 0) {
        return [];
    }
    if (urls.length > limits.maxImageParts) {
        throw new Error(`Too many image_url parts (${urls.length}; limit ${limits.maxImageParts})`);
    }
    const images = [];
    let totalBytes = 0;
    for (const url of urls) {
        const source = parseImageUrlToSource(url);
        if (source.type === "base64") {
            const sourceBytes = (0, base64_js_1.estimateBase64DecodedBytes)(source.data);
            if (totalBytes + sourceBytes > limits.maxTotalImageBytes) {
                throw new Error(`Total image payload too large (${totalBytes + sourceBytes}; limit ${limits.maxTotalImageBytes})`);
            }
        }
        const image = await (0, input_files_js_1.extractImageContentFromSource)(source, limits.images);
        totalBytes += (0, base64_js_1.estimateBase64DecodedBytes)(image.data);
        if (totalBytes > limits.maxTotalImageBytes) {
            throw new Error(`Total image payload too large (${totalBytes}; limit ${limits.maxTotalImageBytes})`);
        }
        images.push(image);
    }
    return images;
}
exports.__testOnlyOpenAiHttp = {
    resolveImagesForRequest,
    resolveOpenAiChatCompletionsLimits,
};
function buildAgentPrompt(messagesUnknown, activeUserMessageIndex) {
    const messages = asMessages(messagesUnknown);
    const systemParts = [];
    const conversationEntries = [];
    for (const [i, msg] of messages.entries()) {
        if (!msg || typeof msg !== "object") {
            continue;
        }
        const role = (0, string_coerce_js_1.normalizeOptionalString)(msg.role) ?? "";
        const content = extractTextContent(msg.content).trim();
        const hasImage = extractImageUrls(msg.content).length > 0;
        if (!role) {
            continue;
        }
        if (role === "system" || role === "developer") {
            if (content) {
                systemParts.push(content);
            }
            continue;
        }
        const normalizedRole = role === "function" ? "tool" : role;
        if (normalizedRole !== "user" && normalizedRole !== "assistant" && normalizedRole !== "tool") {
            continue;
        }
        // Keep the image-only placeholder scoped to the active user turn so we don't
        // mention historical image-only turns whose bytes are intentionally not replayed.
        const messageContent = normalizedRole === "user" && !content && hasImage && i === activeUserMessageIndex
            ? IMAGE_ONLY_USER_MESSAGE
            : content;
        if (!messageContent) {
            continue;
        }
        const name = (0, string_coerce_js_1.normalizeOptionalString)(msg.name) ?? "";
        const sender = normalizedRole === "assistant"
            ? "Assistant"
            : normalizedRole === "user"
                ? "User"
                : name
                    ? `Tool:${name}`
                    : "Tool";
        conversationEntries.push({
            role: normalizedRole,
            entry: { sender, body: messageContent },
        });
    }
    const message = (0, agent_prompt_js_1.buildAgentMessageFromConversationEntries)(conversationEntries);
    return {
        message,
        extraSystemPrompt: systemParts.length > 0 ? systemParts.join("\n\n") : undefined,
    };
}
function coerceRequest(val) {
    if (!val || typeof val !== "object") {
        return {};
    }
    return val;
}
function resolveAgentResponseText(result) {
    const payloads = result?.payloads;
    if (!Array.isArray(payloads) || payloads.length === 0) {
        return "No response from OpenClaw.";
    }
    const content = payloads
        .map((p) => (typeof p.text === "string" ? p.text : ""))
        .filter(Boolean)
        .join("\n\n");
    return content || "No response from OpenClaw.";
}
function resolveRawAgentUsage(result) {
    return result?.meta?.agentMeta?.usage;
}
function resolveChatCompletionUsage(result) {
    return (0, usage_js_1.toOpenAiChatCompletionsUsage)((0, usage_js_1.normalizeUsage)(resolveRawAgentUsage(result)));
}
function resolveIncludeUsageForStreaming(payload) {
    // Keep parsing aligned with OpenAI wire-format field names.
    // Flow reference: src/agents/openai-transport-stream.ts:1262-1273
    const streamOptions = payload.stream_options;
    if (!streamOptions || typeof streamOptions !== "object" || Array.isArray(streamOptions)) {
        return false;
    }
    return streamOptions.include_usage === true;
}
async function handleOpenAiHttpRequest(req, res, opts) {
    const limits = resolveOpenAiChatCompletionsLimits(opts.config);
    const handled = await (0, http_endpoint_helpers_js_1.handleGatewayPostJsonEndpoint)(req, res, {
        pathname: "/v1/chat/completions",
        requiredOperatorMethod: "chat.send",
        // Compat HTTP uses a different scope model from generic HTTP helpers:
        // shared-secret bearer auth is treated as full operator access here.
        resolveOperatorScopes: http_utils_js_1.resolveOpenAiCompatibleHttpOperatorScopes,
        auth: opts.auth,
        trustedProxies: opts.trustedProxies,
        allowRealIpFallback: opts.allowRealIpFallback,
        rateLimiter: opts.rateLimiter,
        maxBodyBytes: opts.maxBodyBytes ?? limits.maxBodyBytes,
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
    const payload = coerceRequest(handled.body);
    const stream = Boolean(payload.stream);
    const streamIncludeUsage = stream && resolveIncludeUsageForStreaming(payload);
    const model = typeof payload.model === "string" ? payload.model : "openclaw";
    const user = typeof payload.user === "string" ? payload.user : undefined;
    const { agentId, sessionKey, messageChannel } = (0, http_utils_js_1.resolveGatewayRequestContext)({
        req,
        model,
        user,
        sessionPrefix: "openai",
        defaultMessageChannel: "webchat",
        useMessageChannelHeader: true,
    });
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
    const activeTurnContext = resolveActiveTurnContext(payload.messages);
    const prompt = buildAgentPrompt(payload.messages, activeTurnContext.activeUserMessageIndex);
    let images = [];
    try {
        images = await resolveImagesForRequest(activeTurnContext, limits);
    }
    catch (err) {
        (0, logger_js_1.logWarn)(`openai-compat: invalid image_url content: ${String(err)}`);
        (0, http_common_js_1.sendJson)(res, 400, {
            error: {
                message: "Invalid image_url content in `messages`.",
                type: "invalid_request_error",
            },
        });
        return true;
    }
    if (!prompt.message && images.length === 0) {
        (0, http_common_js_1.sendJson)(res, 400, {
            error: {
                message: "Missing user message in `messages`.",
                type: "invalid_request_error",
            },
        });
        return true;
    }
    const runId = `chatcmpl_${(0, node_crypto_1.randomUUID)()}`;
    const deps = (0, deps_js_1.createDefaultDeps)();
    const abortController = new AbortController();
    const commandInput = buildAgentCommandInput({
        prompt: {
            message: prompt.message,
            extraSystemPrompt: prompt.extraSystemPrompt,
            images: images.length > 0 ? images : undefined,
        },
        modelOverride,
        sessionKey,
        runId,
        messageChannel,
        abortSignal: abortController.signal,
        senderIsOwner,
    });
    if (!stream) {
        const stopWatchingDisconnect = (0, http_common_js_1.watchClientDisconnect)(req, res, abortController);
        try {
            const result = await (0, agent_js_1.agentCommandFromIngress)(commandInput, runtime_js_1.defaultRuntime, deps);
            if (abortController.signal.aborted) {
                return true;
            }
            const content = resolveAgentResponseText(result);
            const usage = resolveChatCompletionUsage(result);
            (0, http_common_js_1.sendJson)(res, 200, {
                id: runId,
                object: "chat.completion",
                created: Math.floor(Date.now() / 1000),
                model,
                choices: [
                    {
                        index: 0,
                        message: { role: "assistant", content },
                        finish_reason: "stop",
                    },
                ],
                usage,
            });
        }
        catch (err) {
            if (abortController.signal.aborted) {
                return true;
            }
            (0, logger_js_1.logWarn)(`openai-compat: chat completion failed: ${String(err)}`);
            (0, http_common_js_1.sendJson)(res, 500, {
                error: { message: "internal error", type: "api_error" },
            });
        }
        finally {
            stopWatchingDisconnect();
        }
        return true;
    }
    (0, http_common_js_1.setSseHeaders)(res);
    let wroteRole = false;
    let wroteStopChunk = false;
    let sawAssistantDelta = false;
    let finalUsage;
    let finalizeRequested = false;
    let closed = false;
    let stopWatchingDisconnect = () => { };
    const maybeFinalize = () => {
        if (closed || !finalizeRequested) {
            return;
        }
        if (streamIncludeUsage && !finalUsage) {
            return;
        }
        closed = true;
        stopWatchingDisconnect();
        unsubscribe();
        if (!wroteStopChunk) {
            writeAssistantStopChunk(res, { runId, model });
            wroteStopChunk = true;
        }
        if (streamIncludeUsage && finalUsage) {
            writeUsageChunk(res, { runId, model, usage: finalUsage });
        }
        (0, http_common_js_1.writeDone)(res);
        res.end();
    };
    const requestFinalize = () => {
        finalizeRequested = true;
        maybeFinalize();
    };
    const unsubscribe = (0, agent_events_js_1.onAgentEvent)((evt) => {
        if (evt.runId !== runId) {
            return;
        }
        if (closed) {
            return;
        }
        if (evt.stream === "assistant") {
            const content = (0, agent_event_assistant_text_js_1.resolveAssistantStreamDeltaText)(evt) ?? "";
            if (!content) {
                return;
            }
            if (!wroteRole) {
                wroteRole = true;
                writeAssistantRoleChunk(res, { runId, model });
            }
            sawAssistantDelta = true;
            writeAssistantContentChunk(res, {
                runId,
                model,
                content,
                finishReason: null,
            });
            return;
        }
        if (evt.stream === "lifecycle") {
            const phase = evt.data?.phase;
            if (phase === "end" || phase === "error") {
                requestFinalize();
            }
        }
    });
    stopWatchingDisconnect = (0, http_common_js_1.watchClientDisconnect)(req, res, abortController, () => {
        closed = true;
        unsubscribe();
    });
    void (async () => {
        try {
            const result = await (0, agent_js_1.agentCommandFromIngress)(commandInput, runtime_js_1.defaultRuntime, deps);
            if (closed) {
                return;
            }
            finalUsage = resolveChatCompletionUsage(result);
            if (!sawAssistantDelta) {
                if (!wroteRole) {
                    wroteRole = true;
                    writeAssistantRoleChunk(res, { runId, model });
                }
                const content = resolveAgentResponseText(result);
                sawAssistantDelta = true;
                writeAssistantContentChunk(res, {
                    runId,
                    model,
                    content,
                    finishReason: null,
                });
            }
            requestFinalize();
        }
        catch (err) {
            if (closed || abortController.signal.aborted) {
                return;
            }
            (0, logger_js_1.logWarn)(`openai-compat: streaming chat completion failed: ${String(err)}`);
            writeAssistantContentChunk(res, {
                runId,
                model,
                content: "Error: internal error",
                finishReason: "stop",
            });
            wroteStopChunk = true;
            finalUsage = {
                prompt_tokens: 0,
                completion_tokens: 0,
                total_tokens: 0,
            };
            (0, agent_events_js_1.emitAgentEvent)({
                runId,
                stream: "lifecycle",
                data: { phase: "error" },
            });
            requestFinalize();
        }
        finally {
            if (!closed) {
                (0, agent_events_js_1.emitAgentEvent)({
                    runId,
                    stream: "lifecycle",
                    data: { phase: "end" },
                });
            }
        }
    })();
    return true;
}
