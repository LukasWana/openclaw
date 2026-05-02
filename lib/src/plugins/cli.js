"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.loadValidatedConfigForPluginRegistration = void 0;
exports.getPluginCliCommandDescriptors = getPluginCliCommandDescriptors;
exports.registerPluginCliCommands = registerPluginCliCommands;
exports.registerPluginCliCommandsFromValidatedConfig = registerPluginCliCommandsFromValidatedConfig;
const config_js_1 = require("../config/config.js");
const cli_registry_loader_js_1 = require("./cli-registry-loader.js");
const register_plugin_cli_command_groups_js_1 = require("./register-plugin-cli-command-groups.js");
const logger = (0, cli_registry_loader_js_1.createPluginCliLogger)();
const loadValidatedConfigForPluginRegistration = async () => {
    const snapshot = await (0, config_js_1.readConfigFileSnapshot)();
    if (!snapshot.valid) {
        return null;
    }
    return (0, config_js_1.loadConfig)();
};
exports.loadValidatedConfigForPluginRegistration = loadValidatedConfigForPluginRegistration;
async function getPluginCliCommandDescriptors(cfg, env, loaderOptions) {
    return (0, cli_registry_loader_js_1.loadPluginCliDescriptors)({ cfg, env, loaderOptions });
}
async function registerPluginCliCommands(program, cfg, env, loaderOptions, options) {
    const mode = options?.mode ?? "eager";
    const primary = options?.primary ?? undefined;
    await (0, register_plugin_cli_command_groups_js_1.registerPluginCliCommandGroups)(program, await (0, cli_registry_loader_js_1.loadPluginCliRegistrationEntriesWithDefaults)({
        cfg,
        env,
        loaderOptions,
        primaryCommand: primary,
    }), {
        mode,
        primary,
        existingCommands: new Set(program.commands.map((cmd) => cmd.name())),
        logger,
    });
}
async function registerPluginCliCommandsFromValidatedConfig(program, env, loaderOptions, options) {
    const config = await (0, exports.loadValidatedConfigForPluginRegistration)();
    if (!config) {
        return null;
    }
    await registerPluginCliCommands(program, config, env, loaderOptions, options);
    return config;
}
