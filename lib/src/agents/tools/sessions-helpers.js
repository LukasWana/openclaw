"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.stripToolMessages = exports.sanitizeTextContent = exports.extractAssistantText = exports.shouldVerifyRequesterSpawnedSessionVisibility = exports.shouldResolveSessionIdInput = exports.resolveVisibleSessionReference = exports.resolveSessionReference = exports.resolveMainSessionAlias = exports.resolveInternalSessionKey = exports.resolveDisplaySessionKey = exports.looksLikeSessionKey = exports.looksLikeSessionId = exports.listSpawnedSessionKeys = exports.isResolvedSessionVisibleToRequester = exports.isRequesterSpawnedSessionVisible = exports.resolveSessionToolsVisibility = exports.resolveSandboxedSessionToolContext = exports.resolveSandboxSessionToolsVisibility = exports.resolveEffectiveSessionToolsVisibility = exports.createSessionVisibilityGuard = exports.createAgentToAgentPolicy = void 0;
exports.resolveSessionToolContext = resolveSessionToolContext;
exports.classifySessionKind = classifySessionKind;
exports.deriveChannel = deriveChannel;
var sessions_access_js_1 = require("./sessions-access.js");
Object.defineProperty(exports, "createAgentToAgentPolicy", { enumerable: true, get: function () { return sessions_access_js_1.createAgentToAgentPolicy; } });
Object.defineProperty(exports, "createSessionVisibilityGuard", { enumerable: true, get: function () { return sessions_access_js_1.createSessionVisibilityGuard; } });
Object.defineProperty(exports, "resolveEffectiveSessionToolsVisibility", { enumerable: true, get: function () { return sessions_access_js_1.resolveEffectiveSessionToolsVisibility; } });
Object.defineProperty(exports, "resolveSandboxSessionToolsVisibility", { enumerable: true, get: function () { return sessions_access_js_1.resolveSandboxSessionToolsVisibility; } });
Object.defineProperty(exports, "resolveSandboxedSessionToolContext", { enumerable: true, get: function () { return sessions_access_js_1.resolveSandboxedSessionToolContext; } });
Object.defineProperty(exports, "resolveSessionToolsVisibility", { enumerable: true, get: function () { return sessions_access_js_1.resolveSessionToolsVisibility; } });
const sessions_access_js_2 = require("./sessions-access.js");
var sessions_resolution_js_1 = require("./sessions-resolution.js");
Object.defineProperty(exports, "isRequesterSpawnedSessionVisible", { enumerable: true, get: function () { return sessions_resolution_js_1.isRequesterSpawnedSessionVisible; } });
Object.defineProperty(exports, "isResolvedSessionVisibleToRequester", { enumerable: true, get: function () { return sessions_resolution_js_1.isResolvedSessionVisibleToRequester; } });
Object.defineProperty(exports, "listSpawnedSessionKeys", { enumerable: true, get: function () { return sessions_resolution_js_1.listSpawnedSessionKeys; } });
Object.defineProperty(exports, "looksLikeSessionId", { enumerable: true, get: function () { return sessions_resolution_js_1.looksLikeSessionId; } });
Object.defineProperty(exports, "looksLikeSessionKey", { enumerable: true, get: function () { return sessions_resolution_js_1.looksLikeSessionKey; } });
Object.defineProperty(exports, "resolveDisplaySessionKey", { enumerable: true, get: function () { return sessions_resolution_js_1.resolveDisplaySessionKey; } });
Object.defineProperty(exports, "resolveInternalSessionKey", { enumerable: true, get: function () { return sessions_resolution_js_1.resolveInternalSessionKey; } });
Object.defineProperty(exports, "resolveMainSessionAlias", { enumerable: true, get: function () { return sessions_resolution_js_1.resolveMainSessionAlias; } });
Object.defineProperty(exports, "resolveSessionReference", { enumerable: true, get: function () { return sessions_resolution_js_1.resolveSessionReference; } });
Object.defineProperty(exports, "resolveVisibleSessionReference", { enumerable: true, get: function () { return sessions_resolution_js_1.resolveVisibleSessionReference; } });
Object.defineProperty(exports, "shouldResolveSessionIdInput", { enumerable: true, get: function () { return sessions_resolution_js_1.shouldResolveSessionIdInput; } });
Object.defineProperty(exports, "shouldVerifyRequesterSpawnedSessionVisibility", { enumerable: true, get: function () { return sessions_resolution_js_1.shouldVerifyRequesterSpawnedSessionVisibility; } });
var chat_history_text_js_1 = require("./chat-history-text.js");
Object.defineProperty(exports, "extractAssistantText", { enumerable: true, get: function () { return chat_history_text_js_1.extractAssistantText; } });
Object.defineProperty(exports, "sanitizeTextContent", { enumerable: true, get: function () { return chat_history_text_js_1.sanitizeTextContent; } });
Object.defineProperty(exports, "stripToolMessages", { enumerable: true, get: function () { return chat_history_text_js_1.stripToolMessages; } });
const config_js_1 = require("../../config/config.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
function resolveSessionToolContext(opts) {
    const cfg = opts?.config ?? (0, config_js_1.loadConfig)();
    return {
        cfg,
        ...(0, sessions_access_js_2.resolveSandboxedSessionToolContext)({
            cfg,
            agentSessionKey: opts?.agentSessionKey,
            sandboxed: opts?.sandboxed,
        }),
    };
}
function classifySessionKind(params) {
    const key = params.key;
    if (key === params.alias || key === params.mainKey) {
        return "main";
    }
    if (key.startsWith("cron:")) {
        return "cron";
    }
    if (key.startsWith("hook:")) {
        return "hook";
    }
    if (key.startsWith("node-") || key.startsWith("node:")) {
        return "node";
    }
    if (params.gatewayKind === "group") {
        return "group";
    }
    if (key.includes(":group:") || key.includes(":channel:")) {
        return "group";
    }
    return "other";
}
function deriveChannel(params) {
    if (params.kind === "cron" || params.kind === "hook" || params.kind === "node") {
        return "internal";
    }
    const channel = (0, string_coerce_js_1.normalizeOptionalString)(params.channel ?? undefined);
    if (channel) {
        return channel;
    }
    const lastChannel = (0, string_coerce_js_1.normalizeOptionalString)(params.lastChannel ?? undefined);
    if (lastChannel) {
        return lastChannel;
    }
    const parts = params.key.split(":").filter(Boolean);
    if (parts.length >= 3 && (parts[1] === "group" || parts[1] === "channel")) {
        return parts[0];
    }
    return "unknown";
}
