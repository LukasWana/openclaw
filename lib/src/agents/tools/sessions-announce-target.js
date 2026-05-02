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
exports.resolveAnnounceTarget = resolveAnnounceTarget;
const index_js_1 = require("../../channels/plugins/index.js");
const session_key_utils_js_1 = require("../../sessions/session-key-utils.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const sessions_send_helpers_js_1 = require("./sessions-send-helpers.js");
async function callGatewayLazy(opts) {
    const { callGateway } = await Promise.resolve().then(() => __importStar(require("../../gateway/call.js")));
    return callGateway(opts);
}
async function resolveAnnounceTarget(params) {
    const parsed = (0, sessions_send_helpers_js_1.resolveAnnounceTargetFromKey)(params.sessionKey);
    const parsedDisplay = (0, sessions_send_helpers_js_1.resolveAnnounceTargetFromKey)(params.displayKey);
    const fallback = parsed ?? parsedDisplay ?? null;
    const fallbackThreadId = fallback?.threadId ??
        (0, session_key_utils_js_1.parseThreadSessionSuffix)(params.sessionKey).threadId ??
        (0, session_key_utils_js_1.parseThreadSessionSuffix)(params.displayKey).threadId;
    if (fallback) {
        const normalized = (0, index_js_1.normalizeChannelId)(fallback.channel);
        const plugin = normalized ? (0, index_js_1.getChannelPlugin)(normalized) : null;
        if (!plugin?.meta?.preferSessionLookupForAnnounceTarget) {
            return fallback;
        }
    }
    try {
        const list = await callGatewayLazy({
            method: "sessions.list",
            params: {
                includeGlobal: true,
                includeUnknown: true,
                limit: 200,
            },
        });
        const sessions = Array.isArray(list?.sessions) ? list.sessions : [];
        const match = sessions.find((entry) => entry?.key === params.sessionKey) ??
            sessions.find((entry) => entry?.key === params.displayKey);
        const deliveryContext = match?.deliveryContext && typeof match.deliveryContext === "object"
            ? match.deliveryContext
            : undefined;
        const origin = match?.origin && typeof match.origin === "object"
            ? match.origin
            : undefined;
        const channel = (typeof deliveryContext?.channel === "string" ? deliveryContext.channel : undefined) ??
            (typeof match?.lastChannel === "string" ? match.lastChannel : undefined) ??
            (typeof origin?.provider === "string" ? origin.provider : undefined);
        const to = (typeof deliveryContext?.to === "string" ? deliveryContext.to : undefined) ??
            (typeof match?.lastTo === "string" ? match.lastTo : undefined);
        const accountId = (typeof deliveryContext?.accountId === "string" ? deliveryContext.accountId : undefined) ??
            (typeof match?.lastAccountId === "string" ? match.lastAccountId : undefined) ??
            (typeof origin?.accountId === "string" ? origin.accountId : undefined);
        const threadId = (0, string_coerce_js_1.normalizeOptionalStringifiedId)(deliveryContext?.threadId ?? match?.lastThreadId ?? origin?.threadId ?? fallbackThreadId);
        if (channel && to) {
            return { channel, to, accountId, threadId };
        }
    }
    catch {
        // ignore
    }
    return fallback;
}
