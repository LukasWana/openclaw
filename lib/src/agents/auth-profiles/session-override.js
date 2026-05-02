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
exports.clearSessionAuthProfileOverride = clearSessionAuthProfileOverride;
exports.resolveSessionAuthProfileOverride = resolveSessionAuthProfileOverride;
const order_js_1 = require("../auth-profiles/order.js");
const store_js_1 = require("../auth-profiles/store.js");
const usage_js_1 = require("../auth-profiles/usage.js");
const model_selection_js_1 = require("../model-selection.js");
let sessionStoreRuntimePromise;
function loadSessionStoreRuntime() {
    sessionStoreRuntimePromise ?? (sessionStoreRuntimePromise = Promise.resolve().then(() => __importStar(require("../../config/sessions/store.runtime.js"))));
    return sessionStoreRuntimePromise;
}
function isProfileForProvider(params) {
    const entry = params.store.profiles[params.profileId];
    if (!entry?.provider) {
        return false;
    }
    return (0, model_selection_js_1.normalizeProviderId)(entry.provider) === (0, model_selection_js_1.normalizeProviderId)(params.provider);
}
async function clearSessionAuthProfileOverride(params) {
    const { sessionEntry, sessionStore, sessionKey, storePath } = params;
    delete sessionEntry.authProfileOverride;
    delete sessionEntry.authProfileOverrideSource;
    delete sessionEntry.authProfileOverrideCompactionCount;
    sessionEntry.updatedAt = Date.now();
    sessionStore[sessionKey] = sessionEntry;
    if (storePath) {
        await (await loadSessionStoreRuntime()).updateSessionStore(storePath, (store) => {
            store[sessionKey] = sessionEntry;
        });
    }
}
async function resolveSessionAuthProfileOverride(params) {
    const { cfg, provider, agentDir, sessionEntry, sessionStore, sessionKey, storePath, isNewSession, } = params;
    if (!sessionEntry || !sessionStore || !sessionKey) {
        return sessionEntry?.authProfileOverride;
    }
    const hasConfiguredAuthProfiles = Boolean(params.cfg.auth?.profiles && Object.keys(params.cfg.auth.profiles).length > 0) ||
        Boolean(params.cfg.auth?.order && Object.keys(params.cfg.auth.order).length > 0);
    if (!sessionEntry.authProfileOverride?.trim() &&
        !hasConfiguredAuthProfiles &&
        !(0, store_js_1.hasAnyAuthProfileStoreSource)(agentDir)) {
        return undefined;
    }
    const store = (0, store_js_1.ensureAuthProfileStore)(agentDir, { allowKeychainPrompt: false });
    const order = (0, order_js_1.resolveAuthProfileOrder)({ cfg, store, provider });
    let current = sessionEntry.authProfileOverride?.trim();
    const source = sessionEntry.authProfileOverrideSource ??
        (typeof sessionEntry.authProfileOverrideCompactionCount === "number"
            ? "auto"
            : current
                ? "user"
                : undefined);
    if (current && !store.profiles[current]) {
        await clearSessionAuthProfileOverride({ sessionEntry, sessionStore, sessionKey, storePath });
        current = undefined;
    }
    if (current && !isProfileForProvider({ provider, profileId: current, store })) {
        await clearSessionAuthProfileOverride({ sessionEntry, sessionStore, sessionKey, storePath });
        current = undefined;
    }
    // Explicit user picks should survive provider rotation order changes.
    if (current && order.length > 0 && !order.includes(current) && source !== "user") {
        await clearSessionAuthProfileOverride({ sessionEntry, sessionStore, sessionKey, storePath });
        current = undefined;
    }
    if (order.length === 0) {
        return undefined;
    }
    const pickFirstAvailable = () => order.find((profileId) => !(0, usage_js_1.isProfileInCooldown)(store, profileId)) ?? order[0];
    const pickNextAvailable = (active) => {
        const startIndex = order.indexOf(active);
        if (startIndex < 0) {
            return pickFirstAvailable();
        }
        for (let offset = 1; offset <= order.length; offset += 1) {
            const candidate = order[(startIndex + offset) % order.length];
            if (!(0, usage_js_1.isProfileInCooldown)(store, candidate)) {
                return candidate;
            }
        }
        return order[startIndex] ?? order[0];
    };
    const compactionCount = sessionEntry.compactionCount ?? 0;
    const storedCompaction = typeof sessionEntry.authProfileOverrideCompactionCount === "number"
        ? sessionEntry.authProfileOverrideCompactionCount
        : compactionCount;
    if (source === "user" && current && !isNewSession) {
        return current;
    }
    let next = current;
    if (isNewSession) {
        next = current ? pickNextAvailable(current) : pickFirstAvailable();
    }
    else if (current && compactionCount > storedCompaction) {
        next = pickNextAvailable(current);
    }
    else if (!current || (0, usage_js_1.isProfileInCooldown)(store, current)) {
        next = pickFirstAvailable();
    }
    if (!next) {
        return current;
    }
    const shouldPersist = next !== sessionEntry.authProfileOverride ||
        sessionEntry.authProfileOverrideSource !== "auto" ||
        sessionEntry.authProfileOverrideCompactionCount !== compactionCount;
    if (shouldPersist) {
        sessionEntry.authProfileOverride = next;
        sessionEntry.authProfileOverrideSource = "auto";
        sessionEntry.authProfileOverrideCompactionCount = compactionCount;
        sessionEntry.updatedAt = Date.now();
        sessionStore[sessionKey] = sessionEntry;
        if (storePath) {
            await (await loadSessionStoreRuntime()).updateSessionStore(storePath, (store) => {
                store[sessionKey] = sessionEntry;
            });
        }
    }
    return next;
}
