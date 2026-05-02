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
exports.applySessionHints = applySessionHints;
const abort_primitives_js_1 = require("./abort-primitives.js");
let sessionStoreRuntimePromise = null;
function loadSessionStoreRuntime() {
    sessionStoreRuntimePromise ?? (sessionStoreRuntimePromise = Promise.resolve().then(() => __importStar(require("../../config/sessions/store.runtime.js"))));
    return sessionStoreRuntimePromise;
}
async function applySessionHints(params) {
    let prefixedBodyBase = params.baseBody;
    const abortedHint = params.abortedLastRun
        ? "Note: The previous agent run was aborted by the user. Resume carefully or ask for clarification."
        : "";
    if (abortedHint) {
        prefixedBodyBase = `${abortedHint}\n\n${prefixedBodyBase}`;
        if (params.sessionEntry && params.sessionStore && params.sessionKey) {
            params.sessionEntry.abortedLastRun = false;
            params.sessionEntry.updatedAt = Date.now();
            params.sessionStore[params.sessionKey] = params.sessionEntry;
            if (params.storePath) {
                const sessionKey = params.sessionKey;
                const { updateSessionStore } = await loadSessionStoreRuntime();
                await updateSessionStore(params.storePath, (store) => {
                    const entry = store[sessionKey] ?? params.sessionEntry;
                    if (!entry) {
                        return;
                    }
                    store[sessionKey] = {
                        ...entry,
                        abortedLastRun: false,
                        updatedAt: Date.now(),
                    };
                });
            }
        }
        else if (params.abortKey) {
            (0, abort_primitives_js_1.setAbortMemory)(params.abortKey, false);
        }
    }
    return prefixedBodyBase;
}
