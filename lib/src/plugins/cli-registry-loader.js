"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createPluginCliLogger = createPluginCliLogger;
exports.resolvePluginCliLoadContext = resolvePluginCliLoadContext;
exports.loadPluginCliMetadataRegistryWithContext = loadPluginCliMetadataRegistryWithContext;
exports.loadPluginCliCommandRegistryWithContext = loadPluginCliCommandRegistryWithContext;
exports.loadPluginCliDescriptors = loadPluginCliDescriptors;
exports.loadPluginCliRegistrationEntries = loadPluginCliRegistrationEntries;
exports.loadPluginCliRegistrationEntriesWithDefaults = loadPluginCliRegistrationEntriesWithDefaults;
const command_descriptor_utils_js_1 = require("../cli/program/command-descriptor-utils.js");
const activation_planner_js_1 = require("./activation-planner.js");
const loader_js_1 = require("./loader.js");
const load_context_js_1 = require("./runtime/load-context.js");
function createPluginCliLogger() {
    return (0, load_context_js_1.createPluginRuntimeLoaderLogger)();
}
function resolvePluginCliLogger(logger) {
    return logger ?? createPluginCliLogger();
}
function buildPluginCliLoaderParams(context, params, loaderOptions) {
    const onlyPluginIds = resolvePrimaryCommandPluginIds(context, params?.primaryCommand);
    return (0, load_context_js_1.buildPluginRuntimeLoadOptions)(context, {
        ...loaderOptions,
        ...(onlyPluginIds.length > 0 ? { onlyPluginIds } : {}),
    });
}
function resolvePrimaryCommandPluginIds(context, primaryCommand) {
    const normalizedPrimary = primaryCommand?.trim();
    if (!normalizedPrimary) {
        return [];
    }
    return (0, activation_planner_js_1.resolveManifestActivationPluginIds)({
        trigger: {
            kind: "command",
            command: normalizedPrimary,
        },
        config: context.activationSourceConfig,
        workspaceDir: context.workspaceDir,
        env: context.env,
    });
}
function resolvePluginCliLoadContext(params) {
    return (0, load_context_js_1.resolvePluginRuntimeLoadContext)({
        config: params.cfg,
        env: params.env,
        logger: params.logger,
    });
}
async function loadPluginCliMetadataRegistryWithContext(context, params, loaderOptions) {
    return {
        ...context,
        registry: await (0, loader_js_1.loadOpenClawPluginCliRegistry)(buildPluginCliLoaderParams(context, params, loaderOptions)),
    };
}
async function loadPluginCliCommandRegistryWithContext(params) {
    return {
        ...params.context,
        registry: (0, loader_js_1.loadOpenClawPlugins)(buildPluginCliLoaderParams(params.context, { primaryCommand: params.primaryCommand }, params.loaderOptions)),
    };
}
function buildPluginCliCommandGroupEntries(params) {
    return params.registry.cliRegistrars.map((entry) => ({
        pluginId: entry.pluginId,
        placeholders: entry.descriptors,
        names: entry.commands,
        register: async (program) => {
            await entry.register({
                program,
                config: params.config,
                workspaceDir: params.workspaceDir,
                logger: params.logger,
            });
        },
    }));
}
async function loadPluginCliDescriptors(params) {
    try {
        const logger = resolvePluginCliLogger(params.logger);
        const context = resolvePluginCliLoadContext({
            cfg: params.cfg,
            env: params.env,
            logger,
        });
        const { registry } = await loadPluginCliMetadataRegistryWithContext(context, { primaryCommand: params.primaryCommand }, params.loaderOptions);
        return (0, command_descriptor_utils_js_1.collectUniqueCommandDescriptors)(registry.cliRegistrars.map((entry) => entry.descriptors));
    }
    catch {
        return [];
    }
}
async function loadPluginCliRegistrationEntries(params) {
    const resolvedLogger = resolvePluginCliLogger(params.logger);
    const context = resolvePluginCliLoadContext({
        cfg: params.cfg,
        env: params.env,
        logger: resolvedLogger,
    });
    const { config, workspaceDir, logger, registry } = await loadPluginCliCommandRegistryWithContext({
        context,
        primaryCommand: params.primaryCommand,
        loaderOptions: params.loaderOptions,
    });
    return buildPluginCliCommandGroupEntries({
        registry,
        config,
        workspaceDir,
        logger,
    });
}
async function loadPluginCliRegistrationEntriesWithDefaults(params) {
    const logger = resolvePluginCliLogger(params.logger);
    return loadPluginCliRegistrationEntries({
        ...params,
        logger,
    });
}
