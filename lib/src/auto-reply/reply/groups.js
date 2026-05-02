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
exports.resolveGroupRequireMention = resolveGroupRequireMention;
exports.defaultGroupActivation = defaultGroupActivation;
exports.buildGroupChatContext = buildGroupChatContext;
exports.buildGroupIntro = buildGroupIntro;
const group_policy_js_1 = require("../../config/group-policy.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const message_channel_js_1 = require("../../utils/message-channel.js");
const group_activation_js_1 = require("../group-activation.js");
const group_id_js_1 = require("./group-id.js");
let groupsRuntimePromise = null;
function loadGroupsRuntime() {
    groupsRuntimePromise ?? (groupsRuntimePromise = Promise.resolve().then(() => __importStar(require("./groups.runtime.js"))));
    return groupsRuntimePromise;
}
async function resolveRuntimeChannelId(raw) {
    const normalized = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(raw);
    if (!normalized) {
        return null;
    }
    const { getChannelPlugin, normalizeChannelId } = await loadGroupsRuntime();
    try {
        if (getChannelPlugin(normalized)) {
            return normalized;
        }
    }
    catch {
        // Plugin registry may not be initialized in shared/test contexts.
    }
    try {
        return normalizeChannelId(raw) ?? normalized;
    }
    catch {
        return normalized;
    }
}
async function resolveGroupRequireMention(params) {
    const { cfg, ctx, groupResolution } = params;
    const rawChannel = groupResolution?.channel ?? (0, string_coerce_js_1.normalizeOptionalString)(ctx.Provider);
    const channel = await resolveRuntimeChannelId(rawChannel);
    if (!channel) {
        return true;
    }
    const rawGroupId = (ctx.From ?? "").trim();
    const groupId = groupResolution?.id ?? (0, group_id_js_1.extractExplicitGroupId)(rawGroupId) ?? (rawGroupId || undefined);
    const groupChannel = (0, string_coerce_js_1.normalizeOptionalString)(ctx.GroupChannel) ?? (0, string_coerce_js_1.normalizeOptionalString)(ctx.GroupSubject);
    const groupSpace = (0, string_coerce_js_1.normalizeOptionalString)(ctx.GroupSpace);
    let requireMention;
    const runtime = await loadGroupsRuntime();
    try {
        requireMention = runtime.getChannelPlugin(channel)?.groups?.resolveRequireMention?.({
            cfg,
            groupId,
            groupChannel,
            groupSpace,
            accountId: ctx.AccountId,
        });
    }
    catch {
        requireMention = undefined;
    }
    if (typeof requireMention === "boolean") {
        return requireMention;
    }
    return (0, group_policy_js_1.resolveChannelGroupRequireMention)({
        cfg,
        channel,
        groupId,
        accountId: ctx.AccountId,
    });
}
function defaultGroupActivation(requireMention) {
    return !requireMention ? "always" : "mention";
}
function resolveProviderLabel(rawProvider) {
    const providerKey = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(rawProvider) ?? "";
    if (!providerKey) {
        return "chat";
    }
    if ((0, message_channel_js_1.isInternalMessageChannel)(providerKey)) {
        return "WebChat";
    }
    const labels = {
        imessage: "iMessage",
        whatsapp: "WhatsApp",
    };
    const label = labels[providerKey];
    if (label) {
        return label;
    }
    return `${providerKey.at(0)?.toUpperCase() ?? ""}${providerKey.slice(1)}`;
}
function buildGroupChatContext(params) {
    const subject = (0, string_coerce_js_1.normalizeOptionalString)(params.sessionCtx.GroupSubject);
    const members = (0, string_coerce_js_1.normalizeOptionalString)(params.sessionCtx.GroupMembers);
    const providerLabel = resolveProviderLabel(params.sessionCtx.Provider);
    const lines = [];
    if (subject) {
        lines.push(`You are in the ${providerLabel} group chat "${subject}".`);
    }
    else {
        lines.push(`You are in a ${providerLabel} group chat.`);
    }
    if (members) {
        lines.push(`Participants: ${members}.`);
    }
    lines.push("Your replies are automatically sent to this group chat. Do not use the message tool to send to this same group - just reply normally.");
    return lines.join(" ");
}
function buildGroupIntro(params) {
    const activation = (0, group_activation_js_1.normalizeGroupActivation)(params.sessionEntry?.groupActivation) ?? params.defaultActivation;
    const activationLine = activation === "always"
        ? "Activation: always-on (you receive every group message)."
        : "Activation: trigger-only (you are invoked only when explicitly mentioned; recent context may be included).";
    const silenceLine = activation === "always"
        ? `If no response is needed, reply with exactly "${params.silentToken}" (and nothing else) so OpenClaw stays silent. Do not add any other words, punctuation, tags, markdown/code blocks, or explanations.`
        : undefined;
    const cautionLine = activation === "always"
        ? "Be extremely selective: reply only when directly addressed or clearly helpful. Otherwise stay silent."
        : undefined;
    const lurkLine = "Be a good group participant: mostly lurk and follow the conversation; reply only when directly addressed or you can add clear value. Emoji reactions are welcome when available.";
    const styleLine = "Write like a human. Avoid Markdown tables. Minimize empty lines and use normal chat conventions, not document-style spacing. Don't type literal \\n sequences; use real line breaks sparingly.";
    return [activationLine, silenceLine, cautionLine, lurkLine, styleLine]
        .filter(Boolean)
        .join(" ")
        .concat(" Address the specific sender noted in the message context.");
}
