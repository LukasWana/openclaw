"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizeMessageActionInput = normalizeMessageActionInput;
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const message_channel_js_1 = require("../../utils/message-channel.js");
const channel_target_js_1 = require("./channel-target.js");
const message_action_spec_js_1 = require("./message-action-spec.js");
function normalizeMessageActionInput(params) {
    const normalizedArgs = { ...params.args };
    const { action, toolContext } = params;
    const explicitChannel = (0, string_coerce_js_1.normalizeOptionalString)(normalizedArgs.channel) ?? "";
    const inferredChannel = explicitChannel || (0, message_channel_js_1.normalizeMessageChannel)(toolContext?.currentChannelProvider) || "";
    const explicitTarget = (0, string_coerce_js_1.normalizeOptionalString)(normalizedArgs.target) ?? "";
    const hasLegacyTargetFields = typeof normalizedArgs.to === "string" || typeof normalizedArgs.channelId === "string";
    const hasLegacyTarget = ((0, string_coerce_js_1.normalizeOptionalString)(normalizedArgs.to) ?? "").length > 0 ||
        ((0, string_coerce_js_1.normalizeOptionalString)(normalizedArgs.channelId) ?? "").length > 0;
    if (explicitTarget && hasLegacyTargetFields) {
        delete normalizedArgs.to;
        delete normalizedArgs.channelId;
    }
    if (!explicitTarget &&
        !hasLegacyTarget &&
        (0, message_action_spec_js_1.actionRequiresTarget)(action) &&
        !(0, message_action_spec_js_1.actionHasTarget)(action, normalizedArgs, { channel: inferredChannel })) {
        const inferredTarget = (0, string_coerce_js_1.normalizeOptionalString)(toolContext?.currentChannelId);
        if (inferredTarget) {
            normalizedArgs.target = inferredTarget;
        }
    }
    if (!explicitTarget && (0, message_action_spec_js_1.actionRequiresTarget)(action) && hasLegacyTarget) {
        const legacyTo = (0, string_coerce_js_1.normalizeOptionalString)(normalizedArgs.to) ?? "";
        const legacyChannelId = (0, string_coerce_js_1.normalizeOptionalString)(normalizedArgs.channelId) ?? "";
        const legacyTarget = legacyTo || legacyChannelId;
        if (legacyTarget) {
            normalizedArgs.target = legacyTarget;
            delete normalizedArgs.to;
            delete normalizedArgs.channelId;
        }
    }
    if (!explicitChannel) {
        if (inferredChannel && (0, message_channel_js_1.isDeliverableMessageChannel)(inferredChannel)) {
            normalizedArgs.channel = inferredChannel;
        }
    }
    (0, channel_target_js_1.applyTargetToParams)({ action, args: normalizedArgs });
    if ((0, message_action_spec_js_1.actionRequiresTarget)(action) &&
        !(0, message_action_spec_js_1.actionHasTarget)(action, normalizedArgs, { channel: inferredChannel })) {
        throw new Error(`Action ${action} requires a target.`);
    }
    return normalizedArgs;
}
