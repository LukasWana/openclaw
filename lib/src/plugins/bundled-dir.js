"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveBundledPluginsDir = resolveBundledPluginsDir;
const node_fs_1 = __importDefault(require("node:fs"));
const node_os_1 = __importDefault(require("node:os"));
const node_path_1 = __importDefault(require("node:path"));
const node_url_1 = require("node:url");
const openclaw_root_js_1 = require("../infra/openclaw-root.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const utils_js_1 = require("../utils.js");
const DISABLED_BUNDLED_PLUGINS_DIR = node_path_1.default.join(node_os_1.default.tmpdir(), "openclaw-empty-bundled-plugins");
function bundledPluginsDisabled(env) {
    const raw = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(env.OPENCLAW_DISABLE_BUNDLED_PLUGINS);
    return raw === "1" || raw === "true";
}
function resolveDisabledBundledPluginsDir() {
    node_fs_1.default.mkdirSync(DISABLED_BUNDLED_PLUGINS_DIR, { recursive: true });
    return DISABLED_BUNDLED_PLUGINS_DIR;
}
function isSourceCheckoutRoot(packageRoot) {
    return (node_fs_1.default.existsSync(node_path_1.default.join(packageRoot, ".git")) &&
        node_fs_1.default.existsSync(node_path_1.default.join(packageRoot, "src")) &&
        node_fs_1.default.existsSync(node_path_1.default.join(packageRoot, "extensions")));
}
function hasUsableBundledPluginTree(pluginsDir) {
    if (!node_fs_1.default.existsSync(pluginsDir)) {
        return false;
    }
    try {
        return node_fs_1.default.readdirSync(pluginsDir, { withFileTypes: true }).some((entry) => {
            if (!entry.isDirectory()) {
                return false;
            }
            const pluginDir = node_path_1.default.join(pluginsDir, entry.name);
            return (node_fs_1.default.existsSync(node_path_1.default.join(pluginDir, "package.json")) ||
                node_fs_1.default.existsSync(node_path_1.default.join(pluginDir, "openclaw.plugin.json")));
        });
    }
    catch {
        return false;
    }
}
function runningSourceTypeScriptProcess() {
    const argv1 = process.argv[1]?.toLowerCase();
    if (argv1?.endsWith(".ts") ||
        argv1?.endsWith(".tsx") ||
        argv1?.endsWith(".mts") ||
        argv1?.endsWith(".cts")) {
        return true;
    }
    for (let index = 0; index < process.execArgv.length; index += 1) {
        const arg = process.execArgv[index]?.toLowerCase();
        if (!arg) {
            continue;
        }
        if (arg === "tsx" || arg.includes("tsx/register")) {
            return true;
        }
        if ((arg === "--import" || arg === "--loader") && process.execArgv[index + 1]) {
            const next = process.execArgv[index + 1].toLowerCase();
            if (next === "tsx" || next.includes("tsx/")) {
                return true;
            }
        }
    }
    return false;
}
function resolveBundledDirFromPackageRoot(packageRoot, preferSourceCheckout) {
    const sourceExtensionsDir = node_path_1.default.join(packageRoot, "extensions");
    const builtExtensionsDir = node_path_1.default.join(packageRoot, "dist", "extensions");
    const sourceCheckout = isSourceCheckoutRoot(packageRoot);
    if (preferSourceCheckout && node_fs_1.default.existsSync(sourceExtensionsDir)) {
        return sourceExtensionsDir;
    }
    // Local source checkouts stage a runtime-complete bundled plugin tree under
    // dist-runtime/. Prefer that over source extensions only when the paired
    // dist/ tree exists; otherwise wrappers can drift ahead of the last build.
    const runtimeExtensionsDir = node_path_1.default.join(packageRoot, "dist-runtime", "extensions");
    const hasUsableRuntimeTree = sourceCheckout
        ? hasUsableBundledPluginTree(runtimeExtensionsDir)
        : node_fs_1.default.existsSync(runtimeExtensionsDir);
    const hasUsableBuiltTree = sourceCheckout
        ? hasUsableBundledPluginTree(builtExtensionsDir)
        : node_fs_1.default.existsSync(builtExtensionsDir);
    if (hasUsableRuntimeTree && hasUsableBuiltTree) {
        return runtimeExtensionsDir;
    }
    if (hasUsableBuiltTree) {
        return builtExtensionsDir;
    }
    if (sourceCheckout && node_fs_1.default.existsSync(sourceExtensionsDir)) {
        return sourceExtensionsDir;
    }
    return undefined;
}
function resolveBundledPluginsDir(env = process.env) {
    if (bundledPluginsDisabled(env)) {
        return resolveDisabledBundledPluginsDir();
    }
    const override = env.OPENCLAW_BUNDLED_PLUGINS_DIR?.trim();
    if (override) {
        const resolvedOverride = (0, utils_js_1.resolveUserPath)(override, env);
        if (node_fs_1.default.existsSync(resolvedOverride)) {
            return resolvedOverride;
        }
        // Installed CLIs can inherit stale bundled-dir overrides from older shells
        // or debug sessions. Prefer the package that owns argv[1] over a broken
        // override so bundled providers keep working in packaged installs.
        try {
            const argvPackageRoot = (0, openclaw_root_js_1.resolveOpenClawPackageRootSync)({ argv1: process.argv[1] });
            if (argvPackageRoot && !isSourceCheckoutRoot(argvPackageRoot)) {
                const argvFallback = resolveBundledDirFromPackageRoot(argvPackageRoot, false);
                if (argvFallback) {
                    return argvFallback;
                }
            }
        }
        catch {
            // ignore
        }
        return resolvedOverride;
    }
    const preferSourceCheckout = Boolean(env.VITEST) || runningSourceTypeScriptProcess();
    try {
        const packageRoots = [
            (0, openclaw_root_js_1.resolveOpenClawPackageRootSync)({ argv1: process.argv[1] }),
            (0, openclaw_root_js_1.resolveOpenClawPackageRootSync)({ cwd: process.cwd() }),
            (0, openclaw_root_js_1.resolveOpenClawPackageRootSync)({ moduleUrl: import.meta.url }),
        ].filter((entry, index, all) => Boolean(entry) && all.indexOf(entry) === index);
        for (const packageRoot of packageRoots) {
            const bundledDir = resolveBundledDirFromPackageRoot(packageRoot, preferSourceCheckout);
            if (bundledDir) {
                return bundledDir;
            }
        }
    }
    catch {
        // ignore
    }
    // bun --compile: ship a sibling bundled plugin tree next to the executable.
    try {
        const execDir = node_path_1.default.dirname(process.execPath);
        const siblingBuilt = node_path_1.default.join(execDir, "dist", "extensions");
        if (node_fs_1.default.existsSync(siblingBuilt)) {
            return siblingBuilt;
        }
        const sibling = node_path_1.default.join(execDir, "extensions");
        if (node_fs_1.default.existsSync(sibling)) {
            return sibling;
        }
    }
    catch {
        // ignore
    }
    // npm/dev: walk up from this module to find the bundled plugin tree at the package root.
    try {
        let cursor = node_path_1.default.dirname((0, node_url_1.fileURLToPath)(import.meta.url));
        for (let i = 0; i < 6; i += 1) {
            const candidate = node_path_1.default.join(cursor, "extensions");
            if (node_fs_1.default.existsSync(candidate)) {
                return candidate;
            }
            const parent = node_path_1.default.dirname(cursor);
            if (parent === cursor) {
                break;
            }
            cursor = parent;
        }
    }
    catch {
        // ignore
    }
    return undefined;
}
