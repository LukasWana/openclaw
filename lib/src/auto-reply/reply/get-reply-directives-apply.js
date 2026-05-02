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
exports.applyInlineDirectiveOverrides = applyInlineDirectiveOverrides;
const system_events_js_1 = require("../../infra/system-events.js");
const directive_handling_directive_only_js_1 = require("./directive-handling.directive-only.js");
const get_reply_directives_utils_js_1 = require("./get-reply-directives-utils.js");
let commandsStatusPromise = null;
let directiveLevelsPromise = null;
let directiveImplPromise = null;
let directiveFastLanePromise = null;
let directivePersistPromise = null;
function loadCommandsStatus() {
    commandsStatusPromise ?? (commandsStatusPromise = Promise.resolve().then(() => __importStar(require("./commands-status.runtime.js"))));
    return commandsStatusPromise;
}
function loadDirectiveLevels() {
    directiveLevelsPromise ?? (directiveLevelsPromise = Promise.resolve().then(() => __importStar(require("./directive-handling.levels.js"))));
    return directiveLevelsPromise;
}
function loadDirectiveImpl() {
    directiveImplPromise ?? (directiveImplPromise = Promise.resolve().then(() => __importStar(require("./directive-handling.impl.js"))));
    return directiveImplPromise;
}
function loadDirectiveFastLane() {
    directiveFastLanePromise ?? (directiveFastLanePromise = Promise.resolve().then(() => __importStar(require("./directive-handling.fast-lane.js"))));
    return directiveFastLanePromise;
}
function loadDirectivePersist() {
    directivePersistPromise ?? (directivePersistPromise = Promise.resolve().then(() => __importStar(require("./directive-handling.persist.runtime.js"))));
    return directivePersistPromise;
}
async function applyInlineDirectiveOverrides(params) {
    const { ctx, cfg, agentId, agentDir, agentCfg, agentEntry, sessionEntry, sessionStore, sessionKey, storePath, sessionScope, isGroup, allowTextCommands, command, messageProviderKey, elevatedEnabled, elevatedAllowed, elevatedFailures, defaultProvider, defaultModel, aliasIndex, modelState, initialModelLabel, formatModelSwitchEvent, resolvedElevatedLevel, defaultActivation, typing, effectiveModelDirective, } = params;
    let { directives } = params;
    let { provider, model } = params;
    let { contextTokens } = params;
    const directiveModelState = {
        allowedModelKeys: modelState.allowedModelKeys,
        allowedModelCatalog: modelState.allowedModelCatalog,
        resetModelOverride: modelState.resetModelOverride,
    };
    const createDirectiveHandlingBase = () => ({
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
        ...directiveModelState,
        provider,
        model,
        initialModelLabel,
        formatModelSwitchEvent,
    });
    let directiveAck;
    if (modelState.resetModelOverride) {
        (0, system_events_js_1.enqueueSystemEvent)(`Model override not allowed for this agent; reverted to ${initialModelLabel}.`, {
            sessionKey,
            contextKey: `model:reset:${initialModelLabel}`,
        });
    }
    if (!command.isAuthorizedSender) {
        directives = (0, get_reply_directives_utils_js_1.clearInlineDirectives)(directives.cleaned);
    }
    const hasAnyDirective = directives.hasThinkDirective ||
        directives.hasFastDirective ||
        directives.hasVerboseDirective ||
        directives.hasTraceDirective ||
        directives.hasReasoningDirective ||
        directives.hasElevatedDirective ||
        directives.hasExecDirective ||
        directives.hasModelDirective ||
        directives.hasQueueDirective ||
        directives.hasStatusDirective;
    if (!hasAnyDirective && !modelState.resetModelOverride) {
        return {
            kind: "continue",
            directives,
            provider,
            model,
            contextTokens,
        };
    }
    if ((0, directive_handling_directive_only_js_1.isDirectiveOnly)({
        directives,
        cleanedBody: directives.cleaned,
        ctx,
        cfg,
        agentId,
        isGroup,
    })) {
        if (!command.isAuthorizedSender) {
            typing.cleanup();
            return { kind: "reply", reply: undefined };
        }
        const { currentThinkLevel: resolvedDefaultThinkLevel, currentFastMode, currentVerboseLevel, currentReasoningLevel, currentElevatedLevel, } = await (await loadDirectiveLevels()).resolveCurrentDirectiveLevels({
            sessionEntry,
            agentEntry,
            agentCfg,
            resolveDefaultThinkingLevel: () => modelState.resolveDefaultThinkingLevel(),
        });
        const currentThinkLevel = resolvedDefaultThinkLevel;
        const directiveReply = await (await loadDirectiveImpl()).handleDirectiveOnly({
            ...createDirectiveHandlingBase(),
            currentThinkLevel,
            currentFastMode,
            currentVerboseLevel,
            currentReasoningLevel,
            currentElevatedLevel,
            messageProvider: ctx.Provider,
            surface: ctx.Surface,
            gatewayClientScopes: ctx.GatewayClientScopes,
            senderIsOwner: command.senderIsOwner,
        });
        let statusReply;
        if (directives.hasStatusDirective && allowTextCommands && command.isAuthorizedSender) {
            const { buildStatusReply } = await loadCommandsStatus();
            const targetSessionEntry = sessionStore[sessionKey] ?? sessionEntry;
            statusReply = await buildStatusReply({
                cfg,
                command,
                sessionEntry: targetSessionEntry,
                sessionKey,
                parentSessionKey: targetSessionEntry?.parentSessionKey ?? ctx.ParentSessionKey,
                sessionScope,
                storePath,
                provider,
                model,
                contextTokens,
                resolvedThinkLevel: resolvedDefaultThinkLevel,
                resolvedVerboseLevel: currentVerboseLevel ?? "off",
                resolvedReasoningLevel: currentReasoningLevel ?? "off",
                resolvedElevatedLevel,
                resolveDefaultThinkingLevel: async () => resolvedDefaultThinkLevel,
                isGroup,
                defaultGroupActivation: defaultActivation,
                mediaDecisions: ctx.MediaUnderstandingDecisions,
            });
        }
        typing.cleanup();
        if (statusReply?.text && directiveReply?.text) {
            return {
                kind: "reply",
                reply: { text: `${directiveReply.text}\n${statusReply.text}` },
            };
        }
        return { kind: "reply", reply: statusReply ?? directiveReply };
    }
    if (hasAnyDirective && command.isAuthorizedSender) {
        const fastLane = await (await loadDirectiveFastLane()).applyInlineDirectivesFastLane({
            directives,
            commandAuthorized: command.isAuthorizedSender,
            senderIsOwner: command.senderIsOwner,
            ctx,
            cfg,
            agentId,
            isGroup,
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
            ...directiveModelState,
            provider,
            model,
            initialModelLabel,
            formatModelSwitchEvent,
            agentCfg,
            modelState: {
                resolveDefaultThinkingLevel: modelState.resolveDefaultThinkingLevel,
                ...directiveModelState,
            },
        });
        directiveAck = fastLane.directiveAck;
        provider = fastLane.provider;
        model = fastLane.model;
    }
    const persisted = await (await loadDirectivePersist()).persistInlineDirectives({
        directives,
        effectiveModelDirective,
        cfg,
        agentDir,
        sessionEntry,
        sessionStore,
        sessionKey,
        storePath,
        elevatedEnabled,
        elevatedAllowed,
        defaultProvider,
        defaultModel,
        aliasIndex,
        allowedModelKeys: modelState.allowedModelKeys,
        provider,
        model,
        initialModelLabel,
        formatModelSwitchEvent,
        agentCfg,
        messageProvider: ctx.Provider,
        surface: ctx.Surface,
        gatewayClientScopes: ctx.GatewayClientScopes,
        senderIsOwner: command.senderIsOwner,
    });
    provider = persisted.provider;
    model = persisted.model;
    contextTokens = persisted.contextTokens;
    const perMessageQueueMode = directives.hasQueueDirective && !directives.queueReset ? directives.queueMode : undefined;
    const perMessageQueueOptions = directives.hasQueueDirective && !directives.queueReset
        ? {
            debounceMs: directives.debounceMs,
            cap: directives.cap,
            dropPolicy: directives.dropPolicy,
        }
        : undefined;
    return {
        kind: "continue",
        directives,
        provider,
        model,
        contextTokens,
        directiveAck,
        perMessageQueueMode,
        perMessageQueueOptions,
    };
}
