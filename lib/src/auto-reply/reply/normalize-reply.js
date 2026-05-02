"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizeReplyPayload = normalizeReplyPayload;
const sanitize_user_facing_text_js_1 = require("../../agents/pi-embedded-helpers/sanitize-user-facing-text.js");
const payload_js_1 = require("../../interactive/payload.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const heartbeat_js_1 = require("../heartbeat.js");
const tokens_js_1 = require("../tokens.js");
const response_prefix_template_js_1 = require("./response-prefix-template.js");
function normalizeReplyPayload(payload, opts = {}) {
    const applyChannelTransforms = opts.applyChannelTransforms ?? true;
    const hasContent = (text) => (0, payload_js_1.hasReplyPayloadContent)({
        ...payload,
        text,
    }, {
        trimText: true,
    });
    const trimmed = (0, string_coerce_js_1.normalizeOptionalString)(payload.text) ?? "";
    if (!hasContent(trimmed)) {
        opts.onSkip?.("empty");
        return null;
    }
    const silentToken = opts.silentToken ?? tokens_js_1.SILENT_REPLY_TOKEN;
    let text = payload.text ?? undefined;
    if (text && (0, tokens_js_1.isSilentReplyPayloadText)(text, silentToken)) {
        if (!hasContent("")) {
            opts.onSkip?.("silent");
            return null;
        }
        text = "";
    }
    // Strip NO_REPLY from mixed-content messages (e.g. "😄 NO_REPLY") so the
    // token never leaks to end users.  If stripping leaves nothing, treat it as
    // silent just like the exact-match path above.  (#30916, #30955)
    if (text && !(0, tokens_js_1.isSilentReplyText)(text, silentToken)) {
        const hasLeadingSilentToken = (0, tokens_js_1.startsWithSilentToken)(text, silentToken);
        if (hasLeadingSilentToken) {
            text = (0, tokens_js_1.stripLeadingSilentToken)(text, silentToken);
        }
        if (hasLeadingSilentToken || text.toLowerCase().includes(silentToken.toLowerCase())) {
            text = (0, tokens_js_1.stripSilentToken)(text, silentToken);
            if (!hasContent(text)) {
                opts.onSkip?.("silent");
                return null;
            }
        }
    }
    if (text && !trimmed) {
        // Keep empty text when media exists so media-only replies still send.
        text = "";
    }
    const shouldStripHeartbeat = opts.stripHeartbeat ?? true;
    if (shouldStripHeartbeat && text?.includes(tokens_js_1.HEARTBEAT_TOKEN)) {
        const stripped = (0, heartbeat_js_1.stripHeartbeatToken)(text, { mode: "message" });
        if (stripped.didStrip) {
            opts.onHeartbeatStrip?.();
        }
        if (stripped.shouldSkip && !hasContent(stripped.text)) {
            opts.onSkip?.("heartbeat");
            return null;
        }
        text = stripped.text;
    }
    if (text) {
        text = (0, sanitize_user_facing_text_js_1.sanitizeUserFacingText)(text, { errorContext: Boolean(payload.isError) });
    }
    if (!hasContent(text)) {
        opts.onSkip?.("empty");
        return null;
    }
    let enrichedPayload = { ...payload, text };
    if (applyChannelTransforms && opts.transformReplyPayload) {
        enrichedPayload = opts.transformReplyPayload(enrichedPayload) ?? enrichedPayload;
        text = enrichedPayload.text;
    }
    // Resolve template variables in responsePrefix if context is provided
    const effectivePrefix = opts.responsePrefixContext
        ? (0, response_prefix_template_js_1.resolveResponsePrefixTemplate)(opts.responsePrefix, opts.responsePrefixContext)
        : opts.responsePrefix;
    if (effectivePrefix &&
        text &&
        text.trim() !== tokens_js_1.HEARTBEAT_TOKEN &&
        !text.startsWith(effectivePrefix)) {
        text = `${effectivePrefix} ${text}`;
    }
    enrichedPayload = { ...enrichedPayload, text };
    return enrichedPayload;
}
