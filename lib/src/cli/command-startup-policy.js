"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.shouldBypassConfigGuardForCommandPath = shouldBypassConfigGuardForCommandPath;
exports.shouldSkipRouteConfigGuardForCommandPath = shouldSkipRouteConfigGuardForCommandPath;
exports.shouldLoadPluginsForCommandPath = shouldLoadPluginsForCommandPath;
exports.shouldHideCliBannerForCommandPath = shouldHideCliBannerForCommandPath;
exports.shouldEnsureCliPathForCommandPath = shouldEnsureCliPathForCommandPath;
exports.resolveCliStartupPolicy = resolveCliStartupPolicy;
const env_js_1 = require("../infra/env.js");
const command_path_policy_js_1 = require("./command-path-policy.js");
function shouldBypassConfigGuardForCommandPath(commandPath) {
    return (0, command_path_policy_js_1.resolveCliCommandPathPolicy)(commandPath).bypassConfigGuard;
}
function shouldSkipRouteConfigGuardForCommandPath(params) {
    const routeConfigGuard = (0, command_path_policy_js_1.resolveCliCommandPathPolicy)(params.commandPath).routeConfigGuard;
    return (routeConfigGuard === "always" ||
        (routeConfigGuard === "when-suppressed" && params.suppressDoctorStdout));
}
function shouldLoadPluginsForCommandPath(params) {
    const loadPlugins = (0, command_path_policy_js_1.resolveCliCommandPathPolicy)(params.commandPath).loadPlugins;
    return loadPlugins === "always" || (loadPlugins === "text-only" && !params.jsonOutputMode);
}
function shouldHideCliBannerForCommandPath(commandPath, env = process.env) {
    return ((0, env_js_1.isTruthyEnvValue)(env.OPENCLAW_HIDE_BANNER) ||
        (0, command_path_policy_js_1.resolveCliCommandPathPolicy)(commandPath).hideBanner);
}
function shouldEnsureCliPathForCommandPath(commandPath) {
    return commandPath.length === 0 || (0, command_path_policy_js_1.resolveCliCommandPathPolicy)(commandPath).ensureCliPath;
}
function resolveCliStartupPolicy(params) {
    const suppressDoctorStdout = params.jsonOutputMode;
    return {
        suppressDoctorStdout,
        hideBanner: shouldHideCliBannerForCommandPath(params.commandPath, params.env),
        skipConfigGuard: params.routeMode
            ? shouldSkipRouteConfigGuardForCommandPath({
                commandPath: params.commandPath,
                suppressDoctorStdout,
            })
            : false,
        loadPlugins: shouldLoadPluginsForCommandPath({
            commandPath: params.commandPath,
            jsonOutputMode: params.jsonOutputMode,
        }),
    };
}
