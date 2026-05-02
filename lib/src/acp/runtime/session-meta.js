"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveSessionStorePathForAcp = resolveSessionStorePathForAcp;
exports.readAcpSessionEntry = readAcpSessionEntry;
exports.listAcpSessionEntries = listAcpSessionEntries;
exports.upsertAcpSessionMeta = upsertAcpSessionMeta;
const config_js_1 = require("../../config/config.js");
const paths_js_1 = require("../../config/sessions/paths.js");
const store_load_js_1 = require("../../config/sessions/store-load.js");
const targets_js_1 = require("../../config/sessions/targets.js");
const types_js_1 = require("../../config/sessions/types.js");
const session_key_js_1 = require("../../routing/session-key.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
let sessionStoreRuntimePromise;
function loadSessionStoreRuntime() {
    sessionStoreRuntimePromise ?? (sessionStoreRuntimePromise = Promise.resolve().then(() => __importStar(require("../../config/sessions/store.runtime.js"))));
    return sessionStoreRuntimePromise;
}
function resolveStoreSessionKey(store, sessionKey) {
    const normalized = sessionKey.trim();
    if (!normalized) {
        return "";
    }
    if (store[normalized]) {
        return normalized;
    }
    const lower = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(normalized);
    if (store[lower]) {
        return lower;
    }
    for (const key of Object.keys(store)) {
        if ((0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(key) === lower) {
            return key;
        }
    }
    return lower;
}
function resolveSessionStorePathForAcp(params) {
    const cfg = params.cfg ?? (0, config_js_1.loadConfig)();
    const parsed = (0, session_key_js_1.parseAgentSessionKey)(params.sessionKey);
    const storePath = (0, paths_js_1.resolveStorePath)(cfg.session?.store, {
        agentId: parsed?.agentId,
    });
    return { cfg, storePath };
}
function readAcpSessionEntry(params) {
    const sessionKey = params.sessionKey.trim();
    if (!sessionKey) {
        return null;
    }
    const { cfg, storePath } = resolveSessionStorePathForAcp({
        sessionKey,
        cfg: params.cfg,
    });
    let store;
    let storeReadFailed = false;
    try {
        store = (0, store_load_js_1.loadSessionStore)(storePath);
    }
    catch {
        storeReadFailed = true;
        store = {};
    }
    const storeSessionKey = resolveStoreSessionKey(store, sessionKey);
    const entry = store[storeSessionKey];
    return {
        cfg,
        storePath,
        sessionKey,
        storeSessionKey,
        entry,
        acp: entry?.acp,
        storeReadFailed,
    };
}
async function listAcpSessionEntries(params) {
    const cfg = params.cfg ?? (0, config_js_1.loadConfig)();
    const storeTargets = await (0, targets_js_1.resolveAllAgentSessionStoreTargets)(cfg, params.env ? { env: params.env } : undefined);
    const entries = [];
    for (const target of storeTargets) {
        const storePath = target.storePath;
        let store;
        try {
            store = (0, store_load_js_1.loadSessionStore)(storePath);
        }
        catch {
            continue;
        }
        for (const [sessionKey, entry] of Object.entries(store)) {
            if (!entry?.acp) {
                continue;
            }
            entries.push({
                cfg,
                storePath,
                sessionKey,
                storeSessionKey: sessionKey,
                entry,
                acp: entry.acp,
            });
        }
    }
    return entries;
}
async function upsertAcpSessionMeta(params) {
    const sessionKey = params.sessionKey.trim();
    if (!sessionKey) {
        return null;
    }
    const { storePath } = resolveSessionStorePathForAcp({
        sessionKey,
        cfg: params.cfg,
    });
    const { updateSessionStore } = await loadSessionStoreRuntime();
    return await updateSessionStore(storePath, (store) => {
        const storeSessionKey = resolveStoreSessionKey(store, sessionKey);
        const currentEntry = store[storeSessionKey];
        const nextMeta = params.mutate(currentEntry?.acp, currentEntry);
        if (nextMeta === undefined) {
            return currentEntry ?? null;
        }
        if (nextMeta === null && !currentEntry) {
            return null;
        }
        const nextEntry = (0, types_js_1.mergeSessionEntry)(currentEntry, {
            acp: nextMeta ?? undefined,
        });
        if (nextMeta === null) {
            delete nextEntry.acp;
        }
        store[storeSessionKey] = nextEntry;
        return nextEntry;
    }, {
        activeSessionKey: (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(sessionKey),
        allowDropAcpMetaSessionKeys: [sessionKey],
    });
}
