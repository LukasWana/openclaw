"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.toolsEffectiveHandlers = void 0;
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const method_scopes_js_1 = require("../method-scopes.js");
const index_js_1 = require("../protocol/index.js");
const tools_effective_runtime_js_1 = require("./tools-effective.runtime.js");
function resolveRequestedAgentIdOrRespondError(params) {
    const knownAgents = (0, tools_effective_runtime_js_1.listAgentIds)(params.cfg);
    const requestedAgentId = (0, string_coerce_js_1.normalizeOptionalString)(params.rawAgentId) ?? "";
    if (!requestedAgentId) {
        return undefined;
    }
    if (!knownAgents.includes(requestedAgentId)) {
        params.respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, `unknown agent id "${requestedAgentId}"`));
        return null;
    }
    return requestedAgentId;
}
function resolveTrustedToolsEffectiveContext(params) {
    const loaded = (0, tools_effective_runtime_js_1.loadSessionEntry)(params.sessionKey);
    if (!loaded.entry) {
        params.respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, `unknown session key "${params.sessionKey}"`));
        return null;
    }
    const sessionAgentId = (0, tools_effective_runtime_js_1.resolveSessionAgentId)({
        sessionKey: loaded.canonicalKey ?? params.sessionKey,
        config: loaded.cfg,
    });
    if (params.requestedAgentId && params.requestedAgentId !== sessionAgentId) {
        params.respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, `agent id "${params.requestedAgentId}" does not match session agent "${sessionAgentId}"`));
        return null;
    }
    const delivery = (0, tools_effective_runtime_js_1.deliveryContextFromSession)(loaded.entry);
    const resolvedModel = (0, tools_effective_runtime_js_1.resolveSessionModelRef)(loaded.cfg, loaded.entry, sessionAgentId);
    return {
        cfg: loaded.cfg,
        agentId: sessionAgentId,
        senderIsOwner: params.senderIsOwner,
        modelProvider: resolvedModel.provider,
        modelId: resolvedModel.model,
        messageProvider: delivery?.channel ??
            loaded.entry.lastChannel ??
            loaded.entry.channel ??
            loaded.entry.origin?.provider,
        accountId: delivery?.accountId ?? loaded.entry.lastAccountId ?? loaded.entry.origin?.accountId,
        currentChannelId: delivery?.to,
        currentThreadTs: delivery?.threadId != null
            ? String(delivery.threadId)
            : loaded.entry.lastThreadId != null
                ? String(loaded.entry.lastThreadId)
                : loaded.entry.origin?.threadId != null
                    ? String(loaded.entry.origin.threadId)
                    : undefined,
        groupId: loaded.entry.groupId,
        groupChannel: loaded.entry.groupChannel,
        groupSpace: loaded.entry.space,
        replyToMode: (0, tools_effective_runtime_js_1.resolveReplyToMode)(loaded.cfg, delivery?.channel ??
            loaded.entry.lastChannel ??
            loaded.entry.channel ??
            loaded.entry.origin?.provider, delivery?.accountId ?? loaded.entry.lastAccountId ?? loaded.entry.origin?.accountId, loaded.entry.chatType ?? loaded.entry.origin?.chatType),
    };
}
exports.toolsEffectiveHandlers = {
    "tools.effective": ({ params, respond, client }) => {
        if (!(0, index_js_1.validateToolsEffectiveParams)(params)) {
            respond(false, undefined, (0, index_js_1.errorShape)(index_js_1.ErrorCodes.INVALID_REQUEST, `invalid tools.effective params: ${(0, index_js_1.formatValidationErrors)(index_js_1.validateToolsEffectiveParams.errors)}`));
            return;
        }
        const cfg = (0, tools_effective_runtime_js_1.loadConfig)();
        const requestedAgentId = resolveRequestedAgentIdOrRespondError({
            rawAgentId: params.agentId,
            cfg,
            respond,
        });
        if (requestedAgentId === null) {
            return;
        }
        const trustedContext = resolveTrustedToolsEffectiveContext({
            sessionKey: params.sessionKey,
            requestedAgentId,
            senderIsOwner: Array.isArray(client?.connect?.scopes)
                ? client.connect.scopes.includes(method_scopes_js_1.ADMIN_SCOPE)
                : false,
            respond,
        });
        if (!trustedContext) {
            return;
        }
        respond(true, (0, tools_effective_runtime_js_1.resolveEffectiveToolInventory)({
            cfg: trustedContext.cfg,
            agentId: trustedContext.agentId,
            sessionKey: params.sessionKey,
            messageProvider: trustedContext.messageProvider,
            modelProvider: trustedContext.modelProvider,
            modelId: trustedContext.modelId,
            senderIsOwner: trustedContext.senderIsOwner,
            currentChannelId: trustedContext.currentChannelId,
            currentThreadTs: trustedContext.currentThreadTs,
            accountId: trustedContext.accountId,
            groupId: trustedContext.groupId,
            groupChannel: trustedContext.groupChannel,
            groupSpace: trustedContext.groupSpace,
            replyToMode: trustedContext.replyToMode,
        }), undefined);
    },
};
