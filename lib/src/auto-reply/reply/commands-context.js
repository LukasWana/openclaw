"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildCommandContext = buildCommandContext;
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const command_auth_js_1 = require("../command-auth.js");
const commands_registry_normalize_js_1 = require("../commands-registry-normalize.js");
const mentions_js_1 = require("./mentions.js");
function buildCommandContext(params) {
    const { ctx, cfg, agentId, sessionKey, isGroup, triggerBodyNormalized } = params;
    const auth = (0, command_auth_js_1.resolveCommandAuthorization)({
        ctx,
        cfg,
        commandAuthorized: params.commandAuthorized,
    });
    const surface = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(ctx.Surface ?? ctx.Provider);
    const channel = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(ctx.Provider ?? surface);
    const abortKey = sessionKey ?? (auth.from || undefined) ?? (auth.to || undefined);
    const rawBodyNormalized = triggerBodyNormalized;
    const commandBodyNormalized = (0, commands_registry_normalize_js_1.normalizeCommandBody)(isGroup ? (0, mentions_js_1.stripMentions)(rawBodyNormalized, ctx, cfg, agentId) : rawBodyNormalized, { botUsername: ctx.BotUsername });
    return {
        surface,
        channel,
        channelId: auth.providerId,
        ownerList: auth.ownerList,
        senderIsOwner: auth.senderIsOwner,
        isAuthorizedSender: auth.isAuthorizedSender,
        senderId: auth.senderId,
        abortKey,
        rawBodyNormalized,
        commandBodyNormalized,
        from: auth.from,
        to: auth.to,
    };
}
