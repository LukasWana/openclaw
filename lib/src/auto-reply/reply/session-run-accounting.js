"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.persistRunSessionUsage = persistRunSessionUsage;
exports.incrementRunCompactionCount = incrementRunCompactionCount;
const usage_js_1 = require("../../agents/usage.js");
const session_updates_js_1 = require("./session-updates.js");
const session_usage_js_1 = require("./session-usage.js");
async function persistRunSessionUsage(params) {
    await (0, session_usage_js_1.persistSessionUsageUpdate)(params);
}
async function incrementRunCompactionCount(params) {
    const tokensAfterCompaction = params.lastCallUsage
        ? (0, usage_js_1.deriveSessionTotalTokens)({
            usage: params.lastCallUsage,
            contextTokens: params.contextTokensUsed,
        })
        : undefined;
    return (0, session_updates_js_1.incrementCompactionCount)({
        sessionEntry: params.sessionEntry,
        sessionStore: params.sessionStore,
        sessionKey: params.sessionKey,
        storePath: params.storePath,
        cfg: params.cfg,
        amount: params.amount,
        tokensAfter: tokensAfterCompaction,
        newSessionId: params.newSessionId,
    });
}
