"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getLegacyInternalHookHandlers = getLegacyInternalHookHandlers;
function getLegacyInternalHookHandlers(config) {
    const handlers = config?.hooks?.internal?.handlers;
    return Array.isArray(handlers) ? handlers : [];
}
