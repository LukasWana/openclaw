"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveAndPersistSessionFile = resolveAndPersistSessionFile;
const paths_js_1 = require("./paths.js");
const store_js_1 = require("./store.js");
async function resolveAndPersistSessionFile(params) {
    const { sessionId, sessionKey, sessionStore, storePath } = params;
    const baseEntry = params.sessionEntry ??
        sessionStore[sessionKey] ?? { sessionId, updatedAt: Date.now() };
    const shouldReusePersistedSessionFile = baseEntry.sessionId === sessionId;
    const fallbackSessionFile = params.fallbackSessionFile?.trim();
    const entryForResolve = !shouldReusePersistedSessionFile
        ? fallbackSessionFile
            ? { ...baseEntry, sessionFile: fallbackSessionFile }
            : { ...baseEntry, sessionFile: undefined }
        : !baseEntry.sessionFile && fallbackSessionFile
            ? { ...baseEntry, sessionFile: fallbackSessionFile }
            : baseEntry;
    const sessionFile = (0, paths_js_1.resolveSessionFilePath)(sessionId, entryForResolve, {
        agentId: params.agentId,
        sessionsDir: params.sessionsDir,
    });
    const persistedEntry = {
        ...baseEntry,
        sessionId,
        updatedAt: Date.now(),
        sessionFile,
    };
    if (baseEntry.sessionId !== sessionId || baseEntry.sessionFile !== sessionFile) {
        sessionStore[sessionKey] = persistedEntry;
        await (0, store_js_1.updateSessionStore)(storePath, (store) => {
            store[sessionKey] = {
                ...store[sessionKey],
                ...persistedEntry,
            };
        }, params.activeSessionKey || params.maintenanceConfig
            ? {
                ...(params.activeSessionKey ? { activeSessionKey: params.activeSessionKey } : {}),
                ...(params.maintenanceConfig ? { maintenanceConfig: params.maintenanceConfig } : {}),
            }
            : undefined);
        return { sessionFile, sessionEntry: persistedEntry };
    }
    sessionStore[sessionKey] = persistedEntry;
    return { sessionFile, sessionEntry: persistedEntry };
}
