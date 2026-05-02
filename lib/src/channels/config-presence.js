"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.hasMeaningfulChannelConfig = hasMeaningfulChannelConfig;
exports.listPotentialConfiguredChannelIds = listPotentialConfiguredChannelIds;
exports.hasPotentialConfiguredChannels = hasPotentialConfiguredChannels;
const node_fs_1 = __importDefault(require("node:fs"));
const node_os_1 = __importDefault(require("node:os"));
const persisted_auth_state_js_1 = require("../channels/plugins/persisted-auth-state.js");
const paths_js_1 = require("../config/paths.js");
const channel_target_js_1 = require("../infra/outbound/channel-target.js");
const utils_js_1 = require("../utils.js");
const bundled_ids_js_1 = require("./plugins/bundled-ids.js");
const IGNORED_CHANNEL_CONFIG_KEYS = new Set(["defaults", "modelByChannel"]);
function hasMeaningfulChannelConfig(value) {
    if (!(0, utils_js_1.isRecord)(value)) {
        return false;
    }
    return Object.keys(value).some((key) => key !== "enabled");
}
function listChannelEnvPrefixes(channelIds) {
    return channelIds.map((channelId) => [
        `${channelId.replace(/[^a-z0-9]+/gi, "_").toUpperCase()}_`,
        channelId,
    ]);
}
function hasPersistedChannelState(env) {
    return node_fs_1.default.existsSync((0, paths_js_1.resolveStateDir)(env, node_os_1.default.homedir));
}
let persistedAuthStateChannelIds = null;
function listPersistedAuthStateChannelIds(options) {
    const override = options.persistedAuthStateProbe?.listChannelIds();
    if (override) {
        return override;
    }
    if (persistedAuthStateChannelIds) {
        return persistedAuthStateChannelIds;
    }
    persistedAuthStateChannelIds = (0, persisted_auth_state_js_1.listBundledChannelIdsWithPersistedAuthState)();
    return persistedAuthStateChannelIds;
}
function hasPersistedAuthState(params) {
    const override = params.options.persistedAuthStateProbe;
    if (override) {
        return override.hasState(params);
    }
    return (0, persisted_auth_state_js_1.hasBundledChannelPersistedAuthState)(params);
}
function listPotentialConfiguredChannelIds(cfg, env = process.env, options = {}) {
    const configuredChannelIds = new Set();
    const channelIds = (0, bundled_ids_js_1.listBundledChannelPluginIds)();
    const channelEnvPrefixes = listChannelEnvPrefixes(channelIds);
    const channels = (0, utils_js_1.isRecord)(cfg.channels) ? cfg.channels : null;
    if (channels) {
        for (const [key, value] of Object.entries(channels)) {
            if (IGNORED_CHANNEL_CONFIG_KEYS.has(key)) {
                continue;
            }
            if (hasMeaningfulChannelConfig(value)) {
                configuredChannelIds.add(key);
            }
        }
    }
    for (const [key, value] of Object.entries(env)) {
        if (!(0, channel_target_js_1.hasNonEmptyString)(value)) {
            continue;
        }
        for (const [prefix, channelId] of channelEnvPrefixes) {
            if (key.startsWith(prefix)) {
                configuredChannelIds.add(channelId);
            }
        }
    }
    if (options.includePersistedAuthState !== false && hasPersistedChannelState(env)) {
        for (const channelId of listPersistedAuthStateChannelIds(options)) {
            if (hasPersistedAuthState({ channelId, cfg, env, options })) {
                configuredChannelIds.add(channelId);
            }
        }
    }
    return [...configuredChannelIds];
}
function hasEnvConfiguredChannel(cfg, env, options = {}) {
    const channelIds = (0, bundled_ids_js_1.listBundledChannelPluginIds)();
    const channelEnvPrefixes = listChannelEnvPrefixes(channelIds);
    for (const [key, value] of Object.entries(env)) {
        if (!(0, channel_target_js_1.hasNonEmptyString)(value)) {
            continue;
        }
        if (channelEnvPrefixes.some(([prefix]) => key.startsWith(prefix))) {
            return true;
        }
    }
    if (options.includePersistedAuthState === false || !hasPersistedChannelState(env)) {
        return false;
    }
    return listPersistedAuthStateChannelIds(options).some((channelId) => hasPersistedAuthState({ channelId, cfg, env, options }));
}
function hasPotentialConfiguredChannels(cfg, env = process.env, options = {}) {
    const channels = (0, utils_js_1.isRecord)(cfg?.channels) ? cfg.channels : null;
    if (channels) {
        for (const [key, value] of Object.entries(channels)) {
            if (IGNORED_CHANNEL_CONFIG_KEYS.has(key)) {
                continue;
            }
            if (hasMeaningfulChannelConfig(value)) {
                return true;
            }
        }
    }
    return hasEnvConfiguredChannel(cfg ?? {}, env, options);
}
