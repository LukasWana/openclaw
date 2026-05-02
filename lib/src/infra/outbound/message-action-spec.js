"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.MESSAGE_ACTION_TARGET_MODE = void 0;
exports.actionRequiresTarget = actionRequiresTarget;
exports.actionHasTarget = actionHasTarget;
const bootstrap_registry_js_1 = require("../../channels/plugins/bootstrap-registry.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
exports.MESSAGE_ACTION_TARGET_MODE = {
    send: "to",
    broadcast: "none",
    poll: "to",
    "poll-vote": "to",
    react: "to",
    reactions: "to",
    read: "to",
    edit: "to",
    unsend: "to",
    reply: "to",
    sendWithEffect: "to",
    renameGroup: "to",
    setGroupIcon: "to",
    addParticipant: "to",
    removeParticipant: "to",
    leaveGroup: "to",
    sendAttachment: "to",
    delete: "to",
    pin: "to",
    unpin: "to",
    "list-pins": "to",
    permissions: "to",
    "thread-create": "to",
    "thread-list": "none",
    "thread-reply": "to",
    search: "none",
    sticker: "to",
    "sticker-search": "none",
    "member-info": "none",
    "role-info": "none",
    "emoji-list": "none",
    "emoji-upload": "none",
    "sticker-upload": "none",
    "role-add": "none",
    "role-remove": "none",
    "channel-info": "channelId",
    "channel-list": "none",
    "channel-create": "none",
    "channel-edit": "channelId",
    "channel-delete": "channelId",
    "channel-move": "channelId",
    "category-create": "none",
    "category-edit": "none",
    "category-delete": "none",
    "topic-create": "to",
    "topic-edit": "to",
    "voice-status": "none",
    "event-list": "none",
    "event-create": "none",
    timeout: "none",
    kick: "none",
    ban: "none",
    "set-profile": "none",
    "set-presence": "none",
    "download-file": "none",
    "upload-file": "to",
};
const ACTION_TARGET_ALIASES = {
    unsend: { aliases: ["messageId"] },
    edit: { aliases: ["messageId"] },
    react: { aliases: ["chatGuid", "chatIdentifier", "chatId"] },
    renameGroup: { aliases: ["chatGuid", "chatIdentifier", "chatId"] },
    setGroupIcon: { aliases: ["chatGuid", "chatIdentifier", "chatId"] },
    addParticipant: { aliases: ["chatGuid", "chatIdentifier", "chatId"] },
    removeParticipant: { aliases: ["chatGuid", "chatIdentifier", "chatId"] },
    leaveGroup: { aliases: ["chatGuid", "chatIdentifier", "chatId"] },
};
function listActionTargetAliasSpecs(action, channel) {
    const specs = [];
    const coreSpec = ACTION_TARGET_ALIASES[action];
    if (coreSpec) {
        specs.push(coreSpec);
    }
    const normalizedChannel = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(channel);
    if (!normalizedChannel) {
        return specs;
    }
    const plugin = (0, bootstrap_registry_js_1.getBootstrapChannelPlugin)(normalizedChannel);
    const channelSpec = plugin?.actions?.messageActionTargetAliases?.[action];
    if (channelSpec) {
        specs.push(channelSpec);
    }
    return specs;
}
function actionRequiresTarget(action) {
    return exports.MESSAGE_ACTION_TARGET_MODE[action] !== "none";
}
function actionHasTarget(action, params, options) {
    const to = (0, string_coerce_js_1.normalizeOptionalString)(params.to) ?? "";
    if (to) {
        return true;
    }
    const channelId = (0, string_coerce_js_1.normalizeOptionalString)(params.channelId) ?? "";
    if (channelId) {
        return true;
    }
    const specs = listActionTargetAliasSpecs(action, options?.channel);
    if (specs.length === 0) {
        return false;
    }
    return specs.some((spec) => spec.aliases.some((alias) => {
        const value = params[alias];
        if (typeof value === "string") {
            return Boolean((0, string_coerce_js_1.normalizeOptionalString)(value));
        }
        if (typeof value === "number") {
            return Number.isFinite(value);
        }
        return false;
    }));
}
