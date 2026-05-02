"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.collapseInlineHorizontalWhitespace = collapseInlineHorizontalWhitespace;
const INLINE_HORIZONTAL_WHITESPACE_RE = /[^\S\n]+/g;
function collapseInlineHorizontalWhitespace(value) {
    return value.replace(INLINE_HORIZONTAL_WHITESPACE_RE, " ");
}
