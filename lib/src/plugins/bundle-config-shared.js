"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.readBundleJsonObject = readBundleJsonObject;
exports.resolveBundleJsonOpenFailure = resolveBundleJsonOpenFailure;
exports.inspectBundleServerRuntimeSupport = inspectBundleServerRuntimeSupport;
exports.loadEnabledBundleConfig = loadEnabledBundleConfig;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const merge_patch_js_1 = require("../config/merge-patch.js");
const boundary_file_read_js_1 = require("../infra/boundary-file-read.js");
const utils_js_1 = require("../utils.js");
const config_state_js_1 = require("./config-state.js");
const manifest_registry_js_1 = require("./manifest-registry.js");
function readBundleJsonObject(params) {
    const absolutePath = node_path_1.default.join(params.rootDir, params.relativePath);
    const opened = (0, boundary_file_read_js_1.openBoundaryFileSync)({
        absolutePath,
        rootPath: params.rootDir,
        boundaryLabel: "plugin root",
        rejectHardlinks: true,
    });
    if (!opened.ok) {
        return params.onOpenFailure?.(opened) ?? { ok: true, raw: {} };
    }
    try {
        const raw = JSON.parse(node_fs_1.default.readFileSync(opened.fd, "utf-8"));
        if (!(0, utils_js_1.isRecord)(raw)) {
            return { ok: false, error: `${params.relativePath} must contain a JSON object` };
        }
        return { ok: true, raw };
    }
    catch (error) {
        return { ok: false, error: `failed to parse ${params.relativePath}: ${String(error)}` };
    }
    finally {
        node_fs_1.default.closeSync(opened.fd);
    }
}
function resolveBundleJsonOpenFailure(params) {
    return (0, boundary_file_read_js_1.matchBoundaryFileOpenFailure)(params.failure, {
        path: () => {
            if (params.allowMissing) {
                return { ok: true, raw: {} };
            }
            return { ok: false, error: `unable to read ${params.relativePath}: path` };
        },
        fallback: (failure) => ({
            ok: false,
            error: `unable to read ${params.relativePath}: ${failure.reason}`,
        }),
    });
}
function inspectBundleServerRuntimeSupport(params) {
    const supportedServerNames = [];
    const unsupportedServerNames = [];
    let hasSupportedServer = false;
    for (const [serverName, server] of Object.entries(params.resolveServers(params.loaded.config))) {
        if (typeof server.command === "string" && server.command.trim().length > 0) {
            hasSupportedServer = true;
            supportedServerNames.push(serverName);
            continue;
        }
        unsupportedServerNames.push(serverName);
    }
    return {
        hasSupportedServer,
        supportedServerNames,
        unsupportedServerNames,
        diagnostics: params.loaded.diagnostics,
    };
}
function loadEnabledBundleConfig(params) {
    const registry = (0, manifest_registry_js_1.loadPluginManifestRegistry)({
        workspaceDir: params.workspaceDir,
        config: params.cfg,
    });
    const normalizedPlugins = (0, config_state_js_1.normalizePluginsConfig)(params.cfg?.plugins);
    const diagnostics = [];
    let merged = params.createEmptyConfig();
    for (const record of registry.plugins) {
        if (record.format !== "bundle" || !record.bundleFormat) {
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
        const loaded = params.loadBundleConfig({
            pluginId: record.id,
            rootDir: record.rootDir,
            bundleFormat: record.bundleFormat,
        });
        merged = (0, merge_patch_js_1.applyMergePatch)(merged, loaded.config);
        for (const message of loaded.diagnostics) {
            diagnostics.push(params.createDiagnostic(record.id, message));
        }
    }
    return { config: merged, diagnostics };
}
