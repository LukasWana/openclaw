"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.persistSessionEntry = persistSessionEntry;
exports.persistAbortTargetEntry = persistAbortTargetEntry;
const sessions_js_1 = require("../../config/sessions.js");
const abort_cutoff_js_1 = require("./abort-cutoff.js");
async function persistSessionEntry(params) {
    if (!params.sessionEntry || !params.sessionStore || !params.sessionKey) {
        return false;
    }
    params.sessionEntry.updatedAt = Date.now();
    params.sessionStore[params.sessionKey] = params.sessionEntry;
    if (params.storePath) {
        await (0, sessions_js_1.updateSessionStore)(params.storePath, (store) => {
            store[params.sessionKey] = params.sessionEntry;
        });
    }
    return true;
}
async function persistAbortTargetEntry(params) {
    const { entry, key, sessionStore, storePath, abortCutoff } = params;
    if (!entry || !key || !sessionStore) {
        return false;
    }
    entry.abortedLastRun = true;
    (0, abort_cutoff_js_1.applyAbortCutoffToSessionEntry)(entry, abortCutoff);
    entry.updatedAt = Date.now();
    sessionStore[key] = entry;
    if (storePath) {
        await (0, sessions_js_1.updateSessionStore)(storePath, (store) => {
            const nextEntry = store[key] ?? entry;
            if (!nextEntry) {
                return;
            }
            nextEntry.abortedLastRun = true;
            (0, abort_cutoff_js_1.applyAbortCutoffToSessionEntry)(nextEntry, abortCutoff);
            nextEntry.updatedAt = Date.now();
            store[key] = nextEntry;
        });
    }
    return true;
}
