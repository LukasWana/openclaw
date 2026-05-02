"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DEV_BRANCH = exports.DEFAULT_GIT_CHANNEL = exports.DEFAULT_PACKAGE_CHANNEL = void 0;
exports.normalizeUpdateChannel = normalizeUpdateChannel;
exports.channelToNpmTag = channelToNpmTag;
exports.isBetaTag = isBetaTag;
exports.isStableTag = isStableTag;
exports.resolveEffectiveUpdateChannel = resolveEffectiveUpdateChannel;
exports.formatUpdateChannelLabel = formatUpdateChannelLabel;
exports.resolveUpdateChannelDisplay = resolveUpdateChannelDisplay;
const string_coerce_js_1 = require("../shared/string-coerce.js");
exports.DEFAULT_PACKAGE_CHANNEL = "stable";
exports.DEFAULT_GIT_CHANNEL = "dev";
exports.DEV_BRANCH = "main";
function normalizeUpdateChannel(value) {
    const normalized = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(value);
    if (!normalized) {
        return null;
    }
    if (normalized === "stable" || normalized === "beta" || normalized === "dev") {
        return normalized;
    }
    return null;
}
function channelToNpmTag(channel) {
    if (channel === "beta") {
        return "beta";
    }
    if (channel === "dev") {
        return "dev";
    }
    return "latest";
}
function isBetaTag(tag) {
    return /(?:^|[.-])beta(?:[.-]|$)/i.test(tag);
}
function isStableTag(tag) {
    return !isBetaTag(tag);
}
function resolveEffectiveUpdateChannel(params) {
    if (params.configChannel) {
        return { channel: params.configChannel, source: "config" };
    }
    if (params.installKind === "git") {
        const tag = params.git?.tag;
        if (tag) {
            return { channel: isBetaTag(tag) ? "beta" : "stable", source: "git-tag" };
        }
        const branch = params.git?.branch;
        if (branch && branch !== "HEAD") {
            return { channel: "dev", source: "git-branch" };
        }
        return { channel: exports.DEFAULT_GIT_CHANNEL, source: "default" };
    }
    if (params.installKind === "package") {
        return { channel: exports.DEFAULT_PACKAGE_CHANNEL, source: "default" };
    }
    return { channel: exports.DEFAULT_PACKAGE_CHANNEL, source: "default" };
}
function formatUpdateChannelLabel(params) {
    if (params.source === "config") {
        return `${params.channel} (config)`;
    }
    if (params.source === "git-tag") {
        return params.gitTag ? `${params.channel} (${params.gitTag})` : `${params.channel} (tag)`;
    }
    if (params.source === "git-branch") {
        return params.gitBranch
            ? `${params.channel} (${params.gitBranch})`
            : `${params.channel} (branch)`;
    }
    return `${params.channel} (default)`;
}
function resolveUpdateChannelDisplay(params) {
    const channelInfo = resolveEffectiveUpdateChannel({
        configChannel: params.configChannel,
        installKind: params.installKind,
        git: params.gitTag || params.gitBranch
            ? { tag: params.gitTag ?? null, branch: params.gitBranch ?? null }
            : undefined,
    });
    return {
        channel: channelInfo.channel,
        source: channelInfo.source,
        label: formatUpdateChannelLabel({
            channel: channelInfo.channel,
            source: channelInfo.source,
            gitTag: params.gitTag ?? null,
            gitBranch: params.gitBranch ?? null,
        }),
    };
}
