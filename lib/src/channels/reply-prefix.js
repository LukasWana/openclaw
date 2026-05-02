"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createReplyPrefixContext = createReplyPrefixContext;
exports.createReplyPrefixOptions = createReplyPrefixOptions;
const identity_js_1 = require("../agents/identity.js");
const response_prefix_template_js_1 = require("../auto-reply/reply/response-prefix-template.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
function createReplyPrefixContext(params) {
    const { cfg, agentId } = params;
    const prefixContext = {
        identityName: (0, string_coerce_js_1.normalizeOptionalString)((0, identity_js_1.resolveAgentIdentity)(cfg, agentId)?.name),
    };
    const onModelSelected = (ctx) => {
        // Mutate the object directly instead of reassigning to ensure closures see updates.
        prefixContext.provider = ctx.provider;
        prefixContext.model = (0, response_prefix_template_js_1.extractShortModelName)(ctx.model);
        prefixContext.modelFull = `${ctx.provider}/${ctx.model}`;
        prefixContext.thinkingLevel = ctx.thinkLevel ?? "off";
    };
    return {
        prefixContext,
        responsePrefix: (0, identity_js_1.resolveEffectiveMessagesConfig)(cfg, agentId, {
            channel: params.channel,
            accountId: params.accountId,
        }).responsePrefix,
        responsePrefixContextProvider: () => prefixContext,
        onModelSelected,
    };
}
function createReplyPrefixOptions(params) {
    const { responsePrefix, responsePrefixContextProvider, onModelSelected } = createReplyPrefixContext(params);
    return {
        responsePrefix,
        responsePrefixContextProvider,
        onModelSelected,
    };
}
