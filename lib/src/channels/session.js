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
exports.recordInboundSession = recordInboundSession;
const string_coerce_js_1 = require("../shared/string-coerce.js");
let inboundSessionRuntimePromise = null;
function loadInboundSessionRuntime() {
    inboundSessionRuntimePromise ?? (inboundSessionRuntimePromise = Promise.resolve().then(() => __importStar(require("../config/sessions/inbound.runtime.js"))));
    return inboundSessionRuntimePromise;
}
function shouldSkipPinnedMainDmRouteUpdate(pin) {
    if (!pin) {
        return false;
    }
    const owner = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(pin.ownerRecipient);
    const sender = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(pin.senderRecipient);
    if (!owner || !sender || owner === sender) {
        return false;
    }
    pin.onSkip?.({ ownerRecipient: pin.ownerRecipient, senderRecipient: pin.senderRecipient });
    return true;
}
async function recordInboundSession(params) {
    const { storePath, sessionKey, ctx, groupResolution, createIfMissing } = params;
    const canonicalSessionKey = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(sessionKey);
    const runtime = await loadInboundSessionRuntime();
    void runtime
        .recordSessionMetaFromInbound({
        storePath,
        sessionKey: canonicalSessionKey,
        ctx,
        groupResolution,
        createIfMissing,
    })
        .catch(params.onRecordError);
    const update = params.updateLastRoute;
    if (!update) {
        return;
    }
    if (shouldSkipPinnedMainDmRouteUpdate(update.mainDmOwnerPin)) {
        return;
    }
    const targetSessionKey = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(update.sessionKey);
    await runtime.updateLastRoute({
        storePath,
        sessionKey: targetSessionKey,
        deliveryContext: {
            channel: update.channel,
            to: update.to,
            accountId: update.accountId,
            threadId: update.threadId,
        },
        // Avoid leaking inbound origin metadata into a different target session.
        ctx: targetSessionKey === canonicalSessionKey ? ctx : undefined,
        groupResolution,
    });
}
