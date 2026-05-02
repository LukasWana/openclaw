"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizeJitiAliasTargetPath = normalizeJitiAliasTargetPath;
exports.resolveLoaderPackageRoot = resolveLoaderPackageRoot;
exports.resolvePluginSdkAliasCandidateOrder = resolvePluginSdkAliasCandidateOrder;
exports.listPluginSdkAliasCandidates = listPluginSdkAliasCandidates;
exports.resolvePluginSdkAliasFile = resolvePluginSdkAliasFile;
exports.listPluginSdkExportedSubpaths = listPluginSdkExportedSubpaths;
exports.resolvePluginSdkScopedAliasMap = resolvePluginSdkScopedAliasMap;
exports.resolveExtensionApiAlias = resolveExtensionApiAlias;
exports.buildPluginLoaderAliasMap = buildPluginLoaderAliasMap;
exports.resolvePluginRuntimeModulePath = resolvePluginRuntimeModulePath;
exports.buildPluginLoaderJitiOptions = buildPluginLoaderJitiOptions;
exports.shouldPreferNativeJiti = shouldPreferNativeJiti;
exports.resolvePluginLoaderJitiTryNative = resolvePluginLoaderJitiTryNative;
exports.createPluginLoaderJitiCacheKey = createPluginLoaderJitiCacheKey;
exports.resolvePluginLoaderJitiConfig = resolvePluginLoaderJitiConfig;
exports.isBundledPluginExtensionPath = isBundledPluginExtensionPath;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const node_url_1 = require("node:url");
const openclaw_root_js_1 = require("../infra/openclaw-root.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const STARTUP_ARGV1 = process.argv[1];
function normalizeJitiAliasTargetPath(targetPath) {
    return process.platform === "win32" ? targetPath.replace(/\\/g, "/") : targetPath;
}
function resolveLoaderModulePath(params = {}) {
    return params.modulePath ?? (0, node_url_1.fileURLToPath)(params.moduleUrl ?? import.meta.url);
}
function readPluginSdkPackageJson(packageRoot) {
    try {
        const pkgRaw = node_fs_1.default.readFileSync(node_path_1.default.join(packageRoot, "package.json"), "utf-8");
        return JSON.parse(pkgRaw);
    }
    catch {
        return null;
    }
}
function isSafePluginSdkSubpathSegment(subpath) {
    return /^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(subpath);
}
function listPluginSdkSubpathsFromPackageJson(pkg) {
    return Object.keys(pkg.exports ?? {})
        .filter((key) => key.startsWith("./plugin-sdk/"))
        .map((key) => key.slice("./plugin-sdk/".length))
        .filter((subpath) => isSafePluginSdkSubpathSegment(subpath))
        .toSorted();
}
function hasTrustedOpenClawRootIndicator(params) {
    const packageExports = params.packageJson.exports ?? {};
    const hasPluginSdkRootExport = Object.prototype.hasOwnProperty.call(packageExports, "./plugin-sdk");
    if (!hasPluginSdkRootExport) {
        return false;
    }
    const hasCliEntryExport = Object.prototype.hasOwnProperty.call(packageExports, "./cli-entry");
    const hasOpenClawBin = (typeof params.packageJson.bin === "string" &&
        (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(params.packageJson.bin).includes("openclaw")) ||
        (typeof params.packageJson.bin === "object" &&
            params.packageJson.bin !== null &&
            typeof params.packageJson.bin.openclaw === "string");
    const hasOpenClawEntrypoint = node_fs_1.default.existsSync(node_path_1.default.join(params.packageRoot, "openclaw.mjs"));
    return hasCliEntryExport || hasOpenClawBin || hasOpenClawEntrypoint;
}
function readPluginSdkSubpathsFromPackageRoot(packageRoot) {
    const pkg = readPluginSdkPackageJson(packageRoot);
    if (!pkg) {
        return null;
    }
    if (!hasTrustedOpenClawRootIndicator({ packageRoot, packageJson: pkg })) {
        return null;
    }
    const subpaths = listPluginSdkSubpathsFromPackageJson(pkg);
    return subpaths.length > 0 ? subpaths : null;
}
function resolveTrustedOpenClawRootFromArgvHint(params) {
    if (!params.argv1) {
        return null;
    }
    const packageRoot = (0, openclaw_root_js_1.resolveOpenClawPackageRootSync)({
        cwd: params.cwd,
        argv1: params.argv1,
    });
    if (!packageRoot) {
        return null;
    }
    const packageJson = readPluginSdkPackageJson(packageRoot);
    if (!packageJson) {
        return null;
    }
    return hasTrustedOpenClawRootIndicator({ packageRoot, packageJson }) ? packageRoot : null;
}
function findNearestPluginSdkPackageRoot(startDir, maxDepth = 12) {
    let cursor = node_path_1.default.resolve(startDir);
    for (let i = 0; i < maxDepth; i += 1) {
        const subpaths = readPluginSdkSubpathsFromPackageRoot(cursor);
        if (subpaths) {
            return cursor;
        }
        const parent = node_path_1.default.dirname(cursor);
        if (parent === cursor) {
            break;
        }
        cursor = parent;
    }
    return null;
}
function resolveLoaderPackageRoot(params) {
    const cwd = params.cwd ?? node_path_1.default.dirname(params.modulePath);
    const fromModulePath = (0, openclaw_root_js_1.resolveOpenClawPackageRootSync)({ cwd });
    if (fromModulePath) {
        return fromModulePath;
    }
    const argv1 = params.argv1 ?? process.argv[1];
    const moduleUrl = params.moduleUrl ?? (params.modulePath ? undefined : import.meta.url);
    return (0, openclaw_root_js_1.resolveOpenClawPackageRootSync)({
        cwd,
        ...(argv1 ? { argv1 } : {}),
        ...(moduleUrl ? { moduleUrl } : {}),
    });
}
function resolveLoaderPluginSdkPackageRoot(params) {
    const cwd = params.cwd ?? node_path_1.default.dirname(params.modulePath);
    const fromCwd = (0, openclaw_root_js_1.resolveOpenClawPackageRootSync)({ cwd });
    const fromExplicitHints = resolveTrustedOpenClawRootFromArgvHint({ cwd, argv1: params.argv1 }) ??
        (params.moduleUrl
            ? (0, openclaw_root_js_1.resolveOpenClawPackageRootSync)({
                cwd,
                moduleUrl: params.moduleUrl,
            })
            : null);
    return (fromCwd ??
        fromExplicitHints ??
        findNearestPluginSdkPackageRoot(node_path_1.default.dirname(params.modulePath)) ??
        (params.cwd ? findNearestPluginSdkPackageRoot(params.cwd) : null) ??
        findNearestPluginSdkPackageRoot(process.cwd()));
}
function resolvePluginSdkAliasCandidateOrder(params) {
    if (params.pluginSdkResolution === "dist") {
        return ["dist", "src"];
    }
    if (params.pluginSdkResolution === "src") {
        return ["src", "dist"];
    }
    const normalizedModulePath = params.modulePath.replace(/\\/g, "/");
    const isDistRuntime = normalizedModulePath.includes("/dist/");
    return isDistRuntime || params.isProduction ? ["dist", "src"] : ["src", "dist"];
}
function listPluginSdkAliasCandidates(params) {
    const orderedKinds = resolvePluginSdkAliasCandidateOrder({
        modulePath: params.modulePath,
        isProduction: process.env.NODE_ENV === "production",
        pluginSdkResolution: params.pluginSdkResolution,
    });
    const packageRoot = resolveLoaderPluginSdkPackageRoot(params);
    if (packageRoot) {
        const candidateMap = {
            src: node_path_1.default.join(packageRoot, "src", "plugin-sdk", params.srcFile),
            dist: node_path_1.default.join(packageRoot, "dist", "plugin-sdk", params.distFile),
        };
        return orderedKinds.map((kind) => candidateMap[kind]);
    }
    let cursor = node_path_1.default.dirname(params.modulePath);
    const candidates = [];
    for (let i = 0; i < 6; i += 1) {
        const candidateMap = {
            src: node_path_1.default.join(cursor, "src", "plugin-sdk", params.srcFile),
            dist: node_path_1.default.join(cursor, "dist", "plugin-sdk", params.distFile),
        };
        for (const kind of orderedKinds) {
            candidates.push(candidateMap[kind]);
        }
        const parent = node_path_1.default.dirname(cursor);
        if (parent === cursor) {
            break;
        }
        cursor = parent;
    }
    return candidates;
}
function resolvePluginSdkAliasFile(params) {
    try {
        const modulePath = resolveLoaderModulePath(params);
        for (const candidate of listPluginSdkAliasCandidates({
            srcFile: params.srcFile,
            distFile: params.distFile,
            modulePath,
            argv1: params.argv1,
            cwd: params.cwd,
            moduleUrl: params.moduleUrl,
            pluginSdkResolution: params.pluginSdkResolution,
        })) {
            if (node_fs_1.default.existsSync(candidate)) {
                return candidate;
            }
        }
    }
    catch {
        // ignore
    }
    return null;
}
const cachedPluginSdkExportedSubpaths = new Map();
const cachedPluginSdkScopedAliasMaps = new Map();
const PLUGIN_SDK_PACKAGE_NAMES = ["openclaw/plugin-sdk", "@openclaw/plugin-sdk"];
const PLUGIN_SDK_SOURCE_CANDIDATE_EXTENSIONS = [
    ".ts",
    ".mts",
    ".js",
    ".mjs",
    ".cts",
    ".cjs",
];
function readPrivateLocalOnlyPluginSdkSubpaths(packageRoot) {
    try {
        const raw = node_fs_1.default.readFileSync(node_path_1.default.join(packageRoot, "scripts", "lib", "plugin-sdk-private-local-only-subpaths.json"), "utf-8");
        const parsed = JSON.parse(raw);
        if (!Array.isArray(parsed)) {
            return [];
        }
        return parsed.filter((subpath) => isSafePluginSdkSubpathSegment(subpath));
    }
    catch {
        return [];
    }
}
function shouldIncludePrivateLocalOnlyPluginSdkSubpaths() {
    return process.env.OPENCLAW_ENABLE_PRIVATE_QA_CLI === "1";
}
function hasPluginSdkSubpathArtifact(packageRoot, subpath) {
    const distPath = node_path_1.default.join(packageRoot, "dist", "plugin-sdk", `${subpath}.js`);
    if (node_fs_1.default.existsSync(distPath)) {
        return true;
    }
    return PLUGIN_SDK_SOURCE_CANDIDATE_EXTENSIONS.some((ext) => node_fs_1.default.existsSync(node_path_1.default.join(packageRoot, "src", "plugin-sdk", `${subpath}${ext}`)));
}
function listPrivateLocalOnlyPluginSdkSubpaths(packageRoot) {
    if (!shouldIncludePrivateLocalOnlyPluginSdkSubpaths()) {
        return [];
    }
    return readPrivateLocalOnlyPluginSdkSubpaths(packageRoot).filter((subpath) => hasPluginSdkSubpathArtifact(packageRoot, subpath));
}
function listPluginSdkExportedSubpaths(params = {}) {
    const modulePath = params.modulePath ?? (0, node_url_1.fileURLToPath)(import.meta.url);
    const packageRoot = resolveLoaderPluginSdkPackageRoot({
        modulePath,
        argv1: params.argv1,
        moduleUrl: params.moduleUrl,
    });
    if (!packageRoot) {
        return [];
    }
    const cacheKey = `${packageRoot}::privateQa=${shouldIncludePrivateLocalOnlyPluginSdkSubpaths() ? "1" : "0"}`;
    const cached = cachedPluginSdkExportedSubpaths.get(cacheKey);
    if (cached) {
        return cached;
    }
    const subpaths = [
        ...new Set([
            ...(readPluginSdkSubpathsFromPackageRoot(packageRoot) ?? []),
            ...listPrivateLocalOnlyPluginSdkSubpaths(packageRoot),
        ]),
    ].toSorted();
    cachedPluginSdkExportedSubpaths.set(cacheKey, subpaths);
    return subpaths;
}
function resolvePluginSdkScopedAliasMap(params = {}) {
    const modulePath = params.modulePath ?? (0, node_url_1.fileURLToPath)(import.meta.url);
    const packageRoot = resolveLoaderPluginSdkPackageRoot({
        modulePath,
        argv1: params.argv1,
        moduleUrl: params.moduleUrl,
    });
    if (!packageRoot) {
        return {};
    }
    const orderedKinds = resolvePluginSdkAliasCandidateOrder({
        modulePath,
        isProduction: process.env.NODE_ENV === "production",
        pluginSdkResolution: params.pluginSdkResolution,
    });
    const cacheKey = `${packageRoot}::${orderedKinds.join(",")}::privateQa=${shouldIncludePrivateLocalOnlyPluginSdkSubpaths() ? "1" : "0"}`;
    const cached = cachedPluginSdkScopedAliasMaps.get(cacheKey);
    if (cached) {
        return cached;
    }
    const aliasMap = {};
    for (const subpath of listPluginSdkExportedSubpaths({
        modulePath,
        argv1: params.argv1,
        moduleUrl: params.moduleUrl,
        pluginSdkResolution: params.pluginSdkResolution,
    })) {
        for (const kind of orderedKinds) {
            if (kind === "dist") {
                const candidate = node_path_1.default.join(packageRoot, "dist", "plugin-sdk", `${subpath}.js`);
                if (node_fs_1.default.existsSync(candidate)) {
                    for (const packageName of PLUGIN_SDK_PACKAGE_NAMES) {
                        aliasMap[`${packageName}/${subpath}`] = candidate;
                    }
                    break;
                }
                continue;
            }
            for (const ext of PLUGIN_SDK_SOURCE_CANDIDATE_EXTENSIONS) {
                const candidate = node_path_1.default.join(packageRoot, "src", "plugin-sdk", `${subpath}${ext}`);
                if (!node_fs_1.default.existsSync(candidate)) {
                    continue;
                }
                for (const packageName of PLUGIN_SDK_PACKAGE_NAMES) {
                    aliasMap[`${packageName}/${subpath}`] = candidate;
                }
                break;
            }
            if (Object.prototype.hasOwnProperty.call(aliasMap, `openclaw/plugin-sdk/${subpath}`)) {
                break;
            }
        }
    }
    cachedPluginSdkScopedAliasMaps.set(cacheKey, aliasMap);
    return aliasMap;
}
function resolveExtensionApiAlias(params = {}) {
    try {
        const modulePath = resolveLoaderModulePath(params);
        const packageRoot = resolveLoaderPackageRoot({ ...params, modulePath });
        if (!packageRoot) {
            return null;
        }
        const orderedKinds = resolvePluginSdkAliasCandidateOrder({
            modulePath,
            isProduction: process.env.NODE_ENV === "production",
            pluginSdkResolution: params.pluginSdkResolution,
        });
        for (const kind of orderedKinds) {
            if (kind === "dist") {
                const candidate = node_path_1.default.join(packageRoot, "dist", "extensionAPI.js");
                if (node_fs_1.default.existsSync(candidate)) {
                    return candidate;
                }
                continue;
            }
            for (const ext of PLUGIN_SDK_SOURCE_CANDIDATE_EXTENSIONS) {
                const candidate = node_path_1.default.join(packageRoot, "src", `extensionAPI${ext}`);
                if (node_fs_1.default.existsSync(candidate)) {
                    return candidate;
                }
            }
        }
    }
    catch {
        // ignore
    }
    return null;
}
function buildPluginLoaderAliasMap(modulePath, argv1 = STARTUP_ARGV1, moduleUrl, pluginSdkResolution = "auto") {
    const pluginSdkAlias = resolvePluginSdkAliasFile({
        srcFile: "root-alias.cjs",
        distFile: "root-alias.cjs",
        modulePath,
        argv1,
        moduleUrl,
        pluginSdkResolution,
    });
    const extensionApiAlias = resolveExtensionApiAlias({ modulePath, pluginSdkResolution });
    return {
        ...(extensionApiAlias
            ? { "openclaw/extension-api": normalizeJitiAliasTargetPath(extensionApiAlias) }
            : {}),
        ...(pluginSdkAlias
            ? Object.fromEntries(PLUGIN_SDK_PACKAGE_NAMES.map((packageName) => [
                packageName,
                normalizeJitiAliasTargetPath(pluginSdkAlias),
            ]))
            : {}),
        ...Object.fromEntries(Object.entries(resolvePluginSdkScopedAliasMap({ modulePath, argv1, moduleUrl, pluginSdkResolution })).map(([key, value]) => [key, normalizeJitiAliasTargetPath(value)])),
    };
}
function resolvePluginRuntimeModulePath(params = {}) {
    try {
        const modulePath = resolveLoaderModulePath(params);
        const orderedKinds = resolvePluginSdkAliasCandidateOrder({
            modulePath,
            isProduction: process.env.NODE_ENV === "production",
            pluginSdkResolution: params.pluginSdkResolution,
        });
        const packageRoot = resolveLoaderPackageRoot({ ...params, modulePath });
        const candidates = packageRoot
            ? orderedKinds.map((kind) => kind === "src"
                ? node_path_1.default.join(packageRoot, "src", "plugins", "runtime", "index.ts")
                : node_path_1.default.join(packageRoot, "dist", "plugins", "runtime", "index.js"))
            : [
                node_path_1.default.join(node_path_1.default.dirname(modulePath), "runtime", "index.ts"),
                node_path_1.default.join(node_path_1.default.dirname(modulePath), "runtime", "index.js"),
            ];
        for (const candidate of candidates) {
            if (node_fs_1.default.existsSync(candidate)) {
                return candidate;
            }
        }
    }
    catch {
        // ignore
    }
    return null;
}
function buildPluginLoaderJitiOptions(aliasMap) {
    return {
        interopDefault: true,
        // Prefer Node's native sync ESM loader for built dist/*.js modules so
        // bundled plugins and plugin-sdk subpaths stay on the canonical module graph.
        tryNative: true,
        extensions: [".ts", ".tsx", ".mts", ".cts", ".mtsx", ".ctsx", ".js", ".mjs", ".cjs", ".json"],
        ...(Object.keys(aliasMap).length > 0
            ? {
                alias: aliasMap,
            }
            : {}),
    };
}
function supportsNativeJitiRuntime() {
    const versions = process.versions;
    return typeof versions.bun !== "string" && process.platform !== "win32";
}
function isBundledPluginDistModulePath(modulePath) {
    return modulePath.replace(/\\/g, "/").includes("/dist/extensions/");
}
function shouldPreferNativeJiti(modulePath) {
    if (!supportsNativeJitiRuntime()) {
        return false;
    }
    switch ((0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(node_path_1.default.extname(modulePath))) {
        case ".js":
        case ".mjs":
        case ".cjs":
        case ".json":
            return true;
        default:
            return false;
    }
}
function resolvePluginLoaderJitiTryNative(modulePath, options) {
    if (isBundledPluginDistModulePath(modulePath)) {
        return false;
    }
    return (shouldPreferNativeJiti(modulePath) ||
        (supportsNativeJitiRuntime() &&
            options?.preferBuiltDist === true &&
            modulePath.includes(`${node_path_1.default.sep}dist${node_path_1.default.sep}`)));
}
function createPluginLoaderJitiCacheKey(params) {
    return JSON.stringify({
        tryNative: params.tryNative,
        aliasMap: Object.entries(params.aliasMap).toSorted(([left], [right]) => left.localeCompare(right)),
    });
}
function resolvePluginLoaderJitiConfig(params) {
    const tryNative = resolvePluginLoaderJitiTryNative(params.modulePath, params.preferBuiltDist ? { preferBuiltDist: true } : {});
    const aliasMap = buildPluginLoaderAliasMap(params.modulePath, params.argv1, params.moduleUrl);
    return {
        tryNative,
        aliasMap,
        cacheKey: createPluginLoaderJitiCacheKey({
            tryNative,
            aliasMap,
        }),
    };
}
function isBundledPluginExtensionPath(params) {
    const normalizedModulePath = node_path_1.default.resolve(params.modulePath);
    const roots = [
        params.bundledPluginsDir ? node_path_1.default.resolve(params.bundledPluginsDir) : null,
        node_path_1.default.join(params.openClawPackageRoot, "extensions"),
        node_path_1.default.join(params.openClawPackageRoot, "dist", "extensions"),
        node_path_1.default.join(params.openClawPackageRoot, "dist-runtime", "extensions"),
    ].filter((root) => typeof root === "string");
    return roots.some((root) => normalizedModulePath === root || normalizedModulePath.startsWith(`${root}${node_path_1.default.sep}`));
}
