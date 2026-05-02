"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.applyInlineDirectivesFastLane = applyInlineDirectivesFastLane;
const directive_handling_directive_only_js_1 = require("./directive-handling.directive-only.js");
const directive_handling_impl_js_1 = require("./directive-handling.impl.js");
const directive_handling_levels_js_1 = require("./directive-handling.levels.js");
async function applyInlineDirectivesFastLane(params) {
    const { directives, commandAuthorized, ctx, cfg, agentId, isGroup, sessionEntry, sessionStore, sessionKey, storePath, elevatedEnabled, elevatedAllowed, elevatedFailures, messageProviderKey, defaultProvider, defaultModel, aliasIndex, allowedModelKeys, allowedModelCatalog, resetModelOverride, formatModelSwitchEvent, modelState, } = params;
    let { provider, model } = params;
    if (!commandAuthorized ||
        (0, directive_handling_directive_only_js_1.isDirectiveOnly)({
            directives,
            cleanedBody: directives.cleaned,
            ctx,
            cfg,
            agentId,
            isGroup,
        })) {
        return { directiveAck: undefined, provider, model };
    }
    const agentCfg = params.agentCfg;
    const { currentThinkLevel, currentFastMode, currentVerboseLevel, currentReasoningLevel, currentElevatedLevel, } = await (0, directive_handling_levels_js_1.resolveCurrentDirectiveLevels)({
        sessionEntry,
        agentCfg,
        resolveDefaultThinkingLevel: directives.hasThinkDirective
            ? () => modelState.resolveDefaultThinkingLevel()
            : async () => undefined,
    });
    const directiveAck = await (0, directive_handling_impl_js_1.handleDirectiveOnly)({
        cfg,
        directives,
        sessionEntry,
        sessionStore,
        sessionKey,
        storePath,
        elevatedEnabled,
        elevatedAllowed,
        elevatedFailures,
        messageProviderKey,
        defaultProvider,
        defaultModel,
        aliasIndex,
        allowedModelKeys,
        allowedModelCatalog,
        resetModelOverride,
        provider,
        model,
        initialModelLabel: params.initialModelLabel,
        formatModelSwitchEvent,
        currentThinkLevel,
        currentFastMode,
        currentVerboseLevel,
        currentReasoningLevel,
        currentElevatedLevel,
        surface: ctx.Surface,
        gatewayClientScopes: ctx.GatewayClientScopes,
        senderIsOwner: params.senderIsOwner,
    });
    if (sessionEntry?.providerOverride) {
        provider = sessionEntry.providerOverride;
    }
    if (sessionEntry?.modelOverride) {
        model = sessionEntry.modelOverride;
    }
    return { directiveAck, provider, model };
}
