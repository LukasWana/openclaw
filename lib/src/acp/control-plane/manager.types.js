"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DEFAULT_DEPS = void 0;
const registry_js_1 = require("../runtime/registry.js");
const session_meta_js_1 = require("../runtime/session-meta.js");
exports.DEFAULT_DEPS = {
    listAcpSessions: session_meta_js_1.listAcpSessionEntries,
    readSessionEntry: session_meta_js_1.readAcpSessionEntry,
    upsertSessionMeta: session_meta_js_1.upsertAcpSessionMeta,
    getRuntimeBackend: registry_js_1.getAcpRuntimeBackend,
    requireRuntimeBackend: registry_js_1.requireAcpRuntimeBackend,
};
