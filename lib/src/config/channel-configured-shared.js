"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveChannelConfigRecord = resolveChannelConfigRecord;
exports.hasMeaningfulChannelConfigShallow = hasMeaningfulChannelConfigShallow;
exports.isStaticallyChannelConfigured = isStaticallyChannelConfigured;
const channel_target_js_1 = require("../infra/outbound/channel-target.js");
const utils_js_1 = require("../utils.js");
const STATIC_ENV_RULES = {
    discord: ["DISCORD_BOT_TOKEN"],
    slack: ["SLACK_BOT_TOKEN"],
    telegram: ["TELEGRAM_BOT_TOKEN"],
    irc: (env) => (0, channel_target_js_1.hasNonEmptyString)(env.IRC_HOST) && (0, channel_target_js_1.hasNonEmptyString)(env.IRC_NICK),
};
function resolveChannelConfigRecord(cfg, channelId) {
    const channels = cfg.channels;
    const entry = channels?.[channelId];
    return (0, utils_js_1.isRecord)(entry) ? entry : null;
}
function hasMeaningfulChannelConfigShallow(value) {
    if (!(0, utils_js_1.isRecord)(value)) {
        return false;
    }
    return Object.keys(value).some((key) => key !== "enabled");
}
function isStaticallyChannelConfigured(cfg, channelId, env = process.env) {
    const staticRule = STATIC_ENV_RULES[channelId];
    if (Array.isArray(staticRule)) {
        for (const envVar of staticRule) {
            if ((0, channel_target_js_1.hasNonEmptyString)(env[envVar])) {
                return true;
            }
        }
    }
    else if (staticRule?.(env)) {
        return true;
    }
    return hasMeaningfulChannelConfigShallow(resolveChannelConfigRecord(cfg, channelId));
}
