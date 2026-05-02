"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveHeartbeatReplyPayload = resolveHeartbeatReplyPayload;
const reply_payload_1 = require("openclaw/plugin-sdk/reply-payload");
function resolveHeartbeatReplyPayload(replyResult) {
    if (!replyResult) {
        return undefined;
    }
    if (!Array.isArray(replyResult)) {
        return replyResult;
    }
    for (let idx = replyResult.length - 1; idx >= 0; idx -= 1) {
        const payload = replyResult[idx];
        if (!payload) {
            continue;
        }
        if ((0, reply_payload_1.hasOutboundReplyContent)(payload)) {
            return payload;
        }
    }
    return undefined;
}
