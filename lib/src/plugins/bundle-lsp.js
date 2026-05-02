"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.inspectBundleLspRuntimeSupport = inspectBundleLspRuntimeSupport;
exports.loadEnabledBundleLspConfig = loadEnabledBundleLspConfig;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const merge_patch_js_1 = require("../config/merge-patch.js");
const boundary_file_read_js_1 = require("../infra/boundary-file-read.js");
const utils_js_1 = require("../utils.js");
const bundle_config_shared_js_1 = require("./bundle-config-shared.js");
const bundle_manifest_js_1 = require("./bundle-manifest.js");
const MANIFEST_PATH_BY_FORMAT = {
    claude: bundle_manifest_js_1.CLAUDE_BUNDLE_MANIFEST_RELATIVE_PATH,
};
function extractLspServerMap(raw) {
    if (!(0, utils_js_1.isRecord)(raw)) {
        return {};
    }
    const nested = (0, utils_js_1.isRecord)(raw.lspServers) ? raw.lspServers : raw;
    if (!(0, utils_js_1.isRecord)(nested)) {
        return {};
    }
    const result = {};
    for (const [serverName, serverRaw] of Object.entries(nested)) {
        if (!(0, utils_js_1.isRecord)(serverRaw)) {
            continue;
        }
        result[serverName] = { ...serverRaw };
    }
    return result;
}
function resolveBundleLspConfigPaths(params) {
    const declared = (0, bundle_manifest_js_1.normalizeBundlePathList)(params.raw.lspServers);
    const defaults = node_fs_1.default.existsSync(node_path_1.default.join(params.rootDir, ".lsp.json")) ? [".lsp.json"] : [];
    return (0, bundle_manifest_js_1.mergeBundlePathLists)(defaults, declared);
}
function loadBundleLspConfigFile(params) {
    const absolutePath = node_path_1.default.resolve(params.rootDir, params.relativePath);
    const opened = (0, boundary_file_read_js_1.openBoundaryFileSync)({
        absolutePath,
        rootPath: params.rootDir,
        boundaryLabel: "plugin root",
        rejectHardlinks: true,
    });
    if (!opened.ok) {
        return { lspServers: {} };
    }
    try {
        const stat = node_fs_1.default.fstatSync(opened.fd);
        if (!stat.isFile()) {
            return { lspServers: {} };
        }
        const raw = JSON.parse(node_fs_1.default.readFileSync(opened.fd, "utf-8"));
        return { lspServers: extractLspServerMap(raw) };
    }
    finally {
        node_fs_1.default.closeSync(opened.fd);
    }
}
function loadBundleLspConfig(params) {
    const manifestRelativePath = MANIFEST_PATH_BY_FORMAT[params.bundleFormat];
    if (!manifestRelativePath) {
        return { config: { lspServers: {} }, diagnostics: [] };
    }
    const manifestLoaded = (0, bundle_config_shared_js_1.readBundleJsonObject)({
        rootDir: params.rootDir,
        relativePath: manifestRelativePath,
    });
    if (!manifestLoaded.ok) {
        return { config: { lspServers: {} }, diagnostics: [manifestLoaded.error] };
    }
    let merged = { lspServers: {} };
    const filePaths = resolveBundleLspConfigPaths({
        raw: manifestLoaded.raw,
        rootDir: params.rootDir,
    });
    for (const relativePath of filePaths) {
        merged = (0, merge_patch_js_1.applyMergePatch)(merged, loadBundleLspConfigFile({
            rootDir: params.rootDir,
            relativePath,
        }));
    }
    return { config: merged, diagnostics: [] };
}
function inspectBundleLspRuntimeSupport(params) {
    const support = (0, bundle_config_shared_js_1.inspectBundleServerRuntimeSupport)({
        loaded: loadBundleLspConfig(params),
        resolveServers: (config) => config.lspServers,
    });
    return {
        hasStdioServer: support.hasSupportedServer,
        supportedServerNames: support.supportedServerNames,
        unsupportedServerNames: support.unsupportedServerNames,
        diagnostics: support.diagnostics,
    };
}
function loadEnabledBundleLspConfig(params) {
    return (0, bundle_config_shared_js_1.loadEnabledBundleConfig)({
        workspaceDir: params.workspaceDir,
        cfg: params.cfg,
        createEmptyConfig: () => ({ lspServers: {} }),
        loadBundleConfig: loadBundleLspConfig,
        createDiagnostic: (pluginId, message) => ({ pluginId, message }),
    });
}
