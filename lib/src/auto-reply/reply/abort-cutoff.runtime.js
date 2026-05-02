"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.clearAbortCutoffInSessionRuntime = clearAbortCutoffInSessionRuntime;
const store_js_1 = require("../../config/sessions/store.js");
const abort_cutoff_js_1 = require("./abort-cutoff.js");
async function clearAbortCutoffInSessionRuntime(params) {
    const { sessionEntry, sessionStore, sessionKey, storePath } = params;
    if (!sessionEntry || !sessionStore || !sessionKey || !(0, abort_cutoff_js_1.hasAbortCutoff)(sessionEntry)) {
        return false;
    }
    (0, abort_cutoff_js_1.applyAbortCutoffToSessionEntry)(sessionEntry, undefined);
    sessionEntry.updatedAt = Date.now();
    sessionStore[sessionKey] = sessionEntry;
    if (storePath) {
        await (0, store_js_1.updateSessionStore)(storePath, (store) => {
            const existing = store[sessionKey] ?? sessionEntry;
            if (!existing) {
                return;
            }
            (0, abort_cutoff_js_1.applyAbortCutoffToSessionEntry)(existing, undefined);
            existing.updatedAt = Date.now();
            store[sessionKey] = existing;
        });
    }
    return true;
}
