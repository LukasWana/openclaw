"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.asResolvedSourceConfig = asResolvedSourceConfig;
exports.asRuntimeConfig = asRuntimeConfig;
exports.materializeRuntimeConfig = materializeRuntimeConfig;
const defaults_js_1 = require("./defaults.js");
const normalize_exec_safe_bin_js_1 = require("./normalize-exec-safe-bin.js");
const normalize_paths_js_1 = require("./normalize-paths.js");
const MATERIALIZATION_PROFILES = {
    load: {
        includeCompactionDefaults: true,
        includeContextPruningDefaults: true,
        includeLoggingDefaults: true,
        normalizePaths: true,
    },
    missing: {
        includeCompactionDefaults: true,
        includeContextPruningDefaults: true,
        includeLoggingDefaults: false,
        normalizePaths: false,
    },
    snapshot: {
        includeCompactionDefaults: false,
        includeContextPruningDefaults: false,
        includeLoggingDefaults: true,
        normalizePaths: true,
    },
};
function asResolvedSourceConfig(config) {
    return config;
}
function asRuntimeConfig(config) {
    return config;
}
function materializeRuntimeConfig(config, mode) {
    const profile = MATERIALIZATION_PROFILES[mode];
    let next = (0, defaults_js_1.applyMessageDefaults)(config);
    if (profile.includeLoggingDefaults) {
        next = (0, defaults_js_1.applyLoggingDefaults)(next);
    }
    next = (0, defaults_js_1.applySessionDefaults)(next);
    next = (0, defaults_js_1.applyAgentDefaults)(next);
    if (profile.includeContextPruningDefaults) {
        next = (0, defaults_js_1.applyContextPruningDefaults)(next);
    }
    if (profile.includeCompactionDefaults) {
        next = (0, defaults_js_1.applyCompactionDefaults)(next);
    }
    next = (0, defaults_js_1.applyModelDefaults)(next);
    next = (0, defaults_js_1.applyTalkConfigNormalization)(next);
    if (profile.normalizePaths) {
        (0, normalize_paths_js_1.normalizeConfigPaths)(next);
    }
    (0, normalize_exec_safe_bin_js_1.normalizeExecSafeBinProfilesInConfig)(next);
    return asRuntimeConfig(next);
}
