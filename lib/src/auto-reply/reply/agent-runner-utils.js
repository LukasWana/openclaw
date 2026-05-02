"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveEnforceFinalTag = exports.formatBunFetchSocketError = exports.isBunFetchSocketError = exports.resolveRunAuthProfile = exports.resolveProviderScopedAuthProfile = void 0;
exports.resolveQueuedReplyRuntimeConfig = resolveQueuedReplyRuntimeConfig;
exports.resolveQueuedReplyExecutionConfig = resolveQueuedReplyExecutionConfig;
exports.buildThreadingToolContext = buildThreadingToolContext;
exports.resolveModelFallbackOptions = resolveModelFallbackOptions;
exports.buildEmbeddedRunBaseParams = buildEmbeddedRunBaseParams;
exports.buildEmbeddedContextFromTemplate = buildEmbeddedContextFromTemplate;
exports.buildTemplateSenderContext = buildTemplateSenderContext;
exports.buildEmbeddedRunContexts = buildEmbeddedRunContexts;
exports.buildEmbeddedRunExecutionParams = buildEmbeddedRunExecutionParams;
const agent_scope_js_1 = require("../../agents/agent-scope.js");
const index_js_1 = require("../../channels/plugins/index.js");
const registry_js_1 = require("../../channels/registry.js");
const command_secret_gateway_js_1 = require("../../cli/command-secret-gateway.js");
const command_secret_targets_js_1 = require("../../cli/command-secret-targets.js");
const message_secret_scope_js_1 = require("../../cli/message-secret-scope.js");
const config_js_1 = require("../../config/config.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const provider_utils_js_1 = require("../../utils/provider-utils.js");
const agent_runner_auth_profile_js_1 = require("./agent-runner-auth-profile.js");
Object.defineProperty(exports, "resolveProviderScopedAuthProfile", { enumerable: true, get: function () { return agent_runner_auth_profile_js_1.resolveProviderScopedAuthProfile; } });
Object.defineProperty(exports, "resolveRunAuthProfile", { enumerable: true, get: function () { return agent_runner_auth_profile_js_1.resolveRunAuthProfile; } });
const origin_routing_js_1 = require("./origin-routing.js");
const BUN_FETCH_SOCKET_ERROR_RE = /socket connection was closed unexpectedly/i;
function resolveQueuedReplyRuntimeConfig(config) {
    return ((typeof config_js_1.getRuntimeConfigSnapshot === "function" ? (0, config_js_1.getRuntimeConfigSnapshot)() : null) ?? config);
}
async function resolveQueuedReplyExecutionConfig(config, params) {
    const runtimeConfig = resolveQueuedReplyRuntimeConfig(config);
    const { resolvedConfig } = await (0, command_secret_gateway_js_1.resolveCommandSecretRefsViaGateway)({
        config: runtimeConfig,
        commandName: "reply",
        targetIds: (0, command_secret_targets_js_1.getAgentRuntimeCommandSecretTargetIds)(),
    });
    const baseResolvedConfig = resolvedConfig ?? runtimeConfig;
    const scope = (0, message_secret_scope_js_1.resolveMessageSecretScope)({
        channel: params?.originatingChannel,
        fallbackChannel: params?.messageProvider,
        accountId: params?.originatingAccountId,
        fallbackAccountId: params?.agentAccountId,
    });
    if (!scope.channel) {
        return baseResolvedConfig;
    }
    const scopedTargets = (0, command_secret_targets_js_1.getScopedChannelsCommandSecretTargets)({
        config: baseResolvedConfig,
        channel: scope.channel,
        accountId: scope.accountId,
    });
    if (scopedTargets.targetIds.size === 0) {
        return baseResolvedConfig;
    }
    const scopedResolved = await (0, command_secret_gateway_js_1.resolveCommandSecretRefsViaGateway)({
        config: baseResolvedConfig,
        commandName: "reply",
        targetIds: scopedTargets.targetIds,
        ...(scopedTargets.allowedPaths ? { allowedPaths: scopedTargets.allowedPaths } : {}),
    });
    return scopedResolved.resolvedConfig ?? baseResolvedConfig;
}
/**
 * Build provider-specific threading context for tool auto-injection.
 */
function buildThreadingToolContext(params) {
    const { sessionCtx, config, hasRepliedRef } = params;
    const currentMessageId = sessionCtx.MessageSidFull ?? sessionCtx.MessageSid;
    const originProvider = (0, origin_routing_js_1.resolveOriginMessageProvider)({
        originatingChannel: sessionCtx.OriginatingChannel,
        provider: sessionCtx.Provider,
    });
    const originTo = (0, origin_routing_js_1.resolveOriginMessageTo)({
        originatingTo: sessionCtx.OriginatingTo,
        to: sessionCtx.To,
    });
    if (!config) {
        return {
            currentMessageId,
        };
    }
    const rawProvider = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(originProvider);
    if (!rawProvider) {
        return {
            currentMessageId,
        };
    }
    const provider = (0, registry_js_1.normalizeChannelId)(rawProvider) ?? (0, registry_js_1.normalizeAnyChannelId)(rawProvider);
    // Fallback for unrecognized/plugin channels (e.g., BlueBubbles before plugin registry init)
    const threading = provider ? (0, index_js_1.getChannelPlugin)(provider)?.threading : undefined;
    if (!threading?.buildToolContext) {
        return {
            currentChannelId: (0, string_coerce_js_1.normalizeOptionalString)(originTo),
            currentChannelProvider: provider ?? rawProvider,
            currentMessageId,
            hasRepliedRef,
        };
    }
    const context = threading.buildToolContext({
        cfg: config,
        accountId: sessionCtx.AccountId,
        context: {
            Channel: originProvider,
            From: sessionCtx.From,
            To: originTo,
            ChatType: sessionCtx.ChatType,
            CurrentMessageId: currentMessageId,
            ReplyToId: sessionCtx.ReplyToId,
            ThreadLabel: sessionCtx.ThreadLabel,
            MessageThreadId: sessionCtx.MessageThreadId,
            NativeChannelId: sessionCtx.NativeChannelId,
        },
        hasRepliedRef,
    }) ?? {};
    return {
        ...context,
        currentChannelProvider: provider, // guaranteed non-null since threading exists
        currentMessageId: context.currentMessageId ?? currentMessageId,
    };
}
const isBunFetchSocketError = (message) => message ? BUN_FETCH_SOCKET_ERROR_RE.test(message) : false;
exports.isBunFetchSocketError = isBunFetchSocketError;
const formatBunFetchSocketError = (message) => {
    const trimmed = message.trim();
    return [
        "⚠️ LLM connection failed. This could be due to server issues, network problems, or context length exceeded (e.g., with local LLMs like LM Studio). Original error:",
        "```",
        trimmed || "Unknown error",
        "```",
    ].join("\n");
};
exports.formatBunFetchSocketError = formatBunFetchSocketError;
const resolveEnforceFinalTag = (run, provider, model = run.model) => (run.skipProviderRuntimeHints ? false : undefined) ??
    (run.enforceFinalTag ||
        (0, provider_utils_js_1.isReasoningTagProvider)(provider, {
            config: run.config,
            workspaceDir: run.workspaceDir,
            modelId: model,
        }));
exports.resolveEnforceFinalTag = resolveEnforceFinalTag;
function resolveModelFallbackOptions(run) {
    const config = run.config;
    return {
        cfg: config,
        provider: run.provider,
        model: run.model,
        agentDir: run.agentDir,
        fallbacksOverride: (0, agent_scope_js_1.resolveRunModelFallbacksOverride)({
            cfg: config,
            agentId: run.agentId,
            sessionKey: run.sessionKey,
        }),
    };
}
function buildEmbeddedRunBaseParams(params) {
    const config = params.run.config;
    return {
        sessionFile: params.run.sessionFile,
        workspaceDir: params.run.workspaceDir,
        agentDir: params.run.agentDir,
        config,
        skillsSnapshot: params.run.skillsSnapshot,
        ownerNumbers: params.run.ownerNumbers,
        inputProvenance: params.run.inputProvenance,
        senderIsOwner: params.run.senderIsOwner,
        enforceFinalTag: (0, exports.resolveEnforceFinalTag)(params.run, params.provider, params.model),
        silentExpected: params.run.silentExpected,
        provider: params.provider,
        model: params.model,
        ...params.authProfile,
        thinkLevel: params.run.thinkLevel,
        verboseLevel: params.run.verboseLevel,
        reasoningLevel: params.run.reasoningLevel,
        execOverrides: params.run.execOverrides,
        bashElevated: params.run.bashElevated,
        timeoutMs: params.run.timeoutMs,
        runId: params.runId,
        allowTransientCooldownProbe: params.allowTransientCooldownProbe,
    };
}
function buildEmbeddedContextFromTemplate(params) {
    const config = params.run.config;
    return {
        sessionId: params.run.sessionId,
        sessionKey: params.run.sessionKey,
        agentId: params.run.agentId,
        messageProvider: (0, origin_routing_js_1.resolveOriginMessageProvider)({
            originatingChannel: params.sessionCtx.OriginatingChannel,
            provider: params.sessionCtx.Provider,
        }),
        agentAccountId: params.sessionCtx.AccountId,
        messageTo: (0, origin_routing_js_1.resolveOriginMessageTo)({
            originatingTo: params.sessionCtx.OriginatingTo,
            to: params.sessionCtx.To,
        }),
        messageThreadId: params.sessionCtx.MessageThreadId ?? undefined,
        // Provider threading context for tool auto-injection
        ...buildThreadingToolContext({
            sessionCtx: params.sessionCtx,
            config,
            hasRepliedRef: params.hasRepliedRef,
        }),
    };
}
function buildTemplateSenderContext(sessionCtx) {
    return {
        senderId: (0, string_coerce_js_1.normalizeOptionalString)(sessionCtx.SenderId),
        senderName: (0, string_coerce_js_1.normalizeOptionalString)(sessionCtx.SenderName),
        senderUsername: (0, string_coerce_js_1.normalizeOptionalString)(sessionCtx.SenderUsername),
        senderE164: (0, string_coerce_js_1.normalizeOptionalString)(sessionCtx.SenderE164),
    };
}
function buildEmbeddedRunContexts(params) {
    return {
        authProfile: (0, agent_runner_auth_profile_js_1.resolveRunAuthProfile)(params.run, params.provider),
        embeddedContext: buildEmbeddedContextFromTemplate({
            run: params.run,
            sessionCtx: params.sessionCtx,
            hasRepliedRef: params.hasRepliedRef,
        }),
        senderContext: buildTemplateSenderContext(params.sessionCtx),
    };
}
function buildEmbeddedRunExecutionParams(params) {
    const { authProfile, embeddedContext, senderContext } = buildEmbeddedRunContexts(params);
    const runBaseParams = buildEmbeddedRunBaseParams({
        run: params.run,
        provider: params.provider,
        model: params.model,
        runId: params.runId,
        authProfile,
        allowTransientCooldownProbe: params.allowTransientCooldownProbe,
    });
    return {
        embeddedContext,
        senderContext,
        runBaseParams,
    };
}
