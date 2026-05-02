"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createPluginRuntimeLoaderLogger = createPluginRuntimeLoaderLogger;
exports.resolvePluginRuntimeLoadContext = resolvePluginRuntimeLoadContext;
exports.buildPluginRuntimeLoadOptions = buildPluginRuntimeLoadOptions;
exports.buildPluginRuntimeLoadOptionsFromValues = buildPluginRuntimeLoadOptionsFromValues;
const agent_scope_js_1 = require("../../agents/agent-scope.js");
const config_js_1 = require("../../config/config.js");
const plugin_auto_enable_js_1 = require("../../config/plugin-auto-enable.js");
const logging_js_1 = require("../../logging.js");
const log = (0, logging_js_1.createSubsystemLogger)("plugins");
function createPluginRuntimeLoaderLogger() {
    return {
        info: (message) => log.info(message),
        warn: (message) => log.warn(message),
        error: (message) => log.error(message),
        debug: (message) => log.debug(message),
    };
}
function resolvePluginRuntimeLoadContext(options) {
    const env = options?.env ?? process.env;
    const rawConfig = options?.config ?? (0, config_js_1.loadConfig)();
    const autoEnabled = (0, plugin_auto_enable_js_1.applyPluginAutoEnable)({ config: rawConfig, env });
    const config = autoEnabled.config;
    const workspaceDir = options?.workspaceDir ?? (0, agent_scope_js_1.resolveAgentWorkspaceDir)(config, (0, agent_scope_js_1.resolveDefaultAgentId)(config));
    return {
        rawConfig,
        config,
        activationSourceConfig: options?.activationSourceConfig ?? rawConfig,
        autoEnabledReasons: autoEnabled.autoEnabledReasons,
        workspaceDir,
        env,
        logger: options?.logger ?? createPluginRuntimeLoaderLogger(),
    };
}
function buildPluginRuntimeLoadOptions(context, overrides) {
    return buildPluginRuntimeLoadOptionsFromValues(context, overrides);
}
function buildPluginRuntimeLoadOptionsFromValues(values, overrides) {
    return {
        config: values.config,
        activationSourceConfig: values.activationSourceConfig,
        autoEnabledReasons: values.autoEnabledReasons,
        workspaceDir: values.workspaceDir,
        env: values.env,
        logger: values.logger,
        ...overrides,
    };
}
