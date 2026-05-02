"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createStreamingDirectiveAccumulator = createStreamingDirectiveAccumulator;
const reply_payload_1 = require("openclaw/plugin-sdk/reply-payload");
const parse_js_1 = require("../../media/parse.js");
const directive_tags_js_1 = require("../../utils/directive-tags.js");
const tokens_js_1 = require("../tokens.js");
const splitTrailingDirective = (text) => {
    const openIndex = text.lastIndexOf("[[");
    if (openIndex < 0) {
        return { text, tail: "" };
    }
    const closeIndex = text.indexOf("]]", openIndex + 2);
    if (closeIndex >= 0) {
        return { text, tail: "" };
    }
    return {
        text: text.slice(0, openIndex),
        tail: text.slice(openIndex),
    };
};
const parseChunk = (raw, options) => {
    const split = (0, parse_js_1.splitMediaFromOutput)(raw);
    let text = split.text ?? "";
    const replyParsed = (0, directive_tags_js_1.parseInlineDirectives)(text, {
        stripAudioTag: false,
        stripReplyTags: true,
    });
    if (replyParsed.hasReplyTag) {
        text = replyParsed.text;
    }
    const silentToken = options?.silentToken ?? tokens_js_1.SILENT_REPLY_TOKEN;
    const isSilent = (0, tokens_js_1.isSilentReplyText)(text, silentToken) || (0, tokens_js_1.isSilentReplyPrefixText)(text, silentToken);
    if (isSilent) {
        text = "";
    }
    else if ((0, tokens_js_1.startsWithSilentToken)(text, silentToken)) {
        text = (0, tokens_js_1.stripLeadingSilentToken)(text, silentToken);
    }
    return {
        text,
        mediaUrls: split.mediaUrls,
        mediaUrl: split.mediaUrl,
        replyToId: replyParsed.replyToId,
        replyToExplicitId: replyParsed.replyToExplicitId,
        replyToCurrent: replyParsed.replyToCurrent,
        replyToTag: replyParsed.hasReplyTag,
        audioAsVoice: split.audioAsVoice,
        isSilent,
    };
};
const hasRenderableContent = (parsed) => (0, reply_payload_1.hasOutboundReplyContent)(parsed) || Boolean(parsed.audioAsVoice);
function createStreamingDirectiveAccumulator() {
    let pendingTail = "";
    let pendingReply = { sawCurrent: false, hasTag: false };
    let activeReply = { sawCurrent: false, hasTag: false };
    const reset = () => {
        pendingTail = "";
        pendingReply = { sawCurrent: false, hasTag: false };
        activeReply = { sawCurrent: false, hasTag: false };
    };
    const consume = (raw, options = {}) => {
        let combined = `${pendingTail}${raw ?? ""}`;
        pendingTail = "";
        if (!options.final) {
            const split = splitTrailingDirective(combined);
            combined = split.text;
            pendingTail = split.tail;
        }
        if (!combined) {
            return null;
        }
        const parsed = parseChunk(combined, { silentToken: options.silentToken });
        const hasTag = activeReply.hasTag || pendingReply.hasTag || parsed.replyToTag;
        const sawCurrent = activeReply.sawCurrent || pendingReply.sawCurrent || parsed.replyToCurrent;
        const explicitId = parsed.replyToExplicitId ?? pendingReply.explicitId ?? activeReply.explicitId;
        const combinedResult = {
            ...parsed,
            replyToId: explicitId,
            replyToCurrent: sawCurrent,
            replyToTag: hasTag,
        };
        if (!hasRenderableContent(combinedResult)) {
            if (hasTag) {
                pendingReply = {
                    explicitId,
                    sawCurrent,
                    hasTag,
                };
            }
            return null;
        }
        // Keep reply context sticky for the full assistant message so split/newline chunks
        // stay on the same native reply target until reset() is called for the next message.
        activeReply = {
            explicitId,
            sawCurrent,
            hasTag,
        };
        pendingReply = { sawCurrent: false, hasTag: false };
        return combinedResult;
    };
    return {
        consume,
        reset,
    };
}
