"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.persistPluginInstall = persistPluginInstall;
exports.persistHookPackInstall = persistHookPackInstall;
const config_js_1 = require("../config/config.js");
const installs_js_1 = require("../hooks/installs.js");
const enable_js_1 = require("../plugins/enable.js");
const installs_js_2 = require("../plugins/installs.js");
const runtime_js_1 = require("../runtime.js");
const theme_js_1 = require("../terminal/theme.js");
const plugins_command_helpers_js_1 = require("./plugins-command-helpers.js");
async function persistPluginInstall(params) {
    let next = (0, enable_js_1.enablePluginInConfig)(params.config, params.pluginId).config;
    next = (0, installs_js_2.recordPluginInstall)(next, {
        pluginId: params.pluginId,
        ...params.install,
    });
    const slotResult = (0, plugins_command_helpers_js_1.applySlotSelectionForPlugin)(next, params.pluginId);
    next = slotResult.config;
    await (0, config_js_1.replaceConfigFile)({
        nextConfig: next,
        ...(params.baseHash !== undefined ? { baseHash: params.baseHash } : {}),
    });
    (0, plugins_command_helpers_js_1.logSlotWarnings)(slotResult.warnings);
    if (params.warningMessage) {
        runtime_js_1.defaultRuntime.log(theme_js_1.theme.warn(params.warningMessage));
    }
    runtime_js_1.defaultRuntime.log(params.successMessage ?? `Installed plugin: ${params.pluginId}`);
    runtime_js_1.defaultRuntime.log("Restart the gateway to load plugins.");
    return next;
}
async function persistHookPackInstall(params) {
    let next = (0, plugins_command_helpers_js_1.enableInternalHookEntries)(params.config, params.hooks);
    next = (0, installs_js_1.recordHookInstall)(next, {
        hookId: params.hookPackId,
        hooks: params.hooks,
        ...params.install,
    });
    await (0, config_js_1.replaceConfigFile)({
        nextConfig: next,
        ...(params.baseHash !== undefined ? { baseHash: params.baseHash } : {}),
    });
    runtime_js_1.defaultRuntime.log(params.successMessage ?? `Installed hook pack: ${params.hookPackId}`);
    (0, plugins_command_helpers_js_1.logHookPackRestartHint)();
    return next;
}
