"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.REPLY_SKIP_TOKEN = exports.ANNOUNCE_SKIP_TOKEN = void 0;
exports.isAnnounceSkip = isAnnounceSkip;
exports.isReplySkip = isReplySkip;
exports.ANNOUNCE_SKIP_TOKEN = "ANNOUNCE_SKIP";
exports.REPLY_SKIP_TOKEN = "REPLY_SKIP";
function isAnnounceSkip(text) {
    return (text ?? "").trim() === exports.ANNOUNCE_SKIP_TOKEN;
}
function isReplySkip(text) {
    return (text ?? "").trim() === exports.REPLY_SKIP_TOKEN;
}
