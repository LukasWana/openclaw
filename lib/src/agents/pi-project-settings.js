"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.SANITIZED_PROJECT_PI_KEYS = exports.DEFAULT_EMBEDDED_PI_PROJECT_SETTINGS_POLICY = void 0;
exports.loadEnabledBundlePiSettingsSnapshot = loadEnabledBundlePiSettingsSnapshot;
exports.resolveEmbeddedPiProjectSettingsPolicy = resolveEmbeddedPiProjectSettingsPolicy;
exports.buildEmbeddedPiSettingsSnapshot = buildEmbeddedPiSettingsSnapshot;
exports.createEmbeddedPiSettingsManager = createEmbeddedPiSettingsManager;
exports.createPreparedEmbeddedPiSettingsManager = createPreparedEmbeddedPiSettingsManager;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const pi_coding_agent_1 = require("@mariozechner/pi-coding-agent");
const merge_patch_js_1 = require("../config/merge-patch.js");
const boundary_file_read_js_1 = require("../infra/boundary-file-read.js");
const subsystem_js_1 = require("../logging/subsystem.js");
const config_state_js_1 = require("../plugins/config-state.js");
const manifest_registry_js_1 = require("../plugins/manifest-registry.js");
const utils_js_1 = require("../utils.js");
const embedded_pi_mcp_js_1 = require("./embedded-pi-mcp.js");
const pi_settings_js_1 = require("./pi-settings.js");
const log = (0, subsystem_js_1.createSubsystemLogger)("embedded-pi-settings");
exports.DEFAULT_EMBEDDED_PI_PROJECT_SETTINGS_POLICY = "sanitize";
exports.SANITIZED_PROJECT_PI_KEYS = ["shellPath", "shellCommandPrefix"];
function sanitizePiSettingsSnapshot(settings) {
    const sanitized = { ...settings };
    // Never allow plugin or workspace-local settings to override shell execution behavior.
    for (const key of exports.SANITIZED_PROJECT_PI_KEYS) {
        delete sanitized[key];
    }
    return sanitized;
}
function sanitizeProjectSettings(settings) {
    return sanitizePiSettingsSnapshot(settings);
}
function loadBundleSettingsFile(params) {
    const absolutePath = node_path_1.default.join(params.rootDir, params.relativePath);
    const opened = (0, boundary_file_read_js_1.openBoundaryFileSync)({
        absolutePath,
        rootPath: params.rootDir,
        boundaryLabel: "plugin root",
        rejectHardlinks: true,
    });
    if (!opened.ok) {
        log.warn(`skipping unsafe bundle settings file: ${absolutePath}`);
        return null;
    }
    try {
        const raw = JSON.parse(node_fs_1.default.readFileSync(opened.fd, "utf-8"));
        if (!(0, utils_js_1.isRecord)(raw)) {
            log.warn(`skipping bundle settings file with non-object JSON: ${absolutePath}`);
            return null;
        }
        return sanitizePiSettingsSnapshot(raw);
    }
    catch (error) {
        log.warn(`failed to parse bundle settings file ${absolutePath}: ${String(error)}`);
        return null;
    }
    finally {
        node_fs_1.default.closeSync(opened.fd);
    }
}
function loadEnabledBundlePiSettingsSnapshot(params) {
    const workspaceDir = params.cwd.trim();
    if (!workspaceDir) {
        return {};
    }
    const registry = (0, manifest_registry_js_1.loadPluginManifestRegistry)({
        workspaceDir,
        config: params.cfg,
    });
    if (registry.plugins.length === 0) {
        return {};
    }
    const normalizedPlugins = (0, config_state_js_1.normalizePluginsConfig)(params.cfg?.plugins);
    let snapshot = {};
    for (const record of registry.plugins) {
        const settingsFiles = record.settingsFiles ?? [];
        if (record.format !== "bundle" || settingsFiles.length === 0) {
            continue;
        }
        const activationState = (0, config_state_js_1.resolveEffectivePluginActivationState)({
            id: record.id,
            origin: record.origin,
            config: normalizedPlugins,
            rootConfig: params.cfg,
        });
        if (!activationState.activated) {
            continue;
        }
        for (const relativePath of settingsFiles) {
            const bundleSettings = loadBundleSettingsFile({
                rootDir: record.rootDir,
                relativePath,
            });
            if (!bundleSettings) {
                continue;
            }
            snapshot = (0, merge_patch_js_1.applyMergePatch)(snapshot, bundleSettings);
        }
    }
    const embeddedPiMcp = (0, embedded_pi_mcp_js_1.loadEmbeddedPiMcpConfig)({
        workspaceDir,
        cfg: params.cfg,
    });
    for (const diagnostic of embeddedPiMcp.diagnostics) {
        log.warn(`bundle MCP skipped for ${diagnostic.pluginId}: ${diagnostic.message}`);
    }
    if (Object.keys(embeddedPiMcp.mcpServers).length > 0) {
        snapshot = (0, merge_patch_js_1.applyMergePatch)(snapshot, {
            mcpServers: embeddedPiMcp.mcpServers,
        });
    }
    return snapshot;
}
function resolveEmbeddedPiProjectSettingsPolicy(cfg) {
    const raw = cfg?.agents?.defaults?.embeddedPi?.projectSettingsPolicy;
    if (raw === "trusted" || raw === "sanitize" || raw === "ignore") {
        return raw;
    }
    return exports.DEFAULT_EMBEDDED_PI_PROJECT_SETTINGS_POLICY;
}
function buildEmbeddedPiSettingsSnapshot(params) {
    const effectiveProjectSettings = params.policy === "ignore"
        ? {}
        : params.policy === "sanitize"
            ? sanitizeProjectSettings(params.projectSettings)
            : params.projectSettings;
    const withPluginSettings = (0, merge_patch_js_1.applyMergePatch)(params.globalSettings, sanitizePiSettingsSnapshot(params.pluginSettings ?? {}));
    return (0, merge_patch_js_1.applyMergePatch)(withPluginSettings, effectiveProjectSettings);
}
function createEmbeddedPiSettingsManager(params) {
    const fileSettingsManager = pi_coding_agent_1.SettingsManager.create(params.cwd, params.agentDir);
    const policy = resolveEmbeddedPiProjectSettingsPolicy(params.cfg);
    const pluginSettings = loadEnabledBundlePiSettingsSnapshot({
        cwd: params.cwd,
        cfg: params.cfg,
    });
    const hasPluginSettings = Object.keys(pluginSettings).length > 0;
    if (policy === "trusted" && !hasPluginSettings) {
        return fileSettingsManager;
    }
    const settings = buildEmbeddedPiSettingsSnapshot({
        globalSettings: fileSettingsManager.getGlobalSettings(),
        pluginSettings,
        projectSettings: fileSettingsManager.getProjectSettings(),
        policy,
    });
    return pi_coding_agent_1.SettingsManager.inMemory(settings);
}
function createPreparedEmbeddedPiSettingsManager(params) {
    const settingsManager = createEmbeddedPiSettingsManager(params);
    (0, pi_settings_js_1.applyPiCompactionSettingsFromConfig)({
        settingsManager,
        cfg: params.cfg,
        contextTokenBudget: params.contextTokenBudget,
    });
    return settingsManager;
}
