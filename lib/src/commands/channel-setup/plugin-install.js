"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ensureChannelSetupPluginInstalled = ensureChannelSetupPluginInstalled;
exports.reloadChannelSetupPluginRegistry = reloadChannelSetupPluginRegistry;
exports.reloadChannelSetupPluginRegistryForChannel = reloadChannelSetupPluginRegistryForChannel;
exports.loadChannelSetupPluginRegistrySnapshotForChannel = loadChannelSetupPluginRegistrySnapshotForChannel;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const agent_scope_js_1 = require("../../agents/agent-scope.js");
const plugin_install_plan_js_1 = require("../../cli/plugin-install-plan.js");
const plugin_auto_enable_js_1 = require("../../config/plugin-auto-enable.js");
const subsystem_js_1 = require("../../logging/subsystem.js");
const bundled_sources_js_1 = require("../../plugins/bundled-sources.js");
const channel_plugin_ids_js_1 = require("../../plugins/channel-plugin-ids.js");
const discovery_js_1 = require("../../plugins/discovery.js");
const enable_js_1 = require("../../plugins/enable.js");
const install_js_1 = require("../../plugins/install.js");
const installs_js_1 = require("../../plugins/installs.js");
const loader_js_1 = require("../../plugins/loader.js");
const logger_js_1 = require("../../plugins/logger.js");
const runtime_js_1 = require("../../plugins/runtime.js");
const trusted_catalog_js_1 = require("./trusted-catalog.js");
function hasGitWorkspace(workspaceDir) {
    const candidates = new Set();
    candidates.add(node_path_1.default.join(process.cwd(), ".git"));
    if (workspaceDir && workspaceDir !== process.cwd()) {
        candidates.add(node_path_1.default.join(workspaceDir, ".git"));
    }
    for (const candidate of candidates) {
        if (node_fs_1.default.existsSync(candidate)) {
            return true;
        }
    }
    return false;
}
function resolveLocalPath(entry, workspaceDir, allowLocal) {
    if (!allowLocal) {
        return null;
    }
    const raw = entry.install.localPath?.trim();
    if (!raw) {
        return null;
    }
    const candidates = new Set();
    candidates.add(node_path_1.default.resolve(process.cwd(), raw));
    if (workspaceDir && workspaceDir !== process.cwd()) {
        candidates.add(node_path_1.default.resolve(workspaceDir, raw));
    }
    for (const candidate of candidates) {
        if (node_fs_1.default.existsSync(candidate)) {
            return candidate;
        }
    }
    return null;
}
function addPluginLoadPath(cfg, pluginPath) {
    const existing = cfg.plugins?.load?.paths ?? [];
    const merged = Array.from(new Set([...existing, pluginPath]));
    return {
        ...cfg,
        plugins: {
            ...cfg.plugins,
            load: {
                ...cfg.plugins?.load,
                paths: merged,
            },
        },
    };
}
async function promptInstallChoice(params) {
    const { entry, localPath, prompter, defaultChoice } = params;
    const localOptions = localPath
        ? [
            {
                value: "local",
                label: "Use local plugin path",
                hint: localPath,
            },
        ]
        : [];
    const options = [
        { value: "npm", label: `Download from npm (${entry.install.npmSpec})` },
        ...localOptions,
        { value: "skip", label: "Skip for now" },
    ];
    const initialValue = defaultChoice === "local" && !localPath ? "npm" : defaultChoice;
    return await prompter.select({
        message: `Install ${entry.meta.label} plugin?`,
        options,
        initialValue,
    });
}
function resolveInstallDefaultChoice(params) {
    const { cfg, entry, localPath, bundledLocalPath } = params;
    if (bundledLocalPath) {
        return "local";
    }
    const updateChannel = cfg.update?.channel;
    if (updateChannel === "dev") {
        return localPath ? "local" : "npm";
    }
    if (updateChannel === "stable" || updateChannel === "beta") {
        return "npm";
    }
    const entryDefault = entry.install.defaultChoice;
    if (entryDefault === "local") {
        return localPath ? "local" : "npm";
    }
    if (entryDefault === "npm") {
        return "npm";
    }
    return localPath ? "local" : "npm";
}
async function ensureChannelSetupPluginInstalled(params) {
    const { entry, prompter, runtime, workspaceDir } = params;
    let next = params.cfg;
    const allowLocal = hasGitWorkspace(workspaceDir);
    const bundledSources = (0, bundled_sources_js_1.resolveBundledPluginSources)({ workspaceDir });
    const bundledLocalPath = (0, plugin_install_plan_js_1.resolveBundledInstallPlanForCatalogEntry)({
        pluginId: entry.id,
        npmSpec: entry.install.npmSpec,
        findBundledSource: (lookup) => (0, bundled_sources_js_1.findBundledPluginSourceInMap)({ bundled: bundledSources, lookup }),
    })?.bundledSource.localPath ?? null;
    const localPath = bundledLocalPath ?? resolveLocalPath(entry, workspaceDir, allowLocal);
    const defaultChoice = resolveInstallDefaultChoice({
        cfg: next,
        entry,
        localPath,
        bundledLocalPath,
    });
    const choice = await promptInstallChoice({
        entry,
        localPath,
        defaultChoice,
        prompter,
    });
    if (choice === "skip") {
        return { cfg: next, installed: false };
    }
    if (choice === "local" && localPath) {
        next = addPluginLoadPath(next, localPath);
        const pluginId = entry.pluginId ?? entry.id;
        next = (0, enable_js_1.enablePluginInConfig)(next, pluginId).config;
        return { cfg: next, installed: true, pluginId };
    }
    const result = await (0, install_js_1.installPluginFromNpmSpec)({
        spec: entry.install.npmSpec,
        logger: {
            info: (msg) => runtime.log?.(msg),
            warn: (msg) => runtime.log?.(msg),
        },
    });
    if (result.ok) {
        next = (0, enable_js_1.enablePluginInConfig)(next, result.pluginId).config;
        next = (0, installs_js_1.recordPluginInstall)(next, {
            pluginId: result.pluginId,
            source: "npm",
            spec: entry.install.npmSpec,
            installPath: result.targetDir,
            version: result.version,
            ...(0, installs_js_1.buildNpmResolutionInstallFields)(result.npmResolution),
        });
        return { cfg: next, installed: true, pluginId: result.pluginId };
    }
    await prompter.note(`Failed to install ${entry.install.npmSpec}: ${result.error}`, "Plugin install");
    if (localPath) {
        const fallback = await prompter.confirm({
            message: `Use local plugin path instead? (${localPath})`,
            initialValue: true,
        });
        if (fallback) {
            next = addPluginLoadPath(next, localPath);
            const pluginId = entry.pluginId ?? entry.id;
            next = (0, enable_js_1.enablePluginInConfig)(next, pluginId).config;
            return { cfg: next, installed: true, pluginId };
        }
    }
    runtime.error?.(`Plugin install failed: ${result.error}`);
    return { cfg: next, installed: false };
}
function reloadChannelSetupPluginRegistry(params) {
    loadChannelSetupPluginRegistry(params);
}
function loadChannelSetupPluginRegistry(params) {
    (0, discovery_js_1.clearPluginDiscoveryCache)();
    const autoEnabled = (0, plugin_auto_enable_js_1.applyPluginAutoEnable)({ config: params.cfg, env: process.env });
    const resolvedConfig = autoEnabled.config;
    const workspaceDir = params.workspaceDir ??
        (0, agent_scope_js_1.resolveAgentWorkspaceDir)(resolvedConfig, (0, agent_scope_js_1.resolveDefaultAgentId)(resolvedConfig));
    const log = (0, subsystem_js_1.createSubsystemLogger)("plugins");
    return (0, loader_js_1.loadOpenClawPlugins)({
        config: resolvedConfig,
        activationSourceConfig: params.cfg,
        autoEnabledReasons: autoEnabled.autoEnabledReasons,
        workspaceDir,
        cache: false,
        logger: (0, logger_js_1.createPluginLoaderLogger)(log),
        onlyPluginIds: params.onlyPluginIds,
        includeSetupOnlyChannelPlugins: true,
        activate: params.activate,
    });
}
function resolveScopedChannelPluginId(params) {
    const explicitPluginId = params.pluginId?.trim();
    if (explicitPluginId) {
        return explicitPluginId;
    }
    return ((0, trusted_catalog_js_1.getTrustedChannelPluginCatalogEntry)(params.channel, {
        cfg: params.cfg,
        workspaceDir: params.workspaceDir,
    })?.pluginId ?? resolveUniqueManifestScopedChannelPluginId(params));
}
function resolveUniqueManifestScopedChannelPluginId(params) {
    const matches = (0, channel_plugin_ids_js_1.resolveDiscoverableScopedChannelPluginIds)({
        config: params.cfg,
        channelIds: [params.channel],
        workspaceDir: params.workspaceDir,
        env: process.env,
        cache: false,
    });
    return matches.length === 1 ? matches[0] : undefined;
}
function reloadChannelSetupPluginRegistryForChannel(params) {
    const activeRegistry = (0, runtime_js_1.getActivePluginChannelRegistry)();
    const scopedPluginId = resolveScopedChannelPluginId({
        cfg: params.cfg,
        channel: params.channel,
        pluginId: params.pluginId,
        workspaceDir: params.workspaceDir,
    });
    // On low-memory hosts, the empty-registry fallback should only recover the selected
    // plugin when we have a trusted channel -> plugin mapping. Otherwise fall back
    // to an unscoped reload instead of trusting manifest-declared channel ids.
    const onlyPluginIds = activeRegistry?.plugins.length || !scopedPluginId ? undefined : [scopedPluginId];
    loadChannelSetupPluginRegistry({
        ...params,
        onlyPluginIds,
    });
}
function loadChannelSetupPluginRegistrySnapshotForChannel(params) {
    const scopedPluginId = resolveScopedChannelPluginId({
        cfg: params.cfg,
        channel: params.channel,
        pluginId: params.pluginId,
        workspaceDir: params.workspaceDir,
    });
    return loadChannelSetupPluginRegistry({
        ...params,
        ...(scopedPluginId ? { onlyPluginIds: [scopedPluginId] } : {}),
        activate: false,
    });
}
