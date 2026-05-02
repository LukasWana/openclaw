"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.finalizeInboundContext = finalizeInboundContext;
const chat_type_js_1 = require("../../channels/chat-type.js");
const conversation_label_js_1 = require("../../channels/conversation-label.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const inbound_text_js_1 = require("./inbound-text.js");
const DEFAULT_MEDIA_TYPE = "application/octet-stream";
function normalizeTextField(value) {
    if (typeof value !== "string") {
        return undefined;
    }
    return (0, inbound_text_js_1.sanitizeInboundSystemTags)((0, inbound_text_js_1.normalizeInboundTextNewlines)(value));
}
function normalizeMediaType(value) {
    if (typeof value !== "string") {
        return undefined;
    }
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : undefined;
}
function countMediaEntries(ctx) {
    const pathCount = Array.isArray(ctx.MediaPaths) ? ctx.MediaPaths.length : 0;
    const urlCount = Array.isArray(ctx.MediaUrls) ? ctx.MediaUrls.length : 0;
    const single = ctx.MediaPath || ctx.MediaUrl ? 1 : 0;
    return Math.max(pathCount, urlCount, single);
}
function finalizeInboundContext(ctx, opts = {}) {
    const normalized = ctx;
    normalized.Body = (0, inbound_text_js_1.sanitizeInboundSystemTags)((0, inbound_text_js_1.normalizeInboundTextNewlines)(typeof normalized.Body === "string" ? normalized.Body : ""));
    normalized.RawBody = normalizeTextField(normalized.RawBody);
    normalized.CommandBody = normalizeTextField(normalized.CommandBody);
    normalized.Transcript = normalizeTextField(normalized.Transcript);
    normalized.ThreadStarterBody = normalizeTextField(normalized.ThreadStarterBody);
    normalized.ThreadHistoryBody = normalizeTextField(normalized.ThreadHistoryBody);
    if (Array.isArray(normalized.UntrustedContext)) {
        const normalizedUntrusted = normalized.UntrustedContext.map((entry) => (0, inbound_text_js_1.sanitizeInboundSystemTags)((0, inbound_text_js_1.normalizeInboundTextNewlines)(entry))).filter((entry) => Boolean(entry));
        normalized.UntrustedContext = normalizedUntrusted;
    }
    const chatType = (0, chat_type_js_1.normalizeChatType)(normalized.ChatType);
    if (chatType && (opts.forceChatType || normalized.ChatType !== chatType)) {
        normalized.ChatType = chatType;
    }
    const bodyForAgentSource = opts.forceBodyForAgent
        ? normalized.Body
        : (normalized.BodyForAgent ??
            // Prefer "clean" text over legacy envelope-shaped Body when upstream forgets to set BodyForAgent.
            normalized.CommandBody ??
            normalized.RawBody ??
            normalized.Body);
    normalized.BodyForAgent = (0, inbound_text_js_1.sanitizeInboundSystemTags)((0, inbound_text_js_1.normalizeInboundTextNewlines)(bodyForAgentSource));
    const bodyForCommandsSource = opts.forceBodyForCommands
        ? (normalized.CommandBody ?? normalized.RawBody ?? normalized.Body)
        : (normalized.BodyForCommands ??
            normalized.CommandBody ??
            normalized.RawBody ??
            normalized.Body);
    normalized.BodyForCommands = (0, inbound_text_js_1.sanitizeInboundSystemTags)((0, inbound_text_js_1.normalizeInboundTextNewlines)(bodyForCommandsSource));
    const explicitLabel = (0, string_coerce_js_1.normalizeOptionalString)(normalized.ConversationLabel);
    if (opts.forceConversationLabel || !explicitLabel) {
        const resolved = (0, string_coerce_js_1.normalizeOptionalString)((0, conversation_label_js_1.resolveConversationLabel)(normalized));
        if (resolved) {
            normalized.ConversationLabel = resolved;
        }
    }
    else {
        normalized.ConversationLabel = explicitLabel;
    }
    // Always set. Default-deny when upstream forgets to populate it.
    normalized.CommandAuthorized = normalized.CommandAuthorized === true;
    // MediaType/MediaTypes alignment:
    // - No media: do not inject defaults.
    // - Media present: ensure MediaType is always set, and MediaTypes is padded to match
    //   MediaPaths/MediaUrls length when possible.
    const mediaCount = countMediaEntries(normalized);
    if (mediaCount > 0) {
        const mediaType = normalizeMediaType(normalized.MediaType);
        const rawMediaTypes = Array.isArray(normalized.MediaTypes) ? normalized.MediaTypes : undefined;
        const normalizedMediaTypes = rawMediaTypes?.map((entry) => normalizeMediaType(entry));
        let mediaTypesFinal;
        if (normalizedMediaTypes && normalizedMediaTypes.length > 0) {
            const filled = normalizedMediaTypes.slice();
            while (filled.length < mediaCount) {
                filled.push(undefined);
            }
            mediaTypesFinal = filled.map((entry) => entry ?? DEFAULT_MEDIA_TYPE);
        }
        else if (mediaType) {
            mediaTypesFinal = [mediaType];
            while (mediaTypesFinal.length < mediaCount) {
                mediaTypesFinal.push(DEFAULT_MEDIA_TYPE);
            }
        }
        else {
            mediaTypesFinal = Array.from({ length: mediaCount }, () => DEFAULT_MEDIA_TYPE);
        }
        normalized.MediaTypes = mediaTypesFinal;
        normalized.MediaType = mediaType ?? mediaTypesFinal[0] ?? DEFAULT_MEDIA_TYPE;
    }
    return normalized;
}
