"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveHookConfig = exports.resolveRuntimePlatform = exports.resolveConfigPath = exports.hasBinary = void 0;
exports.isConfigPathTruthy = isConfigPathTruthy;
exports.shouldIncludeHook = shouldIncludeHook;
const config_eval_js_1 = require("../shared/config-eval.js");
Object.defineProperty(exports, "hasBinary", { enumerable: true, get: function () { return config_eval_js_1.hasBinary; } });
Object.defineProperty(exports, "resolveConfigPath", { enumerable: true, get: function () { return config_eval_js_1.resolveConfigPath; } });
Object.defineProperty(exports, "resolveRuntimePlatform", { enumerable: true, get: function () { return config_eval_js_1.resolveRuntimePlatform; } });
const policy_js_1 = require("./policy.js");
Object.defineProperty(exports, "resolveHookConfig", { enumerable: true, get: function () { return policy_js_1.resolveHookConfig; } });
const DEFAULT_CONFIG_VALUES = {
    "browser.enabled": true,
    "browser.evaluateEnabled": true,
    "workspace.dir": true,
};
function isConfigPathTruthy(config, pathStr) {
    return (0, config_eval_js_1.isConfigPathTruthyWithDefaults)(config, pathStr, DEFAULT_CONFIG_VALUES);
}
function evaluateHookRuntimeEligibility(params) {
    const { entry, config, hookConfig, eligibility } = params;
    const remote = eligibility?.remote;
    const base = {
        os: entry.metadata?.os,
        remotePlatforms: remote?.platforms,
        always: entry.metadata?.always,
        requires: entry.metadata?.requires,
        hasRemoteBin: remote?.hasBin,
        hasAnyRemoteBin: remote?.hasAnyBin,
    };
    return (0, config_eval_js_1.evaluateRuntimeEligibility)({
        ...base,
        hasBin: config_eval_js_1.hasBinary,
        hasEnv: (envName) => Boolean(process.env[envName] || hookConfig?.env?.[envName]),
        isConfigPathTruthy: (configPath) => isConfigPathTruthy(config, configPath),
    });
}
function shouldIncludeHook(params) {
    const { entry, config, eligibility } = params;
    const hookConfig = (0, policy_js_1.resolveHookConfig)(config, params.entry.metadata?.hookKey ?? params.entry.hook.name);
    if (!(0, policy_js_1.resolveHookEnableState)({ entry, config, hookConfig }).enabled) {
        return false;
    }
    return evaluateHookRuntimeEligibility({
        entry,
        config,
        hookConfig,
        eligibility,
    });
}
