"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CHANNEL_TARGETS_DESCRIPTION = exports.CHANNEL_TARGET_DESCRIPTION = exports.hasNonEmptyString = void 0;
exports.applyTargetToParams = applyTargetToParams;
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const message_action_spec_js_1 = require("./message-action-spec.js");
exports.hasNonEmptyString = string_coerce_js_1.hasNonEmptyString;
exports.CHANNEL_TARGET_DESCRIPTION = "Recipient/channel: E.164 for WhatsApp/Signal, Telegram chat id/@username, Discord/Slack channel/user, or iMessage handle/chat_id";
exports.CHANNEL_TARGETS_DESCRIPTION = "Recipient/channel targets (same format as --target); accepts ids or names when the directory is available.";
function applyTargetToParams(params) {
    const target = (0, string_coerce_js_1.normalizeOptionalString)(params.args.target) ?? "";
    const hasLegacyTo = (0, exports.hasNonEmptyString)(params.args.to);
    const hasLegacyChannelId = (0, exports.hasNonEmptyString)(params.args.channelId);
    const mode = message_action_spec_js_1.MESSAGE_ACTION_TARGET_MODE[params.action] ?? "none";
    if (mode !== "none") {
        if (hasLegacyTo || hasLegacyChannelId) {
            throw new Error("Use `target` instead of `to`/`channelId`.");
        }
    }
    else if (hasLegacyTo) {
        throw new Error("Use `target` for actions that accept a destination.");
    }
    if (!target) {
        return;
    }
    if (mode === "channelId") {
        params.args.channelId = target;
        return;
    }
    if (mode === "to") {
        params.args.to = target;
        return;
    }
    throw new Error(`Action ${params.action} does not accept a target.`);
}
