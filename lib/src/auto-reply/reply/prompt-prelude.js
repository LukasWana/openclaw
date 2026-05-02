"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.REPLY_MEDIA_HINT = void 0;
exports.buildReplyPromptBodies = buildReplyPromptBodies;
const media_note_js_1 = require("../media-note.js");
const untrusted_context_js_1 = require("./untrusted-context.js");
exports.REPLY_MEDIA_HINT = "To send an image back, prefer the message tool (media/path/filePath). If you must inline, use MEDIA:https://example.com/image.jpg (spaces ok, quote if needed) or a safe relative path like MEDIA:./image.jpg. Absolute and ~ paths only work when they stay inside your allowed file-read boundary; host file:// URLs are blocked. Keep caption in the text body.";
function buildReplyPromptBodies(params) {
    const combinedEventsBlock = (params.systemEventBlocks ?? []).filter(Boolean).join("\n");
    const prependEvents = (body) => combinedEventsBlock ? `${combinedEventsBlock}\n\n${body}` : body;
    const bodyWithEvents = prependEvents(params.effectiveBaseBody);
    const prefixedBodyWithEvents = (0, untrusted_context_js_1.appendUntrustedContext)(prependEvents(params.prefixedBody), params.sessionCtx.UntrustedContext);
    const prefixedBody = [params.threadContextNote, prefixedBodyWithEvents]
        .filter(Boolean)
        .join("\n\n");
    const queueBodyBase = [params.threadContextNote, bodyWithEvents].filter(Boolean).join("\n\n");
    const mediaNote = (0, media_note_js_1.buildInboundMediaNote)(params.ctx);
    const mediaReplyHint = mediaNote ? exports.REPLY_MEDIA_HINT : undefined;
    const queuedBody = mediaNote
        ? [mediaNote, mediaReplyHint, queueBodyBase].filter(Boolean).join("\n").trim()
        : queueBodyBase;
    const prefixedCommandBody = mediaNote
        ? [mediaNote, mediaReplyHint, prefixedBody].filter(Boolean).join("\n").trim()
        : prefixedBody;
    return {
        mediaNote,
        mediaReplyHint,
        prefixedCommandBody,
        queuedBody,
    };
}
