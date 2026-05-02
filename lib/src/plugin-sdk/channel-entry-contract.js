"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.loadBundledEntryExportSync = loadBundledEntryExportSync;
exports.defineBundledChannelEntry = defineBundledChannelEntry;
exports.defineBundledChannelSetupEntry = defineBundledChannelSetupEntry;
const node_fs_1 = __importDefault(require("node:fs"));
const node_module_1 = require("node:module");
const node_path_1 = __importDefault(require("node:path"));
const node_url_1 = require("node:url");
const config_schema_js_1 = require("../channels/plugins/config-schema.js");
const boundary_file_read_js_1 = require("../infra/boundary-file-read.js");
const jiti_loader_cache_js_1 = require("../plugins/jiti-loader-cache.js");
const sdk_alias_js_1 = require("../plugins/sdk-alias.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const nodeRequire = (0, node_module_1.createRequire)(import.meta.url);
const jitiLoaders = new Map();
const loadedModuleExports = new Map();
const disableBundledEntrySourceFallbackEnv = "OPENCLAW_DISABLE_BUNDLED_ENTRY_SOURCE_FALLBACK";
function isTruthyEnvFlag(value) {
    return value !== undefined && !/^(?:0|false)$/iu.test(value.trim());
}
function resolveSpecifierCandidates(modulePath) {
    const ext = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(node_path_1.default.extname(modulePath));
    if (ext === ".js") {
        return [modulePath, modulePath.slice(0, -3) + ".ts"];
    }
    if (ext === ".mjs") {
        return [modulePath, modulePath.slice(0, -4) + ".mts"];
    }
    if (ext === ".cjs") {
        return [modulePath, modulePath.slice(0, -4) + ".cts"];
    }
    return [modulePath];
}
function resolveEntryBoundaryRoot(importMetaUrl) {
    return node_path_1.default.dirname((0, node_url_1.fileURLToPath)(importMetaUrl));
}
function addBundledEntryCandidates(candidates, basePath, boundaryRoot) {
    for (const candidate of resolveSpecifierCandidates(basePath)) {
        if (candidates.some((entry) => entry.path === candidate && entry.boundaryRoot === boundaryRoot)) {
            continue;
        }
        candidates.push({ path: candidate, boundaryRoot });
    }
}
function resolveBundledEntryModuleCandidates(importMetaUrl, specifier) {
    const importerPath = (0, node_url_1.fileURLToPath)(importMetaUrl);
    const importerDir = node_path_1.default.dirname(importerPath);
    const boundaryRoot = resolveEntryBoundaryRoot(importMetaUrl);
    const candidates = [];
    const primaryResolved = node_path_1.default.resolve(importerDir, specifier);
    addBundledEntryCandidates(candidates, primaryResolved, boundaryRoot);
    const sourceRelativeSpecifier = specifier.replace(/^\.\/src\//u, "./");
    if (sourceRelativeSpecifier !== specifier) {
        addBundledEntryCandidates(candidates, node_path_1.default.resolve(importerDir, sourceRelativeSpecifier), boundaryRoot);
    }
    const packageRoot = (0, sdk_alias_js_1.resolveLoaderPackageRoot)({
        modulePath: importerPath,
        moduleUrl: importMetaUrl,
        cwd: importerDir,
        argv1: process.argv[1],
    });
    if (!packageRoot) {
        return candidates;
    }
    const distExtensionsRoot = node_path_1.default.join(packageRoot, "dist", "extensions") + node_path_1.default.sep;
    if (!importerPath.startsWith(distExtensionsRoot)) {
        return candidates;
    }
    if (isTruthyEnvFlag(process.env[disableBundledEntrySourceFallbackEnv])) {
        return candidates;
    }
    const pluginDirName = node_path_1.default.basename(importerDir);
    const sourcePluginRoot = node_path_1.default.join(packageRoot, "extensions", pluginDirName);
    if (sourcePluginRoot === boundaryRoot) {
        return candidates;
    }
    addBundledEntryCandidates(candidates, node_path_1.default.resolve(sourcePluginRoot, specifier), sourcePluginRoot);
    if (sourceRelativeSpecifier !== specifier) {
        addBundledEntryCandidates(candidates, node_path_1.default.resolve(sourcePluginRoot, sourceRelativeSpecifier), sourcePluginRoot);
    }
    return candidates;
}
function formatBundledEntryUnknownError(error) {
    if (typeof error === "string") {
        return error;
    }
    if (error === undefined) {
        return "boundary validation failed";
    }
    try {
        return JSON.stringify(error);
    }
    catch {
        return "non-serializable error";
    }
}
function formatBundledEntryModuleOpenFailure(params) {
    const importerPath = (0, node_url_1.fileURLToPath)(params.importMetaUrl);
    const errorDetail = params.failure.error instanceof Error
        ? params.failure.error.message
        : formatBundledEntryUnknownError(params.failure.error);
    return [
        `bundled plugin entry "${params.specifier}" failed to open`,
        `from "${importerPath}"`,
        `(resolved "${params.resolvedPath}", plugin root "${params.boundaryRoot}",`,
        `reason "${params.failure.reason}"): ${errorDetail}`,
    ].join(" ");
}
function resolveBundledEntryModulePath(importMetaUrl, specifier) {
    const candidates = resolveBundledEntryModuleCandidates(importMetaUrl, specifier);
    const fallbackCandidate = candidates[0] ?? {
        path: node_path_1.default.resolve(node_path_1.default.dirname((0, node_url_1.fileURLToPath)(importMetaUrl)), specifier),
        boundaryRoot: resolveEntryBoundaryRoot(importMetaUrl),
    };
    let firstFailure = null;
    for (const candidate of candidates) {
        const opened = (0, boundary_file_read_js_1.openBoundaryFileSync)({
            absolutePath: candidate.path,
            rootPath: candidate.boundaryRoot,
            boundaryLabel: "plugin root",
            rejectHardlinks: false,
            skipLexicalRootCheck: true,
        });
        if (opened.ok) {
            node_fs_1.default.closeSync(opened.fd);
            return opened.path;
        }
        firstFailure ?? (firstFailure = { candidate, failure: opened });
    }
    const failure = firstFailure;
    if (!failure) {
        throw new Error(formatBundledEntryModuleOpenFailure({
            importMetaUrl,
            specifier,
            resolvedPath: fallbackCandidate.path,
            boundaryRoot: fallbackCandidate.boundaryRoot,
            failure: {
                ok: false,
                reason: "path",
                error: new Error(`ENOENT: no such file or directory, lstat '${fallbackCandidate.path}'`),
            },
        }));
    }
    throw new Error(formatBundledEntryModuleOpenFailure({
        importMetaUrl,
        specifier,
        resolvedPath: failure.candidate.path,
        boundaryRoot: failure.candidate.boundaryRoot,
        failure: failure.failure,
    }));
}
function getJiti(modulePath) {
    return (0, jiti_loader_cache_js_1.getCachedPluginJitiLoader)({
        cache: jitiLoaders,
        modulePath,
        importerUrl: import.meta.url,
        preferBuiltDist: true,
        jitiFilename: import.meta.url,
    });
}
function loadBundledEntryModuleSync(importMetaUrl, specifier) {
    const modulePath = resolveBundledEntryModulePath(importMetaUrl, specifier);
    const cached = loadedModuleExports.get(modulePath);
    if (cached !== undefined) {
        return cached;
    }
    let loaded;
    if (process.platform === "win32" &&
        modulePath.includes(`${node_path_1.default.sep}dist${node_path_1.default.sep}`) &&
        [".js", ".mjs", ".cjs"].includes((0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(node_path_1.default.extname(modulePath)))) {
        try {
            loaded = nodeRequire(modulePath);
        }
        catch {
            loaded = getJiti(modulePath)(modulePath);
        }
    }
    else {
        loaded = getJiti(modulePath)(modulePath);
    }
    loadedModuleExports.set(modulePath, loaded);
    return loaded;
}
function loadBundledEntryExportSync(importMetaUrl, reference) {
    const loaded = loadBundledEntryModuleSync(importMetaUrl, reference.specifier);
    const resolved = loaded && typeof loaded === "object" && "default" in loaded
        ? loaded.default
        : loaded;
    if (!reference.exportName) {
        return resolved;
    }
    const record = (resolved ?? loaded);
    if (!record || !(reference.exportName in record)) {
        throw new Error(`missing export "${reference.exportName}" from bundled entry module ${reference.specifier}`);
    }
    return record[reference.exportName];
}
function defineBundledChannelEntry({ id, name, description, importMetaUrl, plugin, secrets, configSchema, runtime, accountInspect, features, registerCliMetadata, registerFull, }) {
    const resolvedConfigSchema = typeof configSchema === "function"
        ? configSchema()
        : (configSchema ?? (0, config_schema_js_1.emptyChannelConfigSchema)());
    const loadChannelPlugin = () => loadBundledEntryExportSync(importMetaUrl, plugin);
    const loadChannelSecrets = secrets
        ? () => loadBundledEntryExportSync(importMetaUrl, secrets)
        : undefined;
    const loadChannelAccountInspector = accountInspect
        ? () => loadBundledEntryExportSync(importMetaUrl, accountInspect)
        : undefined;
    const setChannelRuntime = runtime
        ? (pluginRuntime) => {
            const setter = loadBundledEntryExportSync(importMetaUrl, runtime);
            setter(pluginRuntime);
        }
        : undefined;
    return {
        kind: "bundled-channel-entry",
        id,
        name,
        description,
        configSchema: resolvedConfigSchema,
        ...(features || accountInspect
            ? { features: { ...features, ...(accountInspect ? { accountInspect: true } : {}) } }
            : {}),
        register(api) {
            if (api.registrationMode === "cli-metadata") {
                registerCliMetadata?.(api);
                return;
            }
            setChannelRuntime?.(api.runtime);
            api.registerChannel({ plugin: loadChannelPlugin() });
            if (api.registrationMode !== "full") {
                return;
            }
            registerCliMetadata?.(api);
            registerFull?.(api);
        },
        loadChannelPlugin,
        ...(loadChannelSecrets ? { loadChannelSecrets } : {}),
        ...(loadChannelAccountInspector ? { loadChannelAccountInspector } : {}),
        ...(setChannelRuntime ? { setChannelRuntime } : {}),
    };
}
function defineBundledChannelSetupEntry({ importMetaUrl, plugin, secrets, runtime, legacyStateMigrations, legacySessionSurface, features, }) {
    // Bundled setup entries stay on a light path during setup-only/setup-runtime loads.
    // When runtime wiring is needed, expose only the setter so the loader can hand
    // the setup surface the active runtime without importing the full channel entry.
    const setChannelRuntime = runtime
        ? (pluginRuntime) => {
            const setter = loadBundledEntryExportSync(importMetaUrl, runtime);
            setter(pluginRuntime);
        }
        : undefined;
    const loadLegacyStateMigrationDetector = legacyStateMigrations
        ? () => loadBundledEntryExportSync(importMetaUrl, legacyStateMigrations)
        : undefined;
    const loadLegacySessionSurface = legacySessionSurface
        ? () => loadBundledEntryExportSync(importMetaUrl, legacySessionSurface)
        : undefined;
    return {
        kind: "bundled-channel-setup-entry",
        loadSetupPlugin: () => loadBundledEntryExportSync(importMetaUrl, plugin),
        ...(secrets
            ? {
                loadSetupSecrets: () => loadBundledEntryExportSync(importMetaUrl, secrets),
            }
            : {}),
        ...(loadLegacyStateMigrationDetector ? { loadLegacyStateMigrationDetector } : {}),
        ...(loadLegacySessionSurface ? { loadLegacySessionSurface } : {}),
        ...(setChannelRuntime ? { setChannelRuntime } : {}),
        ...(features ? { features } : {}),
    };
}
