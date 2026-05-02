"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.markCompleteReplyConfig = markCompleteReplyConfig;
exports.withFastReplyConfig = withFastReplyConfig;
exports.withFullRuntimeReplyConfig = withFullRuntimeReplyConfig;
exports.isCompleteReplyConfig = isCompleteReplyConfig;
exports.usesFullReplyRuntime = usesFullReplyRuntime;
exports.resolveGetReplyConfig = resolveGetReplyConfig;
exports.shouldUseReplyFastTestBootstrap = shouldUseReplyFastTestBootstrap;
exports.shouldUseReplyFastTestRuntime = shouldUseReplyFastTestRuntime;
exports.shouldUseReplyFastDirectiveExecution = shouldUseReplyFastDirectiveExecution;
exports.buildFastReplyCommandContext = buildFastReplyCommandContext;
exports.shouldHandleFastReplyTextCommands = shouldHandleFastReplyTextCommands;
exports.initFastReplySessionState = initFastReplySessionState;
const node_crypto_1 = __importDefault(require("node:crypto"));
const chat_type_js_1 = require("../../channels/chat-type.js");
const registry_js_1 = require("../../channels/registry.js");
const merge_patch_js_1 = require("../../config/merge-patch.js");
const paths_js_1 = require("../../config/sessions/paths.js");
const session_key_js_1 = require("../../config/sessions/session-key.js");
const store_js_1 = require("../../config/sessions/store.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const commands_registry_js_1 = require("../commands-registry.js");
const mentions_js_1 = require("./mentions.js");
const COMPLETE_REPLY_CONFIG_SYMBOL = Symbol.for("openclaw.reply.complete-config");
const FULL_REPLY_RUNTIME_SYMBOL = Symbol.for("openclaw.reply.full-runtime");
function isSlowReplyTestAllowed(env = process.env) {
    return (env.OPENCLAW_ALLOW_SLOW_REPLY_TESTS === "1" || env.OPENCLAW_STRICT_FAST_REPLY_CONFIG === "0");
}
function resolveFastSessionKey(params) {
    const { ctx } = params;
    const nativeCommandTarget = ctx.CommandSource === "native" ? (0, string_coerce_js_1.normalizeOptionalString)(ctx.CommandTargetSessionKey) : "";
    if (nativeCommandTarget) {
        return nativeCommandTarget;
    }
    return (0, session_key_js_1.resolveSessionKey)(params.sessionScope, ctx, params.mainKey);
}
function markReplyConfigRuntimeMode(config, runtimeMode = "fast") {
    Object.defineProperty(config, FULL_REPLY_RUNTIME_SYMBOL, {
        value: runtimeMode === "full" ? true : undefined,
        configurable: true,
        enumerable: false,
    });
}
function markCompleteReplyConfig(config, options) {
    Object.defineProperty(config, COMPLETE_REPLY_CONFIG_SYMBOL, {
        value: true,
        configurable: true,
        enumerable: false,
    });
    markReplyConfigRuntimeMode(config, options?.runtimeMode ?? "fast");
    return config;
}
function withFastReplyConfig(config) {
    return markCompleteReplyConfig(config, { runtimeMode: "fast" });
}
function withFullRuntimeReplyConfig(config) {
    return markCompleteReplyConfig(config, { runtimeMode: "full" });
}
function isCompleteReplyConfig(config) {
    return Boolean(config &&
        typeof config === "object" &&
        config[COMPLETE_REPLY_CONFIG_SYMBOL] === true);
}
function usesFullReplyRuntime(config) {
    return Boolean(config &&
        typeof config === "object" &&
        config[FULL_REPLY_RUNTIME_SYMBOL] === true);
}
function resolveGetReplyConfig(params) {
    const { configOverride } = params;
    if (configOverride == null) {
        return params.loadConfig();
    }
    if (params.isFastTestEnv && !isCompleteReplyConfig(configOverride) && !isSlowReplyTestAllowed()) {
        throw new Error("Fast reply tests must pass with withFastReplyConfig()/markCompleteReplyConfig(); set OPENCLAW_ALLOW_SLOW_REPLY_TESTS=1 to opt out.");
    }
    if (params.isFastTestEnv && isCompleteReplyConfig(configOverride)) {
        return configOverride;
    }
    return (0, merge_patch_js_1.applyMergePatch)(params.loadConfig(), configOverride);
}
function shouldUseReplyFastTestBootstrap(params) {
    return (params.isFastTestEnv &&
        isCompleteReplyConfig(params.configOverride) &&
        !usesFullReplyRuntime(params.configOverride));
}
function shouldUseReplyFastTestRuntime(params) {
    return (params.isFastTestEnv && isCompleteReplyConfig(params.cfg) && !usesFullReplyRuntime(params.cfg));
}
function shouldUseReplyFastDirectiveExecution(params) {
    if (!params.isFastTestBootstrap ||
        params.isGroup ||
        params.isHeartbeat ||
        params.resetTriggered) {
        return false;
    }
    return !params.triggerBodyNormalized.includes("/");
}
function buildFastReplyCommandContext(params) {
    const { ctx, cfg, agentId, sessionKey, isGroup, triggerBodyNormalized, commandAuthorized } = params;
    const surface = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(ctx.Surface ?? ctx.Provider) ?? "";
    const channel = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(ctx.Provider ?? surface) ?? "";
    const from = (0, string_coerce_js_1.normalizeOptionalString)(ctx.From);
    const to = (0, string_coerce_js_1.normalizeOptionalString)(ctx.To);
    return {
        surface,
        channel,
        channelId: (0, registry_js_1.normalizeAnyChannelId)(channel) ?? (0, registry_js_1.normalizeAnyChannelId)(surface) ?? undefined,
        ownerList: [],
        senderIsOwner: false,
        isAuthorizedSender: commandAuthorized,
        senderId: from,
        abortKey: sessionKey ?? from ?? to,
        rawBodyNormalized: triggerBodyNormalized,
        commandBodyNormalized: (0, commands_registry_js_1.normalizeCommandBody)(isGroup ? (0, mentions_js_1.stripMentions)(triggerBodyNormalized, ctx, cfg, agentId) : triggerBodyNormalized, { botUsername: ctx.BotUsername }),
        from,
        to,
    };
}
function shouldHandleFastReplyTextCommands(params) {
    return params.commandSource === "native" || params.cfg.commands?.text !== false;
}
function initFastReplySessionState(params) {
    const { ctx, cfg, agentId, commandAuthorized } = params;
    const sessionScope = cfg.session?.scope ?? "per-sender";
    const sessionKey = resolveFastSessionKey({
        ctx,
        sessionScope,
        mainKey: cfg.session?.mainKey,
    });
    const storePath = (0, paths_js_1.resolveStorePath)(cfg.session?.store, { agentId });
    const sessionStore = (0, store_js_1.loadSessionStore)(storePath, {
        skipCache: true,
    });
    const existingEntry = sessionStore[sessionKey];
    const commandSource = ctx.BodyForCommands ?? ctx.CommandBody ?? ctx.RawBody ?? ctx.Body ?? "";
    const triggerBodyNormalized = (0, mentions_js_1.stripStructuralPrefixes)(commandSource).trim();
    const normalizedChatType = (0, chat_type_js_1.normalizeChatType)(ctx.ChatType);
    const isGroup = normalizedChatType != null && normalizedChatType !== "direct";
    const strippedForReset = isGroup
        ? (0, mentions_js_1.stripMentions)(triggerBodyNormalized, ctx, cfg, agentId)
        : triggerBodyNormalized;
    const resetMatch = strippedForReset.match(/^\/(new|reset)(?:\s|$)/i);
    const resetTriggered = Boolean(resetMatch);
    const previousSessionEntry = resetTriggered && existingEntry ? { ...existingEntry } : undefined;
    const sessionId = !resetTriggered && existingEntry ? existingEntry.sessionId : node_crypto_1.default.randomUUID();
    const bodyStripped = resetTriggered
        ? strippedForReset.slice(resetMatch?.[0].length ?? 0).trimStart()
        : (ctx.BodyForAgent ?? ctx.Body ?? "");
    const now = Date.now();
    const sessionFile = !resetTriggered && existingEntry?.sessionFile
        ? existingEntry.sessionFile
        : (0, paths_js_1.resolveSessionTranscriptPath)(sessionId, agentId);
    const sessionEntry = {
        ...(!resetTriggered ? existingEntry : undefined),
        sessionId,
        sessionFile,
        updatedAt: now,
        thinkingLevel: resetTriggered ? existingEntry?.thinkingLevel : existingEntry?.thinkingLevel,
        verboseLevel: resetTriggered ? existingEntry?.verboseLevel : existingEntry?.verboseLevel,
        reasoningLevel: resetTriggered ? existingEntry?.reasoningLevel : existingEntry?.reasoningLevel,
        ttsAuto: resetTriggered ? existingEntry?.ttsAuto : existingEntry?.ttsAuto,
        responseUsage: !resetTriggered ? existingEntry?.responseUsage : undefined,
        modelOverride: resetTriggered ? existingEntry?.modelOverride : existingEntry?.modelOverride,
        providerOverride: resetTriggered
            ? existingEntry?.providerOverride
            : existingEntry?.providerOverride,
        authProfileOverride: resetTriggered
            ? existingEntry?.authProfileOverride
            : existingEntry?.authProfileOverride,
        authProfileOverrideSource: resetTriggered
            ? existingEntry?.authProfileOverrideSource
            : existingEntry?.authProfileOverrideSource,
        authProfileOverrideCompactionCount: resetTriggered
            ? existingEntry?.authProfileOverrideCompactionCount
            : existingEntry?.authProfileOverrideCompactionCount,
        ...(normalizedChatType ? { chatType: normalizedChatType } : {}),
        ...((0, string_coerce_js_1.normalizeOptionalString)(ctx.Provider)
            ? { channel: (0, string_coerce_js_1.normalizeOptionalString)(ctx.Provider) }
            : {}),
        ...((0, string_coerce_js_1.normalizeOptionalString)(ctx.GroupSubject)
            ? { subject: (0, string_coerce_js_1.normalizeOptionalString)(ctx.GroupSubject) }
            : {}),
        ...((0, string_coerce_js_1.normalizeOptionalString)(ctx.GroupChannel)
            ? { groupChannel: (0, string_coerce_js_1.normalizeOptionalString)(ctx.GroupChannel) }
            : {}),
    };
    sessionStore[sessionKey] = sessionEntry;
    const sessionCtx = {
        ...ctx,
        SessionKey: sessionKey,
        CommandAuthorized: commandAuthorized,
        BodyStripped: bodyStripped,
        ...(normalizedChatType ? { ChatType: normalizedChatType } : {}),
    };
    return {
        sessionCtx,
        sessionEntry,
        sessionStore,
        sessionKey,
        sessionId,
        isNewSession: resetTriggered || !existingEntry,
        resetTriggered,
        systemSent: false,
        abortedLastRun: false,
        storePath,
        sessionScope,
        groupResolution: undefined,
        isGroup,
        bodyStripped,
        triggerBodyNormalized,
        previousSessionEntry,
    };
}
