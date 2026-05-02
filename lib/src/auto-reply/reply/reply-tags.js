"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.extractReplyToTag = extractReplyToTag;
const directive_tags_js_1 = require("../../utils/directive-tags.js");
function extractReplyToTag(text, currentMessageId) {
    const result = (0, directive_tags_js_1.parseInlineDirectives)(text, {
        currentMessageId,
        stripAudioTag: false,
    });
    return {
        cleaned: result.text,
        replyToId: result.replyToId,
        replyToCurrent: result.replyToCurrent,
        hasTag: result.hasReplyTag,
    };
}
