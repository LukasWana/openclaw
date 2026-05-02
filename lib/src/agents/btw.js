"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.runBtwSideQuestion = runBtwSideQuestion;
const pi_ai_1 = require("@mariozechner/pi-ai");
const pi_coding_agent_1 = require("@mariozechner/pi-coding-agent");
const sessions_js_1 = require("../config/sessions.js");
const diagnostic_js_1 = require("../logging/diagnostic.js");
const provider_runtime_js_1 = require("../plugins/provider-runtime.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const agent_scope_js_1 = require("./agent-scope.js");
const session_override_js_1 = require("./auth-profiles/session-override.js");
const image_sanitization_js_1 = require("./image-sanitization.js");
const model_auth_js_1 = require("./model-auth.js");
const models_config_js_1 = require("./models-config.js");
const pi_embedded_block_chunker_js_1 = require("./pi-embedded-block-chunker.js");
const model_js_1 = require("./pi-embedded-runner/model.js");
const runs_js_1 = require("./pi-embedded-runner/runs.js");
const stream_payload_utils_js_1 = require("./pi-embedded-runner/stream-payload-utils.js");
const pi_model_discovery_js_1 = require("./pi-model-discovery.js");
const session_transcript_repair_js_1 = require("./session-transcript-repair.js");
const tool_images_js_1 = require("./tool-images.js");
function collectTextContent(content) {
    return content
        .filter((part) => part.type === "text")
        .map((part) => part.text)
        .join("");
}
function collectThinkingContent(content) {
    return content
        .filter((part) => part.type === "thinking")
        .map((part) => part.thinking)
        .join("");
}
function buildBtwSystemPrompt() {
    return [
        "You are answering an ephemeral /btw side question about the current conversation.",
        "Use the conversation only as background context.",
        "Answer only the side question in the last user message.",
        "Do not continue, resume, or complete any unfinished task from the conversation.",
        "Do not emit tool calls, pseudo-tool calls, shell commands, file writes, patches, or code unless the side question explicitly asks for them.",
        "Do not say you will continue the main task after answering.",
        "If the question can be answered briefly, answer briefly.",
    ].join("\n");
}
function buildBtwQuestionPrompt(question, inFlightPrompt) {
    const lines = [
        "Answer this side question only.",
        "Ignore any unfinished task in the conversation while answering it.",
    ];
    const trimmedPrompt = inFlightPrompt?.trim();
    if (trimmedPrompt) {
        lines.push("", "Current in-flight main task request for background context only:", "<in_flight_main_task>", trimmedPrompt, "</in_flight_main_task>", "Do not continue or complete that task while answering the side question.");
    }
    lines.push("", "<btw_side_question>", question.trim(), "</btw_side_question>");
    return lines.join("\n");
}
function normalizeBtwContentBlocks(content) {
    if (Array.isArray(content)) {
        return content;
    }
    if (content && typeof content === "object") {
        return [content];
    }
    return undefined;
}
function isBtwTextBlock(block) {
    if (!block || typeof block !== "object") {
        return false;
    }
    const record = block;
    return (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(record.type) === "text" && typeof record.text === "string";
}
function isBtwImageBlock(block) {
    if (!block || typeof block !== "object") {
        return false;
    }
    const record = block;
    return ((0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(record.type) === "image" &&
        typeof record.data === "string" &&
        typeof record.mimeType === "string");
}
async function sanitizeBtwUserMessage(params) {
    if (typeof params.message.content === "string") {
        return params.message;
    }
    const blocks = normalizeBtwContentBlocks(params.message.content);
    if (!blocks) {
        return undefined;
    }
    const content = [];
    for (const block of blocks) {
        if (isBtwTextBlock(block)) {
            content.push({ type: "text", text: block.text });
            continue;
        }
        if (!isBtwImageBlock(block)) {
            continue;
        }
        const { images } = await (0, tool_images_js_1.sanitizeImageBlocks)([block], "btw:context", params.imageLimits);
        const image = images[0];
        if (image) {
            content.push(image);
        }
    }
    if (content.length === 0) {
        return undefined;
    }
    return {
        ...params.message,
        content,
    };
}
function sanitizeBtwAssistantMessage(message) {
    const rawContent = message.content;
    if (typeof rawContent === "string") {
        const trimmed = rawContent.trim();
        return trimmed.length > 0
            ? {
                ...message,
                content: [{ type: "text", text: trimmed }],
            }
            : undefined;
    }
    const blocks = normalizeBtwContentBlocks(rawContent);
    if (!blocks) {
        return undefined;
    }
    const content = blocks.flatMap((block) => isBtwTextBlock(block) ? [{ type: "text", text: block.text }] : []);
    if (content.length === 0) {
        return undefined;
    }
    return {
        ...message,
        content,
    };
}
async function toSimpleContextMessages(params) {
    const contextMessages = [];
    for (const message of params.messages) {
        if (!message || typeof message !== "object") {
            continue;
        }
        const role = message.role;
        if (role === "user") {
            const sanitizedMessage = await sanitizeBtwUserMessage({
                message: message,
                imageLimits: params.imageLimits,
            });
            if (sanitizedMessage) {
                contextMessages.push(sanitizedMessage);
            }
            continue;
        }
        if (role !== "assistant") {
            continue;
        }
        // BTW is a no-tools path, so keep only user-visible blocks from prior
        // messages and strip hidden reasoning/tool replay data.
        const sanitizedMessage = sanitizeBtwAssistantMessage(message);
        if (sanitizedMessage) {
            contextMessages.push(sanitizedMessage);
        }
    }
    return (0, session_transcript_repair_js_1.stripToolResultDetails)(contextMessages);
}
function resolveSessionTranscriptPath(params) {
    try {
        const agentId = params.sessionKey?.split(":")[1];
        const pathOpts = (0, sessions_js_1.resolveSessionFilePathOptions)({
            agentId,
            storePath: params.storePath,
        });
        return (0, sessions_js_1.resolveSessionFilePath)(params.sessionId, params.sessionEntry, pathOpts);
    }
    catch (error) {
        diagnostic_js_1.diagnosticLogger.debug(`resolveSessionTranscriptPath failed: sessionId=${params.sessionId} err=${String(error)}`);
        return undefined;
    }
}
async function resolveRuntimeModel(params) {
    await (0, models_config_js_1.ensureOpenClawModelsJson)(params.cfg, params.agentDir);
    const authStorage = (0, pi_model_discovery_js_1.discoverAuthStorage)(params.agentDir);
    const modelRegistry = (0, pi_model_discovery_js_1.discoverModels)(authStorage, params.agentDir);
    const model = (0, model_js_1.resolveModelWithRegistry)({
        provider: params.provider,
        modelId: params.model,
        modelRegistry,
        cfg: params.cfg,
    });
    if (!model) {
        throw new Error(`Unknown model: ${params.provider}/${params.model}`);
    }
    const authProfileId = await (0, session_override_js_1.resolveSessionAuthProfileOverride)({
        cfg: params.cfg,
        provider: params.provider,
        agentDir: params.agentDir,
        sessionEntry: params.sessionEntry,
        sessionStore: params.sessionStore,
        sessionKey: params.sessionKey,
        storePath: params.storePath,
        isNewSession: params.isNewSession,
    });
    return {
        model,
        authProfileId,
        authProfileIdSource: params.sessionEntry?.authProfileOverrideSource,
    };
}
async function runBtwSideQuestion(params) {
    const sessionId = params.sessionEntry.sessionId?.trim();
    if (!sessionId) {
        throw new Error("No active session context.");
    }
    const sessionFile = resolveSessionTranscriptPath({
        sessionId,
        sessionEntry: params.sessionEntry,
        sessionKey: params.sessionKey,
        storePath: params.storePath,
    });
    if (!sessionFile) {
        throw new Error("No active session transcript.");
    }
    const sessionManager = pi_coding_agent_1.SessionManager.open(sessionFile);
    const activeRunSnapshot = (0, runs_js_1.getActiveEmbeddedRunSnapshot)(sessionId);
    const imageLimits = (0, image_sanitization_js_1.resolveImageSanitizationLimits)(params.cfg);
    let messages = [];
    let inFlightPrompt;
    if (Array.isArray(activeRunSnapshot?.messages) && activeRunSnapshot.messages.length > 0) {
        messages = await toSimpleContextMessages({
            messages: activeRunSnapshot.messages,
            imageLimits,
        });
        inFlightPrompt = activeRunSnapshot.inFlightPrompt;
    }
    else if (activeRunSnapshot) {
        inFlightPrompt = activeRunSnapshot.inFlightPrompt;
        if (activeRunSnapshot.transcriptLeafId && sessionManager.branch) {
            try {
                sessionManager.branch(activeRunSnapshot.transcriptLeafId);
            }
            catch (error) {
                diagnostic_js_1.diagnosticLogger.debug(`btw snapshot leaf unavailable: sessionId=${sessionId} leaf=${activeRunSnapshot.transcriptLeafId} err=${String(error)}`);
                sessionManager.resetLeaf?.();
            }
        }
        else {
            sessionManager.resetLeaf?.();
        }
    }
    else {
        const leafEntry = sessionManager.getLeafEntry?.();
        if (leafEntry?.type === "message" && leafEntry.message?.role === "user") {
            if (leafEntry.parentId && sessionManager.branch) {
                sessionManager.branch(leafEntry.parentId);
            }
            else {
                sessionManager.resetLeaf?.();
            }
        }
    }
    if (messages.length === 0) {
        const sessionContext = sessionManager.buildSessionContext();
        messages = await toSimpleContextMessages({
            messages: Array.isArray(sessionContext.messages) ? sessionContext.messages : [],
            imageLimits,
        });
    }
    if (messages.length === 0 && !inFlightPrompt?.trim()) {
        throw new Error("No active session context.");
    }
    const { model, authProfileId } = await resolveRuntimeModel({
        cfg: params.cfg,
        provider: params.provider,
        model: params.model,
        agentDir: params.agentDir,
        sessionEntry: params.sessionEntry,
        sessionStore: params.sessionStore,
        sessionKey: params.sessionKey,
        storePath: params.storePath,
        isNewSession: params.isNewSession,
    });
    const apiKeyInfo = await (0, model_auth_js_1.getApiKeyForModel)({
        model,
        cfg: params.cfg,
        profileId: authProfileId,
        agentDir: params.agentDir,
    });
    let runtimeModel = model;
    let apiKey = apiKeyInfo.mode === "aws-sdk" && !apiKeyInfo.apiKey
        ? undefined
        : (0, model_auth_js_1.requireApiKey)(apiKeyInfo, model.provider);
    if (apiKey) {
        const sessionAgentId = (0, agent_scope_js_1.resolveSessionAgentId)({
            sessionKey: params.sessionKey,
            config: params.cfg,
        });
        const workspaceDir = (0, agent_scope_js_1.resolveAgentWorkspaceDir)(params.cfg, sessionAgentId);
        const preparedAuth = await (0, provider_runtime_js_1.prepareProviderRuntimeAuth)({
            provider: model.provider,
            config: params.cfg,
            workspaceDir,
            env: process.env,
            context: {
                config: params.cfg,
                agentDir: params.agentDir,
                workspaceDir,
                env: process.env,
                provider: model.provider,
                modelId: model.id,
                model,
                apiKey,
                authMode: apiKeyInfo.mode,
                profileId: authProfileId,
            },
        });
        if (preparedAuth?.baseUrl) {
            runtimeModel = {
                ...runtimeModel,
                baseUrl: preparedAuth.baseUrl,
            };
        }
        if (preparedAuth?.apiKey) {
            apiKey = preparedAuth.apiKey;
        }
    }
    const chunker = params.opts?.onBlockReply && params.blockReplyChunking
        ? new pi_embedded_block_chunker_js_1.EmbeddedBlockChunker(params.blockReplyChunking)
        : undefined;
    let emittedBlocks = 0;
    let blockEmitChain = Promise.resolve();
    let answerText = "";
    let reasoningText = "";
    let assistantStarted = false;
    let sawTextEvent = false;
    const emitBlockChunk = async (text) => {
        const trimmed = text.trim();
        if (!trimmed || !params.opts?.onBlockReply) {
            return;
        }
        emittedBlocks += 1;
        blockEmitChain = blockEmitChain.then(async () => {
            await params.opts?.onBlockReply?.({
                text,
                btw: { question: params.question },
            });
        });
        await blockEmitChain;
    };
    const stream = await (0, stream_payload_utils_js_1.streamWithPayloadPatch)(pi_ai_1.streamSimple, runtimeModel, {
        systemPrompt: buildBtwSystemPrompt(),
        messages: [
            ...messages,
            {
                role: "user",
                content: [
                    {
                        type: "text",
                        text: buildBtwQuestionPrompt(params.question, inFlightPrompt),
                    },
                ],
                timestamp: Date.now(),
            },
        ],
    }, {
        apiKey,
        // BTW is intentionally a lightweight side question path. Keep provider
        // reasoning off so we reliably receive answer text instead of thinking-only output.
        reasoning: undefined,
        signal: params.opts?.abortSignal,
    }, (payloadObj) => {
        // BTW is intentionally tool-less. Some OpenAI-compatible providers reject
        // the empty tools arrays injected for generic tool-history replay.
        if (Array.isArray(payloadObj.tools) && payloadObj.tools.length === 0) {
            delete payloadObj.tools;
        }
    });
    let finalEvent;
    for await (const event of stream) {
        finalEvent = event.type === "done" || event.type === "error" ? event : finalEvent;
        if (!assistantStarted && (event.type === "text_start" || event.type === "start")) {
            assistantStarted = true;
            await params.opts?.onAssistantMessageStart?.();
        }
        if (event.type === "text_delta") {
            sawTextEvent = true;
            answerText += event.delta;
            chunker?.append(event.delta);
            if (chunker && params.resolvedBlockStreamingBreak === "text_end") {
                chunker.drain({ force: false, emit: (chunk) => void emitBlockChunk(chunk) });
            }
            continue;
        }
        if (event.type === "text_end" && chunker && params.resolvedBlockStreamingBreak === "text_end") {
            chunker.drain({ force: true, emit: (chunk) => void emitBlockChunk(chunk) });
            continue;
        }
        if (event.type === "thinking_delta") {
            reasoningText += event.delta;
            if (params.resolvedReasoningLevel !== "off") {
                await params.opts?.onReasoningStream?.({ text: reasoningText, isReasoning: true });
            }
            continue;
        }
        if (event.type === "thinking_end" && params.resolvedReasoningLevel !== "off") {
            await params.opts?.onReasoningEnd?.();
        }
    }
    if (chunker && params.resolvedBlockStreamingBreak !== "text_end" && chunker.hasBuffered()) {
        chunker.drain({ force: true, emit: (chunk) => void emitBlockChunk(chunk) });
    }
    await blockEmitChain;
    if (finalEvent?.type === "error") {
        const message = collectTextContent(finalEvent.error.content);
        throw new Error(message || finalEvent.error.errorMessage || "BTW failed.");
    }
    const finalMessage = finalEvent?.type === "done" ? finalEvent.message : undefined;
    if (finalMessage) {
        if (!sawTextEvent) {
            answerText = collectTextContent(finalMessage.content);
        }
        if (!reasoningText) {
            reasoningText = collectThinkingContent(finalMessage.content);
        }
    }
    const answer = answerText.trim();
    if (!answer) {
        throw new Error("No BTW response generated.");
    }
    if (emittedBlocks > 0) {
        return undefined;
    }
    return { text: answer };
}
