"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.extractMcpServerMap = extractMcpServerMap;
exports.inspectBundleMcpRuntimeSupport = inspectBundleMcpRuntimeSupport;
exports.loadEnabledBundleMcpConfig = loadEnabledBundleMcpConfig;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const merge_patch_js_1 = require("../config/merge-patch.js");
const boundary_file_read_js_1 = require("../infra/boundary-file-read.js");
const utils_js_1 = require("../utils.js");
const bundle_config_shared_js_1 = require("./bundle-config-shared.js");
const bundle_manifest_js_1 = require("./bundle-manifest.js");
const MANIFEST_PATH_BY_FORMAT = {
    claude: bundle_manifest_js_1.CLAUDE_BUNDLE_MANIFEST_RELATIVE_PATH,
    codex: bundle_manifest_js_1.CODEX_BUNDLE_MANIFEST_RELATIVE_PATH,
    cursor: bundle_manifest_js_1.CURSOR_BUNDLE_MANIFEST_RELATIVE_PATH,
};
const CLAUDE_PLUGIN_ROOT_PLACEHOLDER = "${CLAUDE_PLUGIN_ROOT}";
function resolveBundleMcpConfigPaths(params) {
    const declared = (0, bundle_manifest_js_1.normalizeBundlePathList)(params.raw.mcpServers);
    const defaults = node_fs_1.default.existsSync(node_path_1.default.join(params.rootDir, ".mcp.json")) ? [".mcp.json"] : [];
    if (params.bundleFormat === "claude") {
        return (0, bundle_manifest_js_1.mergeBundlePathLists)(defaults, declared);
    }
    return (0, bundle_manifest_js_1.mergeBundlePathLists)(defaults, declared);
}
function extractMcpServerMap(raw) {
    if (!(0, utils_js_1.isRecord)(raw)) {
        return {};
    }
    const nested = (0, utils_js_1.isRecord)(raw.mcpServers)
        ? raw.mcpServers
        : (0, utils_js_1.isRecord)(raw.servers)
            ? raw.servers
            : raw;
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
function isExplicitRelativePath(value) {
    return value === "." || value === ".." || value.startsWith("./") || value.startsWith("../");
}
function expandBundleRootPlaceholders(value, rootDir) {
    if (!value.includes(CLAUDE_PLUGIN_ROOT_PLACEHOLDER)) {
        return value;
    }
    return value.split(CLAUDE_PLUGIN_ROOT_PLACEHOLDER).join(rootDir);
}
function normalizeBundlePath(targetPath) {
    return node_path_1.default.normalize(node_path_1.default.resolve(targetPath));
}
function normalizeExpandedAbsolutePath(value) {
    return node_path_1.default.isAbsolute(value) ? node_path_1.default.normalize(value) : value;
}
function absolutizeBundleMcpServer(params) {
    const next = { ...params.server };
    if (typeof next.cwd !== "string" && typeof next.workingDirectory !== "string") {
        next.cwd = params.baseDir;
    }
    const command = next.command;
    if (typeof command === "string") {
        const expanded = expandBundleRootPlaceholders(command, params.rootDir);
        next.command = isExplicitRelativePath(expanded)
            ? node_path_1.default.resolve(params.baseDir, expanded)
            : normalizeExpandedAbsolutePath(expanded);
    }
    const cwd = next.cwd;
    if (typeof cwd === "string") {
        const expanded = expandBundleRootPlaceholders(cwd, params.rootDir);
        next.cwd = node_path_1.default.isAbsolute(expanded) ? expanded : node_path_1.default.resolve(params.baseDir, expanded);
    }
    const workingDirectory = next.workingDirectory;
    if (typeof workingDirectory === "string") {
        const expanded = expandBundleRootPlaceholders(workingDirectory, params.rootDir);
        next.workingDirectory = node_path_1.default.isAbsolute(expanded)
            ? node_path_1.default.normalize(expanded)
            : node_path_1.default.resolve(params.baseDir, expanded);
    }
    if (Array.isArray(next.args)) {
        next.args = next.args.map((entry) => {
            if (typeof entry !== "string") {
                return entry;
            }
            const expanded = expandBundleRootPlaceholders(entry, params.rootDir);
            if (!isExplicitRelativePath(expanded)) {
                return normalizeExpandedAbsolutePath(expanded);
            }
            return node_path_1.default.resolve(params.baseDir, expanded);
        });
    }
    if ((0, utils_js_1.isRecord)(next.env)) {
        next.env = Object.fromEntries(Object.entries(next.env).map(([key, value]) => [
            key,
            typeof value === "string"
                ? normalizeExpandedAbsolutePath(expandBundleRootPlaceholders(value, params.rootDir))
                : value,
        ]));
    }
    return next;
}
function loadBundleFileBackedMcpConfig(params) {
    const rootDir = normalizeBundlePath(params.rootDir);
    const absolutePath = node_path_1.default.resolve(rootDir, params.relativePath);
    const opened = (0, boundary_file_read_js_1.openBoundaryFileSync)({
        absolutePath,
        rootPath: rootDir,
        boundaryLabel: "plugin root",
        rejectHardlinks: true,
    });
    if (!opened.ok) {
        return { mcpServers: {} };
    }
    try {
        const stat = node_fs_1.default.fstatSync(opened.fd);
        if (!stat.isFile()) {
            return { mcpServers: {} };
        }
        const raw = JSON.parse(node_fs_1.default.readFileSync(opened.fd, "utf-8"));
        const servers = extractMcpServerMap(raw);
        const baseDir = normalizeBundlePath(node_path_1.default.dirname(absolutePath));
        return {
            mcpServers: Object.fromEntries(Object.entries(servers).map(([serverName, server]) => [
                serverName,
                absolutizeBundleMcpServer({ rootDir, baseDir, server }),
            ])),
        };
    }
    finally {
        node_fs_1.default.closeSync(opened.fd);
    }
}
function loadBundleInlineMcpConfig(params) {
    if (!(0, utils_js_1.isRecord)(params.raw.mcpServers)) {
        return { mcpServers: {} };
    }
    const baseDir = normalizeBundlePath(params.baseDir);
    const servers = extractMcpServerMap(params.raw.mcpServers);
    return {
        mcpServers: Object.fromEntries(Object.entries(servers).map(([serverName, server]) => [
            serverName,
            absolutizeBundleMcpServer({ rootDir: baseDir, baseDir, server }),
        ])),
    };
}
function loadBundleMcpConfig(params) {
    const manifestRelativePath = MANIFEST_PATH_BY_FORMAT[params.bundleFormat];
    const manifestLoaded = (0, bundle_config_shared_js_1.readBundleJsonObject)({
        rootDir: params.rootDir,
        relativePath: manifestRelativePath,
        onOpenFailure: (failure) => (0, bundle_config_shared_js_1.resolveBundleJsonOpenFailure)({
            failure,
            relativePath: manifestRelativePath,
            allowMissing: params.bundleFormat === "claude",
        }),
    });
    if (!manifestLoaded.ok) {
        return { config: { mcpServers: {} }, diagnostics: [manifestLoaded.error] };
    }
    let merged = { mcpServers: {} };
    const filePaths = resolveBundleMcpConfigPaths({
        raw: manifestLoaded.raw,
        rootDir: params.rootDir,
        bundleFormat: params.bundleFormat,
    });
    for (const relativePath of filePaths) {
        merged = (0, merge_patch_js_1.applyMergePatch)(merged, loadBundleFileBackedMcpConfig({
            rootDir: params.rootDir,
            relativePath,
        }));
    }
    merged = (0, merge_patch_js_1.applyMergePatch)(merged, loadBundleInlineMcpConfig({
        raw: manifestLoaded.raw,
        baseDir: params.rootDir,
    }));
    return { config: merged, diagnostics: [] };
}
function inspectBundleMcpRuntimeSupport(params) {
    const support = (0, bundle_config_shared_js_1.inspectBundleServerRuntimeSupport)({
        loaded: loadBundleMcpConfig(params),
        resolveServers: (config) => config.mcpServers,
    });
    return {
        hasSupportedStdioServer: support.hasSupportedServer,
        supportedServerNames: support.supportedServerNames,
        unsupportedServerNames: support.unsupportedServerNames,
        diagnostics: support.diagnostics,
    };
}
function loadEnabledBundleMcpConfig(params) {
    return (0, bundle_config_shared_js_1.loadEnabledBundleConfig)({
        workspaceDir: params.workspaceDir,
        cfg: params.cfg,
        createEmptyConfig: () => ({ mcpServers: {} }),
        loadBundleConfig: loadBundleMcpConfig,
        createDiagnostic: (pluginId, message) => ({ pluginId, message }),
    });
}
