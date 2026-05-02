"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.rejectUnauthorizedCommand = rejectUnauthorizedCommand;
exports.rejectNonOwnerCommand = rejectNonOwnerCommand;
exports.requireGatewayClientScopeForInternalChannel = requireGatewayClientScopeForInternalChannel;
exports.buildDisabledCommandReply = buildDisabledCommandReply;
exports.requireCommandFlagEnabled = requireCommandFlagEnabled;
const commands_flags_js_1 = require("../../config/commands.flags.js");
const globals_js_1 = require("../../globals.js");
const redact_identifier_js_1 = require("../../logging/redact-identifier.js");
const message_channel_js_1 = require("../../utils/message-channel.js");
function buildNativeCommandGateReply(text) {
    return {
        shouldContinue: false,
        reply: { text },
    };
}
function rejectUnauthorizedCommand(params, commandLabel) {
    if (params.command.isAuthorizedSender) {
        return null;
    }
    (0, globals_js_1.logVerbose)(`Ignoring ${commandLabel} from unauthorized sender: ${(0, redact_identifier_js_1.redactIdentifier)(params.command.senderId)}`);
    if (params.ctx.CommandSource === "native") {
        return buildNativeCommandGateReply("You are not authorized to use this command.");
    }
    return { shouldContinue: false };
}
function rejectNonOwnerCommand(params, commandLabel) {
    if (params.command.senderIsOwner) {
        return null;
    }
    (0, globals_js_1.logVerbose)(`Ignoring ${commandLabel} from non-owner sender: ${(0, redact_identifier_js_1.redactIdentifier)(params.command.senderId)}`);
    if (params.ctx.CommandSource === "native") {
        return buildNativeCommandGateReply("You are not authorized to use this command.");
    }
    return { shouldContinue: false };
}
function requireGatewayClientScopeForInternalChannel(params, config) {
    if (!(0, message_channel_js_1.isInternalMessageChannel)(params.command.channel)) {
        return null;
    }
    const scopes = params.ctx.GatewayClientScopes ?? [];
    if (config.allowedScopes.some((scope) => scopes.includes(scope))) {
        return null;
    }
    (0, globals_js_1.logVerbose)(`Ignoring ${config.label} from gateway client missing scope: ${config.allowedScopes.join(" or ")}`);
    return {
        shouldContinue: false,
        reply: { text: config.missingText },
    };
}
function buildDisabledCommandReply(params) {
    const disabledVerb = params.disabledVerb ?? "is";
    const docsSuffix = params.docsUrl ? ` Docs: ${params.docsUrl}` : "";
    return {
        text: `⚠️ ${params.label} ${disabledVerb} disabled. Set commands.${params.configKey}=true to enable.${docsSuffix}`,
    };
}
function requireCommandFlagEnabled(cfg, params) {
    if ((0, commands_flags_js_1.isCommandFlagEnabled)(cfg, params.configKey)) {
        return null;
    }
    return {
        shouldContinue: false,
        reply: buildDisabledCommandReply(params),
    };
}
