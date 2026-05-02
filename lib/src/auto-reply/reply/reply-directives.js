"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.parseReplyDirectives = parseReplyDirectives;
const parse_js_1 = require("../../media/parse.js");
const directive_tags_js_1 = require("../../utils/directive-tags.js");
const tokens_js_1 = require("../tokens.js");
function parseReplyDirectives(raw, options = {}) {
    const split = (0, parse_js_1.splitMediaFromOutput)(raw);
    let text = split.text ?? "";
    const replyParsed = (0, directive_tags_js_1.parseInlineDirectives)(text, {
        currentMessageId: options.currentMessageId,
        stripAudioTag: false,
        stripReplyTags: true,
    });
    if (replyParsed.hasReplyTag) {
        text = replyParsed.text;
    }
    const silentToken = options.silentToken ?? tokens_js_1.SILENT_REPLY_TOKEN;
    const isSilent = (0, tokens_js_1.isSilentReplyPayloadText)(text, silentToken);
    if (isSilent) {
        text = "";
    }
    return {
        text,
        mediaUrls: split.mediaUrls,
        mediaUrl: split.mediaUrl,
        replyToId: replyParsed.replyToId,
        replyToCurrent: replyParsed.replyToCurrent,
        replyToTag: replyParsed.hasReplyTag,
        audioAsVoice: split.audioAsVoice,
        isSilent,
    };
}
