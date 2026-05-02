"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.reconcileSessionStoreCompactionCountAfterSuccess = reconcileSessionStoreCompactionCountAfterSuccess;
const sessions_js_1 = require("../config/sessions.js");
async function reconcileSessionStoreCompactionCountAfterSuccess(params) {
    const { sessionKey, agentId, configStore, observedCompactionCount, now = Date.now() } = params;
    if (!sessionKey || observedCompactionCount <= 0) {
        return undefined;
    }
    const storePath = (0, sessions_js_1.resolveStorePath)(configStore, { agentId });
    const nextEntry = await (0, sessions_js_1.updateSessionStoreEntry)({
        storePath,
        sessionKey,
        update: async (entry) => {
            const currentCount = Math.max(0, entry.compactionCount ?? 0);
            const nextCount = Math.max(currentCount, observedCompactionCount);
            if (nextCount === currentCount) {
                return null;
            }
            return {
                compactionCount: nextCount,
                updatedAt: Math.max(entry.updatedAt ?? 0, now),
            };
        },
    });
    return nextEntry?.compactionCount;
}
