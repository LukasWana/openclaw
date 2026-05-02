"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveAgentRunContext = resolveAgentRunContext;
const account_id_js_1 = require("../../utils/account-id.js");
const message_channel_js_1 = require("../../utils/message-channel.js");
function resolveAgentRunContext(opts) {
    const merged = opts.runContext ? { ...opts.runContext } : {};
    const normalizedChannel = (0, message_channel_js_1.resolveMessageChannel)(merged.messageChannel ?? opts.messageChannel, opts.replyChannel ?? opts.channel);
    if (normalizedChannel) {
        merged.messageChannel = normalizedChannel;
    }
    const normalizedAccountId = (0, account_id_js_1.normalizeAccountId)(merged.accountId ?? opts.accountId);
    if (normalizedAccountId) {
        merged.accountId = normalizedAccountId;
    }
    const groupId = (merged.groupId ?? opts.groupId)?.toString().trim();
    if (groupId) {
        merged.groupId = groupId;
    }
    const groupChannel = (merged.groupChannel ?? opts.groupChannel)?.toString().trim();
    if (groupChannel) {
        merged.groupChannel = groupChannel;
    }
    const groupSpace = (merged.groupSpace ?? opts.groupSpace)?.toString().trim();
    if (groupSpace) {
        merged.groupSpace = groupSpace;
    }
    if (merged.currentThreadTs == null &&
        opts.threadId != null &&
        opts.threadId !== "" &&
        opts.threadId !== null) {
        merged.currentThreadTs = String(opts.threadId);
    }
    // Populate currentChannelId from the outbound target so channel threading
    // adapters can detect same-conversation auto-threading.
    if (!merged.currentChannelId && opts.to) {
        const trimmedTo = opts.to.trim();
        if (trimmedTo) {
            merged.currentChannelId = trimmedTo;
        }
    }
    return merged;
}
