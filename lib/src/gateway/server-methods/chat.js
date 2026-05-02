"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.chatHandlers = exports.DEFAULT_CHAT_HISTORY_TEXT_MAX_CHARS = void 0;
exports.resolveEffectiveChatHistoryMaxChars = resolveEffectiveChatHistoryMaxChars;
exports.sanitizeChatSendMessageInput = sanitizeChatSendMessageInput;
exports.sanitizeChatHistoryMessages = sanitizeChatHistoryMessages;
exports.augmentChatHistoryWithCanvasBlocks = augmentChatHistoryWithCanvasBlocks;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const pi_coding_agent_1 = require("@mariozechner/pi-coding-agent");
const reply_payload_1 = require("openclaw/plugin-sdk/reply-payload");
const agent_scope_js_1 = require("../../agents/agent-scope.js");
const model_selection_js_1 = require("../../agents/model-selection.js");
const transcript_rewrite_js_1 = require("../../agents/pi-embedded-runner/transcript-rewrite.js");
const timeout_js_1 = require("../../agents/timeout.js");
const dispatch_js_1 = require("../../auto-reply/dispatch.js");
const reply_dispatcher_js_1 = require("../../auto-reply/reply/reply-dispatcher.js");
const canvas_render_js_1 = require("../../chat/canvas-render.js");
const sessions_js_1 = require("../../config/sessions.js");
const json_utf8_bytes_js_1 = require("../../infra/json-utf8-bytes.js");
const local_roots_js_1 = require("../../media/local-roots.js");
const mime_js_1 = require("../../media/mime.js");
const store_js_1 = require("../../media/store.js");
const channel_reply_pipeline_js_1 = require("../../plugin-sdk/channel-reply-pipeline.js");
const input_provenance_js_1 = require("../../sessions/input-provenance.js");
const send_policy_js_1 = require("../../sessions/send-policy.js");
const session_key_utils_js_1 = require("../../sessions/session-key-utils.js");
const transcript_events_js_1 = require("../../sessions/transcript-events.js");
const chat_message_content_js_1 = require("../../shared/chat-message-content.js");
const directive_tags_js_1 = require("../../utils/directive-tags.js");
const message_channel_js_1 = require("../../utils/message-channel.js");
const chat_abort_js_1 = require("../chat-abort.js");
const chat_attachments_js_1 = require("../chat-attachments.js");
const chat_attachments_js_2 = require("../chat-attachments.js");
const chat_sanitize_js_1 = require("../chat-sanitize.js");
const cli_session_history_js_1 = require("../cli-session-history.js");
const control_reply_text_js_1 = require("../control-reply-text.js");
const method_scopes_js_1 = require("../method-scopes.js");
const client_info_js_1 = require("../protocol/client-info.js");
const index_js_1 = require("../protocol/index.js");
const primitives_js_1 = require("../protocol/schema/primitives.js");
const server_constants_js_1 = require("../server-constants.js");
const session_utils_js_1 = require("../session-utils.js");
const ws_log_js_1 = require("../ws-log.js");
const agent_timestamp_js_1 = require("./agent-timestamp.js");
const agent_wait_dedupe_js_1 = require("./agent-wait-dedupe.js");
const attachment_normalize_js_1 = require("./attachment-normalize.js");
const chat_transcript_inject_js_1 = require("./chat-transcript-inject.js");
const chat_webchat_media_js_1 = require("./chat-webchat-media.js");
/** True when a reply payload carries at least one media reference (mediaUrl or mediaUrls). */
function isMediaBearingPayload(payload) {
    if (payload.mediaUrl?.trim()) {
        return true;
    }
    if (payload.mediaUrls?.some((url) => url.trim())) {
        return true;
    }
    return false;
}
async function buildWebchatAudioOnlyAssistantMessage(payloads, options) {
    const audioBlocks = await (0, chat_webchat_media_js_1.buildWebchatAudioContentBlocksFromReplyPayloads)(payloads, {
        localRoots: options?.localRoots,
        onLocalAudioAccessDenied: (err) => {
            options?.onLocalAudioAccessDenied?.((0, ws_log_js_1.formatForLog)(err));
        },
    });
    if (audioBlocks.length === 0) {
        return null;
    }
    return {
        transcriptText: "Audio reply",
        content: [{ type: "text", text: "Audio reply" }, ...audioBlocks],
    };
}
exports.DEFAULT_CHAT_HISTORY_TEXT_MAX_CHARS = 8000;
const CHAT_HISTORY_MAX_SINGLE_MESSAGE_BYTES = 128 * 1024;
const CHAT_HISTORY_OVERSIZED_PLACEHOLDER = "[chat.history omitted: message too large]";
let chatHistoryPlaceholderEmitCount = 0;
const CHANNEL_AGNOSTIC_SESSION_SCOPES = new Set([
    "main",
    "direct",
    "dm",
    "group",
    "channel",
    "cron",
    "run",
    "subagent",
    "acp",
    "thread",
    "topic",
]);
const CHANNEL_SCOPED_SESSION_SHAPES = new Set(["direct", "dm", "group", "channel"]);
function resolveEffectiveChatHistoryMaxChars(cfg, maxChars) {
    if (typeof maxChars === "number") {
        return maxChars;
    }
    if (typeof cfg.gateway?.webchat?.chatHistoryMaxChars === "number") {
        return cfg.gateway.webchat.chatHistoryMaxChars;
    }
    return exports.DEFAULT_CHAT_HISTORY_TEXT_MAX_CHARS;
}
function buildTranscriptReplyText(payloads) {
    const chunks = payloads
        .map((payload) => {
        const parts = (0, reply_payload_1.resolveSendableOutboundReplyParts)(payload);
        const lines = [];
        if (typeof payload.replyToId === "string" && payload.replyToId.trim()) {
            lines.push(`[[reply_to:${payload.replyToId.trim()}]]`);
        }
        else if (payload.replyToCurrent) {
            lines.push("[[reply_to_current]]");
        }
        const text = payload.text?.trim();
        if (text && !(0, control_reply_text_js_1.isSuppressedControlReplyText)(text)) {
            lines.push(text);
        }
        for (const mediaUrl of parts.mediaUrls) {
            const trimmed = mediaUrl.trim();
            if (trimmed) {
                lines.push(`MEDIA:${trimmed}`);
            }
        }
        if (payload.audioAsVoice && parts.mediaUrls.some((mediaUrl) => (0, mime_js_1.isAudioFileName)(mediaUrl))) {
            lines.push("[[audio_as_voice]]");
        }
        return lines.join("\n").trim();
    })
        .filter(Boolean);
    return chunks.join("\n\n").trim();
}
function resolveChatSendOriginatingRoute(params) {
    if (params.explicitOrigin?.originatingChannel && params.explicitOrigin.originatingTo) {
        return {
            originatingChannel: params.explicitOrigin.originatingChannel,
            originatingTo: params.explicitOrigin.originatingTo,
            ...(params.explicitOrigin.accountId ? { accountId: params.explicitOrigin.accountId } : {}),
            ...(params.explicitOrigin.messageThreadId
                ? { messageThreadId: params.explicitOrigin.messageThreadId }
                : {}),
            explicitDeliverRoute: params.deliver === true,
        };
    }
    const shouldDeliverExternally = params.deliver === true;
    if (!shouldDeliverExternally) {
        return {
            originatingChannel: message_channel_js_1.INTERNAL_MESSAGE_CHANNEL,
            explicitDeliverRoute: false,
        };
    }
    const routeChannelCandidate = (0, message_channel_js_1.normalizeMessageChannel)(params.entry?.deliveryContext?.channel ??
        params.entry?.lastChannel ??
        params.entry?.origin?.provider);
    const routeToCandidate = params.entry?.deliveryContext?.to ?? params.entry?.lastTo;
    const routeAccountIdCandidate = params.entry?.deliveryContext?.accountId ??
        params.entry?.lastAccountId ??
        params.entry?.origin?.accountId ??
        undefined;
    const routeThreadIdCandidate = params.entry?.deliveryContext?.threadId ??
        params.entry?.lastThreadId ??
        params.entry?.origin?.threadId;
    if (params.sessionKey.length > primitives_js_1.CHAT_SEND_SESSION_KEY_MAX_LENGTH) {
        return {
            originatingChannel: message_channel_js_1.INTERNAL_MESSAGE_CHANNEL,
            explicitDeliverRoute: false,
        };
    }
    const parsedSessionKey = (0, session_key_utils_js_1.parseAgentSessionKey)(params.sessionKey);
    const sessionScopeParts = (parsedSessionKey?.rest ?? params.sessionKey)
        .split(":", 3)
        .filter(Boolean);
    const sessionScopeHead = sessionScopeParts[0];
    const sessionChannelHint = (0, message_channel_js_1.normalizeMessageChannel)(sessionScopeHead);
    const normalizedSessionScopeHead = (sessionScopeHead ?? "").trim().toLowerCase();
    const sessionPeerShapeCandidates = [sessionScopeParts[1], sessionScopeParts[2]]
        .map((part) => (part ?? "").trim().toLowerCase())
        .filter(Boolean);
    const isChannelAgnosticSessionScope = CHANNEL_AGNOSTIC_SESSION_SCOPES.has(normalizedSessionScopeHead);
    const isChannelScopedSession = sessionPeerShapeCandidates.some((part) => CHANNEL_SCOPED_SESSION_SHAPES.has(part));
    const hasLegacyChannelPeerShape = !isChannelScopedSession &&
        typeof sessionScopeParts[1] === "string" &&
        sessionChannelHint === routeChannelCandidate;
    const isFromWebchatClient = (0, message_channel_js_1.isWebchatClient)(params.client);
    const isFromGatewayCliClient = (0, message_channel_js_1.isGatewayCliClient)(params.client);
    const hasClientMetadata = (typeof params.client?.mode === "string" && params.client.mode.trim().length > 0) ||
        (typeof params.client?.id === "string" && params.client.id.trim().length > 0);
    const configuredMainKey = (params.mainKey ?? "main").trim().toLowerCase();
    const isConfiguredMainSessionScope = normalizedSessionScopeHead.length > 0 && normalizedSessionScopeHead === configuredMainKey;
    const canInheritConfiguredMainRoute = isConfiguredMainSessionScope &&
        params.hasConnectedClient &&
        (isFromGatewayCliClient || !hasClientMetadata);
    // Webchat clients never inherit external delivery routes. Configured-main
    // sessions are stricter than channel-scoped sessions: only CLI callers, or
    // legacy callers with no client metadata, may inherit the last external route.
    const canInheritDeliverableRoute = Boolean(!isFromWebchatClient &&
        sessionChannelHint &&
        sessionChannelHint !== message_channel_js_1.INTERNAL_MESSAGE_CHANNEL &&
        ((!isChannelAgnosticSessionScope && (isChannelScopedSession || hasLegacyChannelPeerShape)) ||
            canInheritConfiguredMainRoute));
    const hasDeliverableRoute = canInheritDeliverableRoute &&
        routeChannelCandidate &&
        routeChannelCandidate !== message_channel_js_1.INTERNAL_MESSAGE_CHANNEL &&
        typeof routeToCandidate === "string" &&
        routeToCandidate.trim().length > 0;
    if (!hasDeliverableRoute) {
        return {
            originatingChannel: message_channel_js_1.INTERNAL_MESSAGE_CHANNEL,
            explicitDeliverRoute: false,
        };
    }
    return {
        originatingChannel: routeChannelCandidate,
        originatingTo: routeToCandidate,
        accountId: routeAccountIdCandidate,
        messageThreadId: routeThreadIdCandidate,
        explicitDeliverRoute: true,
    };
}
function stripDisallowedChatControlChars(message) {
    let output = "";
    for (const char of message) {
        const code = char.charCodeAt(0);
        if (code === 9 || code === 10 || code === 13 || (code >= 32 && code !== 127)) {
            output += char;
        }
    }
    return output;
}
function sanitizeChatSendMessageInput(message) {
    const normalized = message.normalize("NFC");
    if (normalized.includes("\u0000")) {
        return { ok: false, error: "message must not contain null bytes" };
    }
    return { ok: true, message: stripDisallowedChatControlChars(normalized) };
}
function normalizeOptionalChatSystemReceipt(value) {
    if (value == null) {
        return { ok: true };
    }
    if (typeof value !== "string") {
        return { ok: false, error: "systemProvenanceReceipt must be a string" };
    }
    const sanitized = sanitizeChatSendMessageInput(value);
    if (!sanitized.ok) {
        return sanitized;
    }
    const receipt = sanitized.message.trim();
    return { ok: true, receipt: receipt || undefined };
}
function isAcpBridgeClient(client) {
    const info = client?.connect?.client;
    return (info?.id === client_info_js_1.GATEWAY_CLIENT_NAMES.CLI &&
        info?.mode === client_info_js_1.GATEWAY_CLIENT_MODES.CLI &&
        info?.displayName === "ACP" &&
        info?.version === "acp");
}
function canInjectSystemProvenance(client) {
    const scopes = Array.isArray(client?.connect?.scopes) ? client.connect.scopes : [];
    return scopes.includes(method_scopes_js_1.ADMIN_SCOPE);
}
async function persistChatSendImages(params) {
    if ((params.images.length === 0 && params.offloadedRefs.length === 0) ||
        isAcpBridgeClient(params.client)) {
        return [];
    }
    const inlineSaved = [];
    for (const img of params.images) {
        try {
            inlineSaved.push(await (0, store_js_1.saveMediaBuffer)(Buffer.from(img.data, "base64"), img.mimeType, "inbound"));
        }
        catch (err) {
            params.logGateway.warn(`chat.send: failed to persist inbound image (${img.mimeType}): ${(0, ws_log_js_1.formatForLog)(err)}`);
        }
    }
    const offloadedSaved = params.offloadedRefs.map((ref) => ({
        id: ref.id,
        path: ref.path,
        size: 0,
        contentType: ref.mimeType,
    }));
    if (params.imageOrder.length === 0) {
        return [...inlineSaved, ...offloadedSaved];
    }
    const saved = [];
    let inlineIndex = 0;
    let offloadedIndex = 0;
    for (const entry of params.imageOrder) {
        if (entry === "inline") {
            const inline = inlineSaved[inlineIndex++];
            if (inline) {
                saved.push(inline);
            }
            continue;
        }
        const offloaded = offloadedSaved[offloadedIndex++];
        if (offloaded) {
            saved.push(offloaded);
        }
    }
    for (; inlineIndex < inlineSaved.length; inlineIndex++) {
        const inline = inlineSaved[inlineIndex];
        if (inline) {
            saved.push(inline);
        }
    }
    for (; offloadedIndex < offloadedSaved.length; offloadedIndex++) {
        const offloaded = offloadedSaved[offloadedIndex];
        if (offloaded) {
            saved.push(offloaded);
        }
    }
    return saved;
}
function buildChatSendTranscriptMessage(params) {
    const mediaFields = resolveChatSendTranscriptMediaFields(params.savedImages);
    return {
        role: "user",
        content: params.message,
        timestamp: params.timestamp,
        ...mediaFields,
    };
}
function resolveChatSendTranscriptMediaFields(savedImages) {
    const mediaPaths = savedImages.map((entry) => entry.path);
    if (mediaPaths.length === 0) {
        return {};
    }
    const mediaTypes = savedImages.map((entry) => entry.contentType ?? "application/octet-stream");
    return {
        MediaPath: mediaPaths[0],
        MediaPaths: mediaPaths,
        MediaType: mediaTypes[0],
        MediaTypes: mediaTypes,
    };
}
function extractTranscriptUserText(content) {
    if (typeof content === "string") {
        return content;
    }
    if (!Array.isArray(content)) {
        return undefined;
    }
    const textBlocks = content
        .map((block) => block && typeof block === "object" && "text" in block ? block.text : undefined)
        .filter((text) => typeof text === "string");
    return textBlocks.length > 0 ? textBlocks.join("") : undefined;
}
async function rewriteChatSendUserTurnMediaPaths(params) {
    const mediaFields = resolveChatSendTranscriptMediaFields(params.savedImages);
    if (!("MediaPath" in mediaFields)) {
        return;
    }
    const sessionManager = pi_coding_agent_1.SessionManager.open(params.transcriptPath);
    const branch = sessionManager.getBranch();
    const target = [...branch].toReversed().find((entry) => {
        if (entry.type !== "message" || entry.message.role !== "user") {
            return false;
        }
        const existingPaths = Array.isArray(entry.message.MediaPaths)
            ? entry.message.MediaPaths
            : undefined;
        if ((typeof entry.message.MediaPath === "string" &&
            entry.message.MediaPath) ||
            (existingPaths && existingPaths.length > 0)) {
            return false;
        }
        return (extractTranscriptUserText(entry.message.content) === params.message);
    });
    if (!target || target.type !== "message") {
        return;
    }
    const rewrittenMessage = {
        ...target.message,
        ...mediaFields,
    };
    await (0, transcript_rewrite_js_1.rewriteTranscriptEntriesInSessionFile)({
        sessionFile: params.transcriptPath,
        sessionKey: params.sessionKey,
        request: {
            replacements: [
                {
                    entryId: target.id,
                    message: rewrittenMessage,
                },
            ],
        },
    });
}
function truncateChatHistoryText(text, maxChars = exports.DEFAULT_CHAT_HISTORY_TEXT_MAX_CHARS) {
    if (text.length <= maxChars) {
        return { text, truncated: false };
    }
    return {
        text: `${text.slice(0, maxChars)}\n...(truncated)...`,
        truncated: true,
    };
}
function isToolHistoryBlockType(type) {
    if (typeof type !== "string") {
        return false;
    }
    const normalized = type.trim().toLowerCase();
    return (normalized === "toolcall" ||
        normalized === "tool_call" ||
        normalized === "tooluse" ||
        normalized === "tool_use" ||
        normalized === "toolresult" ||
        normalized === "tool_result");
}
function extractChatHistoryBlockText(message) {
    if (!message || typeof message !== "object") {
        return undefined;
    }
    const entry = message;
    if (typeof entry.content === "string") {
        return entry.content;
    }
    if (typeof entry.text === "string") {
        return entry.text;
    }
    if (!Array.isArray(entry.content)) {
        return undefined;
    }
    const textParts = entry.content
        .map((block) => {
        if (!block || typeof block !== "object") {
            return undefined;
        }
        const typed = block;
        return typeof typed.text === "string" ? typed.text : undefined;
    })
        .filter((value) => typeof value === "string");
    return textParts.length > 0 ? textParts.join("\n") : undefined;
}
function sanitizeChatHistoryContentBlock(block, opts) {
    if (!block || typeof block !== "object") {
        return { block, changed: false };
    }
    const entry = { ...block };
    let changed = false;
    const preserveExactToolPayload = opts?.preserveExactToolPayload === true || isToolHistoryBlockType(entry.type);
    const maxChars = opts?.maxChars ?? exports.DEFAULT_CHAT_HISTORY_TEXT_MAX_CHARS;
    if (typeof entry.text === "string") {
        const stripped = (0, directive_tags_js_1.stripInlineDirectiveTagsForDisplay)(entry.text);
        if (preserveExactToolPayload) {
            entry.text = stripped.text;
            changed || (changed = stripped.changed);
        }
        else {
            const res = truncateChatHistoryText(stripped.text, maxChars);
            entry.text = res.text;
            changed || (changed = stripped.changed || res.truncated);
        }
    }
    if (typeof entry.content === "string") {
        const stripped = (0, directive_tags_js_1.stripInlineDirectiveTagsForDisplay)(entry.content);
        if (preserveExactToolPayload) {
            entry.content = stripped.text;
            changed || (changed = stripped.changed);
        }
        else {
            const res = truncateChatHistoryText(stripped.text, maxChars);
            entry.content = res.text;
            changed || (changed = stripped.changed || res.truncated);
        }
    }
    if (typeof entry.partialJson === "string") {
        if (!preserveExactToolPayload) {
            const res = truncateChatHistoryText(entry.partialJson, maxChars);
            entry.partialJson = res.text;
            changed || (changed = res.truncated);
        }
    }
    if (typeof entry.arguments === "string") {
        if (!preserveExactToolPayload) {
            const res = truncateChatHistoryText(entry.arguments, maxChars);
            entry.arguments = res.text;
            changed || (changed = res.truncated);
        }
    }
    if (typeof entry.thinking === "string") {
        const res = truncateChatHistoryText(entry.thinking, maxChars);
        entry.thinking = res.text;
        changed || (changed = res.truncated);
    }
    if ("thinkingSignature" in entry) {
        delete entry.thinkingSignature;
        changed = true;
    }
    const type = typeof entry.type === "string" ? entry.type : "";
    if (type === "image" && typeof entry.data === "string") {
        const bytes = Buffer.byteLength(entry.data, "utf8");
        delete entry.data;
        entry.omitted = true;
        entry.bytes = bytes;
        changed = true;
    }
    return { block: changed ? entry : block, changed };
}
function sanitizeAssistantPhasedContentBlocks(content) {
    const hasExplicitPhasedText = content.some((block) => {
        if (!block || typeof block !== "object") {
            return false;
        }
        const entry = block;
        return (entry.type === "text" && Boolean((0, chat_message_content_js_1.parseAssistantTextSignature)(entry.textSignature)?.phase));
    });
    if (!hasExplicitPhasedText) {
        return { content, changed: false };
    }
    const filtered = content.filter((block) => {
        if (!block || typeof block !== "object") {
            return true;
        }
        const entry = block;
        if (entry.type !== "text") {
            return true;
        }
        return (0, chat_message_content_js_1.parseAssistantTextSignature)(entry.textSignature)?.phase === "final_answer";
    });
    return {
        content: filtered,
        changed: filtered.length !== content.length,
    };
}
/**
 * Validate that a value is a finite number, returning undefined otherwise.
 */
function toFiniteNumber(x) {
    return typeof x === "number" && Number.isFinite(x) ? x : undefined;
}
/**
 * Sanitize usage metadata to ensure only finite numeric fields are included.
 * Prevents UI crashes from malformed transcript JSON.
 */
function sanitizeUsage(raw) {
    if (!raw || typeof raw !== "object") {
        return undefined;
    }
    const u = raw;
    const out = {};
    // Whitelist known usage fields and validate they're finite numbers
    const knownFields = [
        "input",
        "output",
        "totalTokens",
        "inputTokens",
        "outputTokens",
        "cacheRead",
        "cacheWrite",
        "cache_read_input_tokens",
        "cache_creation_input_tokens",
    ];
    for (const k of knownFields) {
        const n = toFiniteNumber(u[k]);
        if (n !== undefined) {
            out[k] = n;
        }
    }
    // Preserve nested usage.cost when present
    if ("cost" in u && u.cost != null && typeof u.cost === "object") {
        const sanitizedCost = sanitizeCost(u.cost);
        if (sanitizedCost) {
            out.cost = sanitizedCost;
        }
    }
    return Object.keys(out).length > 0 ? out : undefined;
}
/**
 * Sanitize cost metadata to ensure only finite numeric fields are included.
 * Prevents UI crashes from calling .toFixed() on non-numbers.
 */
function sanitizeCost(raw) {
    if (!raw || typeof raw !== "object") {
        return undefined;
    }
    const c = raw;
    const total = toFiniteNumber(c.total);
    return total !== undefined ? { total } : undefined;
}
function sanitizeChatHistoryMessage(message, maxChars = exports.DEFAULT_CHAT_HISTORY_TEXT_MAX_CHARS) {
    if (!message || typeof message !== "object") {
        return { message, changed: false };
    }
    const entry = { ...message };
    let changed = false;
    const role = typeof entry.role === "string" ? entry.role.toLowerCase() : "";
    const preserveExactToolPayload = role === "toolresult" ||
        role === "tool_result" ||
        role === "tool" ||
        role === "function" ||
        typeof entry.toolName === "string" ||
        typeof entry.tool_name === "string" ||
        typeof entry.toolCallId === "string" ||
        typeof entry.tool_call_id === "string";
    if ("details" in entry) {
        delete entry.details;
        changed = true;
    }
    // Keep usage/cost so the chat UI can render per-message token and cost badges.
    // Only retain usage/cost on assistant messages and validate numeric fields to prevent UI crashes.
    if (entry.role !== "assistant") {
        if ("usage" in entry) {
            delete entry.usage;
            changed = true;
        }
        if ("cost" in entry) {
            delete entry.cost;
            changed = true;
        }
    }
    else {
        // Validate and sanitize usage/cost for assistant messages
        if ("usage" in entry) {
            const sanitized = sanitizeUsage(entry.usage);
            if (sanitized) {
                entry.usage = sanitized;
            }
            else {
                delete entry.usage;
            }
            changed = true;
        }
        if ("cost" in entry) {
            const sanitized = sanitizeCost(entry.cost);
            if (sanitized) {
                entry.cost = sanitized;
            }
            else {
                delete entry.cost;
            }
            changed = true;
        }
    }
    if (typeof entry.content === "string") {
        const stripped = (0, directive_tags_js_1.stripInlineDirectiveTagsForDisplay)(entry.content);
        if (preserveExactToolPayload) {
            entry.content = stripped.text;
            changed || (changed = stripped.changed);
        }
        else {
            const res = truncateChatHistoryText(stripped.text, maxChars);
            entry.content = res.text;
            changed || (changed = stripped.changed || res.truncated);
        }
    }
    else if (Array.isArray(entry.content)) {
        const updated = entry.content.map((block) => sanitizeChatHistoryContentBlock(block, { preserveExactToolPayload, maxChars }));
        if (updated.some((item) => item.changed)) {
            entry.content = updated.map((item) => item.block);
            changed = true;
        }
        if (entry.role === "assistant" && Array.isArray(entry.content)) {
            const sanitizedPhases = sanitizeAssistantPhasedContentBlocks(entry.content);
            if (sanitizedPhases.changed) {
                entry.content = sanitizedPhases.content;
                changed = true;
            }
        }
    }
    if (typeof entry.text === "string") {
        const stripped = (0, directive_tags_js_1.stripInlineDirectiveTagsForDisplay)(entry.text);
        if (preserveExactToolPayload) {
            entry.text = stripped.text;
            changed || (changed = stripped.changed);
        }
        else {
            const res = truncateChatHistoryText(stripped.text, maxChars);
            entry.text = res.text;
            changed || (changed = stripped.changed || res.truncated);
        }
    }
    return { message: changed ? entry : message, changed };
}
/**
 * Extract the visible text from an assistant history message for silent-token checks.
 * Returns `undefined` for non-assistant messages or messages with no extractable text.
 * When `entry.text` is present it takes precedence over `entry.content` to avoid
 * dropping messages that carry real text alongside a stale `content: "NO_REPLY"`.
 */
function extractAssistantTextForSilentCheck(message) {
    if (!message || typeof message !== "object") {
        return undefined;
    }
    const entry = message;
    if (entry.role !== "assistant") {
        return undefined;
    }
    if (typeof entry.text === "string") {
        return entry.text;
    }
    if (typeof entry.content === "string") {
        return entry.content;
    }
    if (!Array.isArray(entry.content) || entry.content.length === 0) {
        return undefined;
    }
    const texts = [];
    for (const block of entry.content) {
        if (!block || typeof block !== "object") {
            return undefined;
        }
        const typed = block;
        if (typed.type !== "text" || typeof typed.text !== "string") {
            return undefined;
        }
        texts.push(typed.text);
    }
    return texts.length > 0 ? texts.join("\n") : undefined;
}
function hasAssistantNonTextContent(message) {
    if (!message || typeof message !== "object") {
        return false;
    }
    const content = message.content;
    if (!Array.isArray(content)) {
        return false;
    }
    return content.some((block) => block && typeof block === "object" && block.type !== "text");
}
function shouldDropAssistantHistoryMessage(message) {
    if (!message || typeof message !== "object") {
        return false;
    }
    const entry = message;
    if (entry.role !== "assistant") {
        return false;
    }
    if ((0, chat_message_content_js_1.resolveAssistantMessagePhase)(message) === "commentary") {
        return true;
    }
    const text = extractAssistantTextForSilentCheck(message);
    if (text === undefined || !(0, control_reply_text_js_1.isSuppressedControlReplyText)(text)) {
        return false;
    }
    return !hasAssistantNonTextContent(message);
}
function sanitizeChatHistoryMessages(messages, maxChars = exports.DEFAULT_CHAT_HISTORY_TEXT_MAX_CHARS) {
    if (messages.length === 0) {
        return messages;
    }
    let changed = false;
    const next = [];
    for (const message of messages) {
        if (shouldDropAssistantHistoryMessage(message)) {
            changed = true;
            continue;
        }
        const res = sanitizeChatHistoryMessage(message, maxChars);
        changed || (changed = res.changed);
        if (shouldDropAssistantHistoryMessage(res.message)) {
            changed = true;
            continue;
        }
        next.push(res.message);
    }
    return changed ? next : messages;
}
function appendCanvasBlockToAssistantHistoryMessage(params) {
    const preview = params.preview;
    if (!preview || !params.message || typeof params.message !== "object") {
        return params.message;
    }
    const entry = params.message;
    const baseContent = Array.isArray(entry.content)
        ? [...entry.content]
        : typeof entry.content === "string"
            ? [{ type: "text", text: entry.content }]
            : typeof entry.text === "string"
                ? [{ type: "text", text: entry.text }]
                : [];
    const alreadyPresent = baseContent.some((block) => {
        if (!block || typeof block !== "object") {
            return false;
        }
        const typed = block;
        return (typed.type === "canvas" &&
            typed.preview &&
            typeof typed.preview === "object" &&
            ((typed.preview.viewId &&
                typed.preview.viewId === preview.viewId) ||
                (typed.preview.url &&
                    typed.preview.url === preview.url)));
    });
    if (!alreadyPresent) {
        baseContent.push({
            type: "canvas",
            preview,
            rawText: params.rawText,
        });
    }
    return {
        ...entry,
        content: baseContent,
    };
}
function messageContainsToolHistoryContent(message) {
    if (!message || typeof message !== "object") {
        return false;
    }
    const entry = message;
    if (typeof entry.toolCallId === "string" ||
        typeof entry.tool_call_id === "string" ||
        typeof entry.toolName === "string" ||
        typeof entry.tool_name === "string") {
        return true;
    }
    if (!Array.isArray(entry.content)) {
        return false;
    }
    return entry.content.some((block) => {
        if (!block || typeof block !== "object") {
            return false;
        }
        return isToolHistoryBlockType(block.type);
    });
}
function augmentChatHistoryWithCanvasBlocks(messages) {
    if (messages.length === 0) {
        return messages;
    }
    const next = [...messages];
    let changed = false;
    let lastAssistantIndex = -1;
    let lastRenderableAssistantIndex = -1;
    const pending = [];
    for (let index = 0; index < next.length; index++) {
        const message = next[index];
        if (!message || typeof message !== "object") {
            continue;
        }
        const entry = message;
        const role = typeof entry.role === "string" ? entry.role.toLowerCase() : "";
        if (role === "assistant") {
            lastAssistantIndex = index;
            if (!messageContainsToolHistoryContent(entry)) {
                lastRenderableAssistantIndex = index;
                if (pending.length > 0) {
                    let target = next[index];
                    for (const item of pending) {
                        target = appendCanvasBlockToAssistantHistoryMessage({
                            message: target,
                            preview: item.preview,
                            rawText: item.rawText,
                        });
                    }
                    next[index] = target;
                    pending.length = 0;
                    changed = true;
                }
            }
            continue;
        }
        if (!messageContainsToolHistoryContent(entry)) {
            continue;
        }
        const toolName = typeof entry.toolName === "string"
            ? entry.toolName
            : typeof entry.tool_name === "string"
                ? entry.tool_name
                : undefined;
        const text = extractChatHistoryBlockText(entry);
        const preview = (0, canvas_render_js_1.extractCanvasFromText)(text, toolName);
        if (!preview) {
            continue;
        }
        pending.push({
            preview,
            rawText: text ?? null,
        });
    }
    if (pending.length > 0) {
        const targetIndex = lastRenderableAssistantIndex >= 0 ? lastRenderableAssistantIndex : lastAssistantIndex;
        if (targetIndex >= 0) {
            let target = next[targetIndex];
            for (const item of pending) {
                target = appendCanvasBlockToAssistantHistoryMessage({
                    message: target,
                    preview: item.preview,
                    rawText: item.rawText,
                });
            }
            next[targetIndex] = target;
            changed = true;
        }
    }
    return changed ? next : messages;
}
function buildOversizedHistoryPlaceholder(message) {
    const role = message &&
        typeof message === "object" &&
        typeof message.role === "string"
        ? message.role
        : "assistant";
    const timestamp = message &&
        typeof message === "object" &&
        typeof message.timestamp === "number"
        ? message.timestamp
        : Date.now();
    return {
        role,
        timestamp,
        content: [{ type: "text", text: CHAT_HISTORY_OVERSIZED_PLACEHOLDER }],
        __openclaw: { truncated: true, reason: "oversized" },
    };
}
function replaceOversizedChatHistoryMessages(params) {
    const { messages, maxSingleMessageBytes } = params;
    if (messages.length === 0) {
        return { messages, replacedCount: 0 };
    }
    let replacedCount = 0;
    const next = messages.map((message) => {
        if ((0, json_utf8_bytes_js_1.jsonUtf8Bytes)(message) <= maxSingleMessageBytes) {
            return message;
        }
        replacedCount += 1;
        return buildOversizedHistoryPlaceholder(message);
    });
    return { messages: replacedCount > 0 ? next : messages, replacedCount };
}
function enforceChatHistoryFinalBudget(params) {
    const { messages, maxBytes } = params;
    if (messages.length === 0) {
        return { messages, placeholderCount: 0 };
    }
    if ((0, json_utf8_bytes_js_1.jsonUtf8Bytes)(messages) <= maxBytes) {
        return { messages, placeholderCount: 0 };
    }
    const last = messages.at(-1);
    if (last && (0, json_utf8_bytes_js_1.jsonUtf8Bytes)([last]) <= maxBytes) {
        return { messages: [last], placeholderCount: 0 };
    }
    const placeholder = buildOversizedHistoryPlaceholder(last);
    if ((0, json_utf8_bytes_js_1.jsonUtf8Bytes)([placeholder]) <= maxBytes) {
        return { messages: [placeholder], placeholderCount: 1 };
    }
    return { messages: [], placeholderCount: 0 };
}
function resolveTranscriptPath(params) {
    const { sessionId, storePath, sessionFile, agentId } = params;
    if (!storePath && !sessionFile) {
        return null;
    }
    try {
        const sessionsDir = storePath ? node_path_1.default.dirname(storePath) : undefined;
        return (0, sessions_js_1.resolveSessionFilePath)(sessionId, sessionFile ? { sessionFile } : undefined, sessionsDir || agentId ? { sessionsDir, agentId } : undefined);
    }
    catch {
        return null;
    }
}
function ensureTranscriptFile(params) {
    if (node_fs_1.default.existsSync(params.transcriptPath)) {
        return { ok: true };
    }
    try {
        node_fs_1.default.mkdirSync(node_path_1.default.dirname(params.transcriptPath), { recursive: true });
        const header = {
            type: "session",
            version: pi_coding_agent_1.CURRENT_SESSION_VERSION,
            id: params.sessionId,
            timestamp: new Date().toISOString(),
            cwd: process.cwd(),
        };
        node_fs_1.default.writeFileSync(params.transcriptPath, `${JSON.stringify(header)}\n`, {
            encoding: "utf-8",
            mode: 0o600,
        });
        return { ok: true };
    }
    catch (err) {
        return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
}
function transcriptHasIdempotencyKey(transcriptPath, idempotencyKey) {
    try {
        const lines = node_fs_1.default.readFileSync(transcriptPath, "utf-8").split(/\r?\n/);
        for (const line of lines) {
            if (!line.trim()) {
                continue;
            }
            const parsed = JSON.parse(line);
            if (parsed?.message?.idempotencyKey === idempotencyKey) {
                return true;
            }
        }
        return false;
    }
    catch {
        return false;
    }
}
function appendAssistantTranscriptMessage(params) {
    const transcriptPath = resolveTranscriptPath({
        sessionId: params.sessionId,
        storePath: params.storePath,
        sessionFile: params.sessionFile,
        agentId: params.agentId,
    });
    if (!transcriptPath) {
        return { ok: false, error: "transcript path not resolved" };
    }
    if (!node_fs_1.default.existsSync(transcriptPath)) {
        if (!params.createIfMissing) {
            return { ok: false, error: "transcript file not found" };
        }
        const ensured = ensureTranscriptFile({
            transcriptPath,
            sessionId: params.sessionId,
        });
        if (!ensured.ok) {
            return { ok: false, error: ensured.error ?? "failed to create transcript file" };
        }
    }
    if (params.idempotencyKey && transcriptHasIdempotencyKey(transcriptPath, params.idempotencyKey)) {
        return { ok: true };
    }
    return (0, chat_transcript_inject_js_1.appendInjectedAssistantMessageToTranscript)({
        transcriptPath,
        message: params.message,
        label: params.label,
        content: params.content,
        idempotencyKey: params.idempotencyKey,
        abortMeta: params.abortMeta,
    });
}
function collectSessionAbortPartials(params) {
    const out = [];
    for (const [runId, active] of params.chatAbortControllers) {
        if (!params.runIds.has(runId)) {
            continue;
        }
        const text = params.chatRunBuffers.get(runId);
        if (!text || !text.trim()) {
            continue;
        }
        out.push({
            runId,
            sessionId: active.sessionId,
            text,
            abortOrigin: params.abortOrigin,
        });
    }
    return out;
}
function persistAbortedPartials(params) {
    if (params.snapshots.length === 0) {
        return;
    }
    const { storePath, entry } = (0, session_utils_js_1.loadSessionEntry)(params.sessionKey);
    for (const snapshot of params.snapshots) {
        const sessionId = entry?.sessionId ?? snapshot.sessionId ?? snapshot.runId;
        const appended = appendAssistantTranscriptMessage({
            message: snapshot.text,
            sessionId,
            storePath,
            sessionFile: entry?.sessionFile,
            createIfMissing: true,
            idempotencyKey: `${snapshot.runId}:assistant`,
            abortMeta: {
                aborted: true,
                origin: snapshot.abortOrigin,
                runId: snapshot.runId,
            },
        });
        if (!appended.ok) {
            params.context.logGateway.warn(`chat.abort transcript append failed: ${appended.error ?? "unknown error"}`);
        }
    }
}
function createChatAbortOps(context) {
    return {
        chatAbortControllers: context.chatAbortControllers,
        chatRunBuffers: context.chatRunBuffers,
        chatDeltaSentAt: context.chatDeltaSentAt,
        chatDeltaLastBroadcastLen: context.chatDeltaLastBroadcastLen,
        chatAbortedRuns: context.chatAbortedRuns,
        removeChatRun: context.removeChatRun,
        agentRunSeq: context.agentRunSeq,
        broadcast: context.broadcast,
        nodeSendToSession: context.nodeSendToSession,
    };
}
function normalizeOptionalText(value) {
    const trimmed = value?.trim();
    return trimmed || undefined;
}
function normalizeExplicitChatSendOrigin(params) {
    const originatingChannel = normalizeOptionalText(params.originatingChannel);
    const originatingTo = normalizeOptionalText(params.originatingTo);
    const accountId = normalizeOptionalText(params.accountId);
    const messageThreadId = normalizeOptionalText(params.messageThreadId);
    const hasAnyExplicitOriginField = Boolean(originatingChannel || originatingTo || accountId || messageThreadId);
    if (!hasAnyExplicitOriginField) {
        return { ok: true };
    }
    const normalizedChannel = (0, message_channel_js_1.normalizeMessageChannel)(originatingChannel);
    if (!normalizedChannel) {
        return {
            ok: false,
            error: "originatingChannel is required when using originating route fields",
        };
    }
    if (!originatingTo) {
        return {
            ok: false,
            error: "originatingTo is required when using originating route fields",
        };
    }
    return {
        ok: true,
        value: {
            originatingChannel: normalizedChannel,
            originatingTo,
            ...(accountId ? { accountId } : {}),
            ...(messageThreadId ? { messageThreadId } : {}),
        },
    };
}
function resolveChatAbortRequester(client) {
    const scopes = Array.isArray(client?.connect?.scopes) ? client.connect.scopes : [];
    return {
        connId: normalizeOptionalText(client?.connId),
        deviceId: normalizeOptionalText(client?.connect?.device?.id),
        isAdmin: scopes.includes(method_scopes_js_1.ADMIN_SCOPE),
    };
}
function canRequesterAbortChatRun(entry, requester) {
    if (requester.isAdmin) {
        return true;
    }
    const ownerDeviceId = normalizeOptionalText(entry.ownerDeviceId);
    const ownerConnId = normalizeOptionalText(entry.ownerConnId);
    if (!ownerDeviceId && !ownerConnId) {
        return true;
    }
    if (ownerDeviceId && requester.deviceId && ownerDeviceId === requester.deviceId) {
        return true;
    }
    if (ownerConnId && requester.connId && ownerConnId === requester.connId) {
        return true;
    }
    return false;
}
function resolveAuthorizedRunIdsForSession(params) {
    const authorizedRunIds = [];
    let matchedSessionRuns = 0;
    for (const [runId, active] of params.chatAbortControllers) {
        if (active.sessionKey !== params.sessionKey) {
            continue;
        }
        matchedSessionRuns += 1;
        if (canRequesterAbortChatRun(active, params.requester)) {
            authorizedRunIds.push(runId);
        }
    }
    return {
        matchedSessionRuns,
        authorizedRunIds,
    };
}
function abortChatRunsForSessionKeyWithPartials(params) {
    const { matchedSessionRuns, authorizedRunIds } = resolveAuthorizedRunIdsForSession({
        chatAbortControllers: params.context.chatAbortControllers,
        sessionKey: params.sessionKey,
        requester: params.requester,
    });
    if (authorizedRunIds.length === 0) {
        return {
            aborted: false,
            runIds: [],
            unauthorized: matchedSessionRuns > 0,
        };
    }
    const authorizedRunIdSet = new Set(authorizedRunIds);
    const snapshots = collectSessionAbortPartials({
        chatAbortControllers: params.context.chatAbortControllers,
        chatRunBuffers: params.context.chatRunBuffers,
        runIds: authorizedRunIdSet,
        abortOrigin: params.abortOrigin,
    });
    const runIds = [];
    for (const runId of authorizedRunIds) {
        const res = (0, chat_abort_js_1.abortChatRunById)(params.ops, {
            runId,
            sessionKey: params.sessionKey,
            stopReason: params.stopReason,
        });
        if (res.aborted) {
            runIds.push(runId);
        }
    }
    const res = { aborted: runIds.length > 0, runIds, unauthorized: false };
    if (res.aborted) {
        persistAbortedPartials({
            context: params.context,
            sessionKey: params.sessionKey,
            snapshots,
        });
    }
    return res;
}
function nextChatSeq(context, runId) {
    const next = (context.agentRunSeq.get(runId) ?? 0) + 1;
    context.agentRunSeq.set(runId, next);
    return next;
}
function broadcastChatFinal(params) {
    const seq = nextChatSeq({ agentRunSeq: params.context.agentRunSeq }, params.runId);
    const strippedEnvelopeMessage = (0, chat_sanitize_js_1.stripEnvelopeFromMessage)(params.message);
    const payload = {
        runId: params.runId,
        sessionKey: params.sessionKey,
        seq,
        state: "final",
        message: (0, directive_tags_js_1.stripInlineDirectiveTagsFromMessageForDisplay)(strippedEnvelopeMessage),
    };
    params.context.broadcast("chat", payload);
    params.context.nodeSendToSession(params.sessionKey, "chat", payload);
    params.context.agentRunSeq.delete(params.runId);
}
function isBtwReplyPayload(payload) {
    return (typeof payload?.btw?.question === "string" &&
        payload.btw.question.trim().length > 0 &&
        typeof payload.text === "string" &&
        payload.text.trim().length > 0);
}
function broadcastSideResult(params) {
    const seq = nextChatSeq({ agentRunSeq: params.context.agentRunSeq }, params.payload.runId);
    params.context.broadcast("chat.side_result", {
        ...params.payload,
        seq,
    });
    params.context.nodeSendToSession(params.payload.sessionKey, "chat.side_result", {
        ...params.payload,
        seq,
    });
}
function broadcastChatError(params) {
    const seq = nextChatSeq({ agentRunSeq: params.context.agentRunSeq }, params.runId);
    const payload = {
        runId: params.runId,
        sessionKey: params.sessionKey,
        seq,
        state: "error",
        errorMessage: params.errorMessage,
    };
    params.context.broadcast("chat", payload);
    params.context.nodeSendToSession(params.sessionKey, "chat", payload);
    params.context.agentRunSeq.delete(params.runId);
}
exports.chatHandlers = {
    "chat.history": async ({ params, respond, context }) => {
        if (!(0, index_js_1.validateChatHistoryParams)(params)) {
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, `invalid chat.history params: ${(0, index_js_1.formatValidationErrors)(index_js_1.validateChatHistoryParams.errors)}`));
            return;
        }
        const { sessionKey, limit, maxChars } = params;
        const { cfg, storePath, entry } = (0, session_utils_js_1.loadSessionEntry)(sessionKey);
        const sessionId = entry?.sessionId;
        const sessionAgentId = (0, agent_scope_js_1.resolveSessionAgentId)({ sessionKey, config: cfg });
        const resolvedSessionModel = (0, session_utils_js_1.resolveSessionModelRef)(cfg, entry, sessionAgentId);
        const localMessages = sessionId && storePath ? (0, session_utils_js_1.readSessionMessages)(sessionId, storePath, entry?.sessionFile) : [];
        const rawMessages = (0, cli_session_history_js_1.augmentChatHistoryWithCliSessionImports)({
            entry,
            provider: resolvedSessionModel.provider,
            localMessages,
        });
        const hardMax = 1000;
        const defaultLimit = 200;
        const requested = typeof limit === "number" ? limit : defaultLimit;
        const max = Math.min(hardMax, requested);
        const effectiveMaxChars = resolveEffectiveChatHistoryMaxChars(cfg, maxChars);
        const sliced = rawMessages.length > max ? rawMessages.slice(-max) : rawMessages;
        const sanitized = (0, chat_sanitize_js_1.stripEnvelopeFromMessages)(sliced);
        const normalized = augmentChatHistoryWithCanvasBlocks(sanitizeChatHistoryMessages(sanitized, effectiveMaxChars));
        const maxHistoryBytes = (0, server_constants_js_1.getMaxChatHistoryMessagesBytes)();
        const perMessageHardCap = Math.min(CHAT_HISTORY_MAX_SINGLE_MESSAGE_BYTES, maxHistoryBytes);
        const replaced = replaceOversizedChatHistoryMessages({
            messages: normalized,
            maxSingleMessageBytes: perMessageHardCap,
        });
        const capped = (0, session_utils_js_1.capArrayByJsonBytes)(replaced.messages, maxHistoryBytes).items;
        const bounded = enforceChatHistoryFinalBudget({ messages: capped, maxBytes: maxHistoryBytes });
        const placeholderCount = replaced.replacedCount + bounded.placeholderCount;
        if (placeholderCount > 0) {
            chatHistoryPlaceholderEmitCount += placeholderCount;
            context.logGateway.debug(`chat.history omitted oversized payloads placeholders=${placeholderCount} total=${chatHistoryPlaceholderEmitCount}`);
        }
        let thinkingLevel = entry?.thinkingLevel;
        if (!thinkingLevel) {
            const catalog = await context.loadGatewayModelCatalog();
            thinkingLevel = (0, model_selection_js_1.resolveThinkingDefault)({
                cfg,
                provider: resolvedSessionModel.provider,
                model: resolvedSessionModel.model,
                catalog,
            });
        }
        const verboseLevel = entry?.verboseLevel ?? cfg.agents?.defaults?.verboseDefault;
        respond(true, {
            sessionKey,
            sessionId,
            messages: bounded.messages,
            thinkingLevel,
            fastMode: entry?.fastMode,
            verboseLevel,
        });
    },
    "chat.abort": ({ params, respond, context, client }) => {
        if (!(0, index_js_1.validateChatAbortParams)(params)) {
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, `invalid chat.abort params: ${(0, index_js_1.formatValidationErrors)(index_js_1.validateChatAbortParams.errors)}`));
            return;
        }
        const { sessionKey: rawSessionKey, runId } = params;
        const ops = createChatAbortOps(context);
        const requester = resolveChatAbortRequester(client);
        if (!runId) {
            const res = abortChatRunsForSessionKeyWithPartials({
                context,
                ops,
                sessionKey: rawSessionKey,
                abortOrigin: "rpc",
                stopReason: "rpc",
                requester,
            });
            if (res.unauthorized) {
                respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, "unauthorized"));
                return;
            }
            respond(true, { ok: true, aborted: res.aborted, runIds: res.runIds });
            return;
        }
        const active = context.chatAbortControllers.get(runId);
        if (!active) {
            respond(true, { ok: true, aborted: false, runIds: [] });
            return;
        }
        if (active.sessionKey !== rawSessionKey) {
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, "runId does not match sessionKey"));
            return;
        }
        if (!canRequesterAbortChatRun(active, requester)) {
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, "unauthorized"));
            return;
        }
        const partialText = context.chatRunBuffers.get(runId);
        const res = (0, chat_abort_js_1.abortChatRunById)(ops, {
            runId,
            sessionKey: rawSessionKey,
            stopReason: "rpc",
        });
        if (res.aborted && partialText && partialText.trim()) {
            persistAbortedPartials({
                context,
                sessionKey: rawSessionKey,
                snapshots: [
                    {
                        runId,
                        sessionId: active.sessionId,
                        text: partialText,
                        abortOrigin: "rpc",
                    },
                ],
            });
        }
        respond(true, {
            ok: true,
            aborted: res.aborted,
            runIds: res.aborted ? [runId] : [],
        });
    },
    "chat.send": async ({ params, respond, context, client }) => {
        if (!(0, index_js_1.validateChatSendParams)(params)) {
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, `invalid chat.send params: ${(0, index_js_1.formatValidationErrors)(index_js_1.validateChatSendParams.errors)}`));
            return;
        }
        const p = params;
        const explicitOriginResult = normalizeExplicitChatSendOrigin({
            originatingChannel: p.originatingChannel,
            originatingTo: p.originatingTo,
            accountId: p.originatingAccountId,
            messageThreadId: p.originatingThreadId,
        });
        if (!explicitOriginResult.ok) {
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, explicitOriginResult.error));
            return;
        }
        if ((p.systemInputProvenance || p.systemProvenanceReceipt || explicitOriginResult.value) &&
            !canInjectSystemProvenance(client)) {
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, p.systemInputProvenance || p.systemProvenanceReceipt
                ? "system provenance fields require admin scope"
                : "originating route fields require admin scope"));
            return;
        }
        const sanitizedMessageResult = sanitizeChatSendMessageInput(p.message);
        if (!sanitizedMessageResult.ok) {
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, sanitizedMessageResult.error));
            return;
        }
        const systemReceiptResult = normalizeOptionalChatSystemReceipt(p.systemProvenanceReceipt);
        if (!systemReceiptResult.ok) {
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, systemReceiptResult.error));
            return;
        }
        const inboundMessage = sanitizedMessageResult.message;
        const systemInputProvenance = (0, input_provenance_js_1.normalizeInputProvenance)(p.systemInputProvenance);
        const systemProvenanceReceipt = systemReceiptResult.receipt;
        const stopCommand = (0, chat_abort_js_1.isChatStopCommandText)(inboundMessage);
        const normalizedAttachments = (0, attachment_normalize_js_1.normalizeRpcAttachmentsToChatAttachments)(p.attachments);
        const rawMessage = inboundMessage.trim();
        if (!rawMessage && normalizedAttachments.length === 0) {
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, "message or attachment required"));
            return;
        }
        const rawSessionKey = p.sessionKey;
        const { cfg, entry, canonicalKey: sessionKey } = (0, session_utils_js_1.loadSessionEntry)(rawSessionKey);
        const agentId = (0, agent_scope_js_1.resolveSessionAgentId)({
            sessionKey,
            config: cfg,
        });
        let parsedMessage = inboundMessage;
        let parsedImages = [];
        let imageOrder = [];
        let offloadedRefs = [];
        const timeoutMs = (0, timeout_js_1.resolveAgentTimeoutMs)({
            cfg,
            overrideMs: p.timeoutMs,
        });
        const now = Date.now();
        const clientRunId = p.idempotencyKey;
        const sendPolicy = (0, send_policy_js_1.resolveSendPolicy)({
            cfg,
            entry,
            sessionKey,
            channel: entry?.channel,
            chatType: entry?.chatType,
        });
        if (sendPolicy === "deny") {
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, "send blocked by session policy"));
            return;
        }
        if (stopCommand) {
            const res = abortChatRunsForSessionKeyWithPartials({
                context,
                ops: createChatAbortOps(context),
                sessionKey: rawSessionKey,
                abortOrigin: "stop-command",
                stopReason: "stop",
                requester: resolveChatAbortRequester(client),
            });
            if (res.unauthorized) {
                respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, "unauthorized"));
                return;
            }
            respond(true, { ok: true, aborted: res.aborted, runIds: res.runIds });
            return;
        }
        const cached = context.dedupe.get(`chat:${clientRunId}`);
        if (cached) {
            respond(cached.ok, cached.payload, cached.error, {
                cached: true,
            });
            return;
        }
        const activeExisting = context.chatAbortControllers.get(clientRunId);
        if (activeExisting) {
            respond(true, { runId: clientRunId, status: "in_flight" }, undefined, {
                cached: true,
                runId: clientRunId,
            });
            return;
        }
        if (normalizedAttachments.length > 0) {
            const modelRef = (0, session_utils_js_1.resolveSessionModelRef)(cfg, entry, agentId);
            const supportsImages = await (0, session_utils_js_1.resolveGatewayModelSupportsImages)({
                loadGatewayModelCatalog: context.loadGatewayModelCatalog,
                provider: modelRef.provider,
                model: modelRef.model,
            });
            try {
                const parsed = await (0, chat_attachments_js_1.parseMessageWithAttachments)(inboundMessage, normalizedAttachments, {
                    maxBytes: 5000000,
                    log: context.logGateway,
                    supportsImages,
                });
                parsedMessage = parsed.message;
                parsedImages = parsed.images;
                imageOrder = parsed.imageOrder;
                offloadedRefs = parsed.offloadedRefs;
            }
            catch (err) {
                respond(false, undefined, (0, index_js_1.errorShape)(err instanceof chat_attachments_js_2.MediaOffloadError ? index_js_1.ErrorCodes.UNAVAILABLE : index_js_1.ErrorCodes.INVALID_REQUEST, String(err)));
                return;
            }
        }
        try {
            const abortController = new AbortController();
            context.chatAbortControllers.set(clientRunId, {
                controller: abortController,
                sessionId: entry?.sessionId ?? clientRunId,
                sessionKey: rawSessionKey,
                startedAtMs: now,
                expiresAtMs: (0, chat_abort_js_1.resolveChatRunExpiresAtMs)({ now, timeoutMs }),
                ownerConnId: normalizeOptionalText(client?.connId),
                ownerDeviceId: normalizeOptionalText(client?.connect?.device?.id),
            });
            const ackPayload = {
                runId: clientRunId,
                status: "started",
            };
            respond(true, ackPayload, undefined, { runId: clientRunId });
            const persistedImagesPromise = persistChatSendImages({
                images: parsedImages,
                imageOrder,
                offloadedRefs,
                client,
                logGateway: context.logGateway,
            });
            const trimmedMessage = parsedMessage.trim();
            const injectThinking = Boolean(p.thinking && trimmedMessage && !trimmedMessage.startsWith("/"));
            const commandBody = injectThinking ? `/think ${p.thinking} ${parsedMessage}` : parsedMessage;
            const messageForAgent = systemProvenanceReceipt
                ? [systemProvenanceReceipt, parsedMessage].filter(Boolean).join("\n\n")
                : parsedMessage;
            const clientInfo = client?.connect?.client;
            const { originatingChannel, originatingTo, accountId, messageThreadId, explicitDeliverRoute, } = resolveChatSendOriginatingRoute({
                client: clientInfo,
                deliver: p.deliver,
                entry,
                explicitOrigin: explicitOriginResult.value,
                hasConnectedClient: client?.connect !== undefined,
                mainKey: cfg.session?.mainKey,
                sessionKey,
            });
            // Inject timestamp so agents know the current date/time.
            // Only BodyForAgent gets the timestamp — Body stays raw for UI display.
            // See: https://github.com/moltbot/moltbot/issues/3658
            const stampedMessage = (0, agent_timestamp_js_1.injectTimestamp)(messageForAgent, (0, agent_timestamp_js_1.timestampOptsFromConfig)(cfg));
            const ctx = {
                Body: messageForAgent,
                BodyForAgent: stampedMessage,
                BodyForCommands: commandBody,
                RawBody: parsedMessage,
                CommandBody: commandBody,
                InputProvenance: systemInputProvenance,
                SessionKey: sessionKey,
                Provider: message_channel_js_1.INTERNAL_MESSAGE_CHANNEL,
                Surface: message_channel_js_1.INTERNAL_MESSAGE_CHANNEL,
                OriginatingChannel: originatingChannel,
                OriginatingTo: originatingTo,
                ExplicitDeliverRoute: explicitDeliverRoute,
                AccountId: accountId,
                MessageThreadId: messageThreadId,
                ChatType: "direct",
                CommandAuthorized: true,
                MessageSid: clientRunId,
                SenderId: clientInfo?.id,
                SenderName: clientInfo?.displayName,
                SenderUsername: clientInfo?.displayName,
                GatewayClientScopes: client?.connect?.scopes ?? [],
            };
            const { onModelSelected, ...replyPipeline } = (0, channel_reply_pipeline_js_1.createChannelReplyPipeline)({
                cfg,
                agentId,
                channel: message_channel_js_1.INTERNAL_MESSAGE_CHANNEL,
            });
            const deliveredReplies = [];
            let appendedWebchatAgentAudio = false;
            let userTranscriptUpdatePromise = null;
            const emitUserTranscriptUpdate = async () => {
                if (userTranscriptUpdatePromise) {
                    await userTranscriptUpdatePromise;
                    return;
                }
                userTranscriptUpdatePromise = (async () => {
                    const { storePath: latestStorePath, entry: latestEntry } = (0, session_utils_js_1.loadSessionEntry)(sessionKey);
                    const resolvedSessionId = latestEntry?.sessionId ?? entry?.sessionId;
                    if (!resolvedSessionId) {
                        return;
                    }
                    const transcriptPath = resolveTranscriptPath({
                        sessionId: resolvedSessionId,
                        storePath: latestStorePath,
                        sessionFile: latestEntry?.sessionFile ?? entry?.sessionFile,
                        agentId,
                    });
                    if (!transcriptPath) {
                        return;
                    }
                    const persistedImages = await persistedImagesPromise;
                    (0, transcript_events_js_1.emitSessionTranscriptUpdate)({
                        sessionFile: transcriptPath,
                        sessionKey,
                        message: buildChatSendTranscriptMessage({
                            message: parsedMessage,
                            savedImages: persistedImages,
                            timestamp: now,
                        }),
                    });
                })();
                await userTranscriptUpdatePromise;
            };
            let transcriptMediaRewriteDone = false;
            const rewriteUserTranscriptMedia = async () => {
                if (transcriptMediaRewriteDone) {
                    return;
                }
                const { storePath: latestStorePath, entry: latestEntry } = (0, session_utils_js_1.loadSessionEntry)(sessionKey);
                const resolvedSessionId = latestEntry?.sessionId ?? entry?.sessionId;
                if (!resolvedSessionId) {
                    return;
                }
                const transcriptPath = resolveTranscriptPath({
                    sessionId: resolvedSessionId,
                    storePath: latestStorePath,
                    sessionFile: latestEntry?.sessionFile ?? entry?.sessionFile,
                    agentId,
                });
                if (!transcriptPath) {
                    return;
                }
                transcriptMediaRewriteDone = true;
                await rewriteChatSendUserTurnMediaPaths({
                    transcriptPath,
                    sessionKey,
                    message: parsedMessage,
                    savedImages: await persistedImagesPromise,
                });
            };
            const appendWebchatAgentAudioTranscriptIfNeeded = async (payload) => {
                if (!agentRunStarted || appendedWebchatAgentAudio || !isMediaBearingPayload(payload)) {
                    return;
                }
                const audioMessage = await buildWebchatAudioOnlyAssistantMessage([payload], {
                    localRoots: (0, local_roots_js_1.getAgentScopedMediaLocalRoots)(cfg, agentId),
                    onLocalAudioAccessDenied: (message) => {
                        context.logGateway.warn(`webchat audio embedding denied local path: ${message}`);
                    },
                });
                if (!audioMessage) {
                    return;
                }
                const { storePath: latestStorePath, entry: latestEntry } = (0, session_utils_js_1.loadSessionEntry)(sessionKey);
                const sessionId = latestEntry?.sessionId ?? entry?.sessionId ?? clientRunId;
                const appended = appendAssistantTranscriptMessage({
                    message: audioMessage.transcriptText,
                    content: audioMessage.content,
                    sessionId,
                    storePath: latestStorePath,
                    sessionFile: latestEntry?.sessionFile,
                    agentId,
                    createIfMissing: true,
                    idempotencyKey: `${clientRunId}:assistant-audio`,
                });
                if (appended.ok) {
                    appendedWebchatAgentAudio = true;
                    return;
                }
                context.logGateway.warn(`webchat transcript append failed for audio reply: ${appended.error ?? "unknown error"}`);
            };
            const dispatcher = (0, reply_dispatcher_js_1.createReplyDispatcher)({
                ...replyPipeline,
                onError: (err) => {
                    context.logGateway.warn(`webchat dispatch failed: ${(0, ws_log_js_1.formatForLog)(err)}`);
                },
                deliver: async (payload, info) => {
                    switch (info.kind) {
                        case "block":
                        case "final":
                            deliveredReplies.push({ payload, kind: info.kind });
                            await appendWebchatAgentAudioTranscriptIfNeeded(payload);
                            break;
                        case "tool":
                            // Tool results that carry audio (e.g. the TTS tool) must be promoted
                            // to "final" so the downstream audio extraction path can pick them up.
                            // Strip text to avoid leaking tool summary into the combined reply.
                            if (isMediaBearingPayload(payload)) {
                                deliveredReplies.push({
                                    payload: { ...payload, text: undefined },
                                    kind: "final",
                                });
                            }
                            break;
                    }
                },
            });
            // Surface accepted inbound turns immediately so transcript subscribers
            // (gateway watchers, MCP bridges, external channel backends) do not wait
            // on model startup, completion, or failure paths before seeing the user turn.
            void emitUserTranscriptUpdate().catch((transcriptErr) => {
                context.logGateway.warn(`webchat eager user transcript update failed: ${(0, ws_log_js_1.formatForLog)(transcriptErr)}`);
            });
            let agentRunStarted = false;
            void (0, dispatch_js_1.dispatchInboundMessage)({
                ctx,
                cfg,
                dispatcher,
                replyOptions: {
                    runId: clientRunId,
                    abortSignal: abortController.signal,
                    images: parsedImages.length > 0 ? parsedImages : undefined,
                    imageOrder: imageOrder.length > 0 ? imageOrder : undefined,
                    onAgentRunStart: (runId) => {
                        agentRunStarted = true;
                        void emitUserTranscriptUpdate();
                        const connId = typeof client?.connId === "string" ? client.connId : undefined;
                        const wantsToolEvents = (0, client_info_js_1.hasGatewayClientCap)(client?.connect?.caps, client_info_js_1.GATEWAY_CLIENT_CAPS.TOOL_EVENTS);
                        if (connId && wantsToolEvents) {
                            context.registerToolEventRecipient(runId, connId);
                            // Register for any other active runs *in the same session* so
                            // late-joining clients (e.g. page refresh mid-response) receive
                            // in-progress tool events without leaking cross-session data.
                            for (const [activeRunId, active] of context.chatAbortControllers) {
                                if (activeRunId !== runId && active.sessionKey === p.sessionKey) {
                                    context.registerToolEventRecipient(activeRunId, connId);
                                }
                            }
                        }
                    },
                    onModelSelected,
                },
            })
                .then(async () => {
                await rewriteUserTranscriptMedia();
                if (!agentRunStarted) {
                    await emitUserTranscriptUpdate();
                    const btwReplies = deliveredReplies
                        .map((entry) => entry.payload)
                        .filter(isBtwReplyPayload);
                    const btwText = btwReplies
                        .map((payload) => payload.text.trim())
                        .filter(Boolean)
                        .join("\n\n")
                        .trim();
                    if (btwReplies.length > 0 && btwText) {
                        broadcastSideResult({
                            context,
                            payload: {
                                kind: "btw",
                                runId: clientRunId,
                                sessionKey,
                                question: btwReplies[0].btw.question.trim(),
                                text: btwText,
                                isError: btwReplies.some((payload) => payload.isError),
                                ts: Date.now(),
                            },
                        });
                        broadcastChatFinal({
                            context,
                            runId: clientRunId,
                            sessionKey,
                        });
                    }
                    else {
                        const combinedReply = buildTranscriptReplyText(deliveredReplies
                            .filter((entry) => entry.kind === "final")
                            .map((entry) => entry.payload));
                        let message;
                        if (combinedReply) {
                            const { storePath: latestStorePath, entry: latestEntry } = (0, session_utils_js_1.loadSessionEntry)(sessionKey);
                            const sessionId = latestEntry?.sessionId ?? entry?.sessionId ?? clientRunId;
                            const appended = appendAssistantTranscriptMessage({
                                message: combinedReply,
                                sessionId,
                                storePath: latestStorePath,
                                sessionFile: latestEntry?.sessionFile,
                                agentId,
                                createIfMissing: true,
                            });
                            if (appended.ok) {
                                message = appended.message;
                            }
                            else {
                                context.logGateway.warn(`webchat transcript append failed: ${appended.error ?? "unknown error"}`);
                                const now = Date.now();
                                message = {
                                    role: "assistant",
                                    content: [{ type: "text", text: combinedReply }],
                                    timestamp: now,
                                    // Keep this compatible with Pi stopReason enums even though this message isn't
                                    // persisted to the transcript due to the append failure.
                                    stopReason: "stop",
                                    usage: { input: 0, output: 0, totalTokens: 0 },
                                };
                            }
                        }
                        broadcastChatFinal({
                            context,
                            runId: clientRunId,
                            sessionKey,
                            message,
                        });
                    }
                }
                else {
                    void emitUserTranscriptUpdate();
                }
                (0, agent_wait_dedupe_js_1.setGatewayDedupeEntry)({
                    dedupe: context.dedupe,
                    key: `chat:${clientRunId}`,
                    entry: {
                        ts: Date.now(),
                        ok: true,
                        payload: { runId: clientRunId, status: "ok" },
                    },
                });
            })
                .catch((err) => {
                void rewriteUserTranscriptMedia().catch((rewriteErr) => {
                    context.logGateway.warn(`webchat transcript media rewrite failed after error: ${(0, ws_log_js_1.formatForLog)(rewriteErr)}`);
                });
                void emitUserTranscriptUpdate().catch((transcriptErr) => {
                    context.logGateway.warn(`webchat user transcript update failed after error: ${(0, ws_log_js_1.formatForLog)(transcriptErr)}`);
                });
                const error = (0, index_js_1.errorShape)(index_js_1.ErrorCodes.UNAVAILABLE, String(err));
                (0, agent_wait_dedupe_js_1.setGatewayDedupeEntry)({
                    dedupe: context.dedupe,
                    key: `chat:${clientRunId}`,
                    entry: {
                        ts: Date.now(),
                        ok: false,
                        payload: {
                            runId: clientRunId,
                            status: "error",
                            summary: String(err),
                        },
                        error,
                    },
                });
                broadcastChatError({
                    context,
                    runId: clientRunId,
                    sessionKey,
                    errorMessage: String(err),
                });
            })
                .finally(() => {
                context.chatAbortControllers.delete(clientRunId);
            });
        }
        catch (err) {
            const error = (0, index_js_1.errorShape)(index_js_1.ErrorCodes.UNAVAILABLE, String(err));
            const payload = {
                runId: clientRunId,
                status: "error",
                summary: String(err),
            };
            (0, agent_wait_dedupe_js_1.setGatewayDedupeEntry)({
                dedupe: context.dedupe,
                key: `chat:${clientRunId}`,
                entry: {
                    ts: Date.now(),
                    ok: false,
                    payload,
                    error,
                },
            });
            respond(false, payload, error, {
                runId: clientRunId,
                error: (0, ws_log_js_1.formatForLog)(err),
            });
        }
    },
    "chat.inject": async ({ params, respond, context }) => {
        if (!(0, index_js_1.validateChatInjectParams)(params)) {
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, `invalid chat.inject params: ${(0, index_js_1.formatValidationErrors)(index_js_1.validateChatInjectParams.errors)}`));
            return;
        }
        const p = params;
        // Load session to find transcript file
        const rawSessionKey = p.sessionKey;
        const { cfg, storePath, entry, canonicalKey: sessionKey } = (0, session_utils_js_1.loadSessionEntry)(rawSessionKey);
        const sessionId = entry?.sessionId;
        if (!sessionId || !storePath) {
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, "session not found"));
            return;
        }
        const appended = appendAssistantTranscriptMessage({
            message: p.message,
            label: p.label,
            sessionId,
            storePath,
            sessionFile: entry?.sessionFile,
            agentId: (0, agent_scope_js_1.resolveSessionAgentId)({ sessionKey, config: cfg }),
            createIfMissing: true,
        });
        if (!appended.ok || !appended.messageId || !appended.message) {
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.UNAVAILABLE, `failed to write transcript: ${appended.error ?? "unknown error"}`));
            return;
        }
        // Broadcast to webchat for immediate UI update
        const chatPayload = {
            runId: `inject-${appended.messageId}`,
            sessionKey,
            seq: 0,
            state: "final",
            message: (0, directive_tags_js_1.stripInlineDirectiveTagsFromMessageForDisplay)((0, chat_sanitize_js_1.stripEnvelopeFromMessage)(appended.message)),
        };
        context.broadcast("chat", chatPayload);
        context.nodeSendToSession(sessionKey, "chat", chatPayload);
        respond(true, { ok: true, messageId: appended.messageId });
    },
};
