"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.extractInlineSimpleCommand = extractInlineSimpleCommand;
exports.stripInlineStatus = stripInlineStatus;
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const reply_inline_whitespace_js_1 = require("./reply-inline-whitespace.js");
const INLINE_SIMPLE_COMMAND_ALIASES = new Map([
    ["/help", "/help"],
    ["/commands", "/commands"],
    ["/whoami", "/whoami"],
    ["/id", "/whoami"],
]);
const INLINE_SIMPLE_COMMAND_RE = /(?:^|\s)\/(help|commands|whoami|id)(?=$|\s|:)/i;
const INLINE_STATUS_RE = /(?:^|\s)\/status(?=$|\s|:)(?:\s*:\s*)?/gi;
function extractInlineSimpleCommand(body) {
    if (!body) {
        return null;
    }
    const match = body.match(INLINE_SIMPLE_COMMAND_RE);
    if (!match || match.index === undefined) {
        return null;
    }
    const alias = `/${(0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(match[1])}`;
    const command = INLINE_SIMPLE_COMMAND_ALIASES.get(alias);
    if (!command) {
        return null;
    }
    const cleaned = (0, reply_inline_whitespace_js_1.collapseInlineHorizontalWhitespace)(body.replace(match[0], " ")).trim();
    return { command, cleaned };
}
function stripInlineStatus(body) {
    const trimmed = body.trim();
    if (!trimmed) {
        return { cleaned: "", didStrip: false };
    }
    // Use [^\S\n]+ instead of \s+ to only collapse horizontal whitespace,
    // preserving newlines so multi-line messages keep their paragraph structure.
    const cleaned = (0, reply_inline_whitespace_js_1.collapseInlineHorizontalWhitespace)(trimmed.replace(INLINE_STATUS_RE, " ")).trim();
    return { cleaned, didStrip: cleaned !== trimmed };
}
