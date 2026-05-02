"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveOutboundTargetWithPlugin = resolveOutboundTargetWithPlugin;
const channel_config_helpers_1 = require("openclaw/plugin-sdk/channel-config-helpers");
const command_format_js_1 = require("../../cli/command-format.js");
const message_channel_constants_js_1 = require("../../utils/message-channel-constants.js");
const target_errors_js_1 = require("./target-errors.js");
function buildWebChatDeliveryError() {
    return new Error(`Delivering to WebChat is not supported via \`${(0, command_format_js_1.formatCliCommand)("openclaw agent")}\`; use WhatsApp/Telegram or run with --deliver=false.`);
}
function resolveOutboundTargetWithPlugin(params) {
    if (params.target.channel === message_channel_constants_js_1.INTERNAL_MESSAGE_CHANNEL) {
        return {
            ok: false,
            error: buildWebChatDeliveryError(),
        };
    }
    const plugin = params.plugin;
    if (!plugin) {
        return params.onMissingPlugin?.();
    }
    const allowFromRaw = params.target.allowFrom ??
        (params.target.cfg && plugin.config.resolveAllowFrom
            ? plugin.config.resolveAllowFrom({
                cfg: params.target.cfg,
                accountId: params.target.accountId ?? undefined,
            })
            : undefined);
    const allowFrom = allowFromRaw ? (0, channel_config_helpers_1.mapAllowFromEntries)(allowFromRaw) : undefined;
    const effectiveTo = params.target.to?.trim() ||
        (params.target.cfg && plugin.config.resolveDefaultTo
            ? plugin.config.resolveDefaultTo({
                cfg: params.target.cfg,
                accountId: params.target.accountId ?? undefined,
            })
            : undefined);
    const resolveTarget = plugin.outbound?.resolveTarget;
    if (resolveTarget) {
        return resolveTarget({
            cfg: params.target.cfg,
            to: effectiveTo,
            allowFrom,
            accountId: params.target.accountId ?? undefined,
            mode: params.target.mode ?? "explicit",
        });
    }
    if (effectiveTo) {
        return { ok: true, to: effectiveTo };
    }
    const hint = plugin.messaging?.targetResolver?.hint;
    return {
        ok: false,
        error: (0, target_errors_js_1.missingTargetError)(plugin.meta.label ?? params.target.channel, hint),
    };
}
