"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DEFAULT_TABLE_MODES = void 0;
exports.resolveMarkdownTableMode = resolveMarkdownTableMode;
const index_js_1 = require("../channels/plugins/index.js");
const registry_js_1 = require("../channels/plugins/registry.js");
const runtime_js_1 = require("../plugins/runtime.js");
const account_lookup_js_1 = require("../routing/account-lookup.js");
const session_key_js_1 = require("../routing/session-key.js");
function buildDefaultTableModes() {
    return new Map((0, registry_js_1.listChannelPlugins)()
        .flatMap((plugin) => {
        const defaultMarkdownTableMode = plugin.messaging?.defaultMarkdownTableMode;
        return defaultMarkdownTableMode ? [[plugin.id, defaultMarkdownTableMode]] : [];
    })
        .toSorted(([left], [right]) => left.localeCompare(right)));
}
let cachedDefaultTableModes = null;
let cachedDefaultTableModesRegistryVersion = null;
function getDefaultTableModes() {
    const registryVersion = (0, runtime_js_1.getActivePluginChannelRegistryVersion)();
    if (!cachedDefaultTableModes || cachedDefaultTableModesRegistryVersion !== registryVersion) {
        cachedDefaultTableModes = buildDefaultTableModes();
        cachedDefaultTableModesRegistryVersion = registryVersion;
    }
    return cachedDefaultTableModes;
}
const EMPTY_DEFAULT_TABLE_MODES = new Map();
function bindDefaultTableModesMethod(value) {
    if (typeof value !== "function") {
        return value;
    }
    return value.bind(getDefaultTableModes());
}
exports.DEFAULT_TABLE_MODES = new Proxy(EMPTY_DEFAULT_TABLE_MODES, {
    get(_target, prop, _receiver) {
        return bindDefaultTableModesMethod(Reflect.get(getDefaultTableModes(), prop));
    },
});
const isMarkdownTableMode = (value) => value === "off" || value === "bullets" || value === "code" || value === "block";
function resolveMarkdownModeFromSection(section, accountId) {
    if (!section) {
        return undefined;
    }
    const normalizedAccountId = (0, session_key_js_1.normalizeAccountId)(accountId);
    const accounts = section.accounts;
    if (accounts && typeof accounts === "object") {
        const match = (0, account_lookup_js_1.resolveAccountEntry)(accounts, normalizedAccountId);
        const matchMode = match?.markdown?.tables;
        if (isMarkdownTableMode(matchMode)) {
            return matchMode;
        }
    }
    const sectionMode = section.markdown?.tables;
    return isMarkdownTableMode(sectionMode) ? sectionMode : undefined;
}
function resolveMarkdownTableMode(params) {
    const channel = (0, index_js_1.normalizeChannelId)(params.channel);
    const defaultMode = channel ? (getDefaultTableModes().get(channel) ?? "code") : "code";
    if (!channel || !params.cfg) {
        return defaultMode;
    }
    const channelsConfig = params.cfg.channels;
    const section = (channelsConfig?.[channel] ??
        params.cfg?.[channel]);
    const resolved = resolveMarkdownModeFromSection(section, params.accountId) ?? defaultMode;
    // "block" stays schema-valid for the shared markdown seam, but this PR
    // keeps runtime delivery on safe text rendering until Slack send support lands.
    return resolved === "block" ? "code" : resolved;
}
