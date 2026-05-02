"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.OPENCLAW_MAIN_PACKAGE_SPEC = void 0;
exports.isMainPackageTarget = isMainPackageTarget;
exports.isExplicitPackageInstallSpec = isExplicitPackageInstallSpec;
exports.resolveExpectedInstalledVersionFromSpec = resolveExpectedInstalledVersionFromSpec;
exports.collectInstalledGlobalPackageErrors = collectInstalledGlobalPackageErrors;
exports.canResolveRegistryVersionForPackageTarget = canResolveRegistryVersionForPackageTarget;
exports.resolveGlobalInstallSpec = resolveGlobalInstallSpec;
exports.createGlobalInstallEnv = createGlobalInstallEnv;
exports.resolveGlobalInstallCommand = resolveGlobalInstallCommand;
exports.resolveGlobalRoot = resolveGlobalRoot;
exports.resolveGlobalPackageRoot = resolveGlobalPackageRoot;
exports.resolveGlobalInstallTarget = resolveGlobalInstallTarget;
exports.detectGlobalInstallManagerForRoot = detectGlobalInstallManagerForRoot;
exports.detectGlobalInstallManagerByPresence = detectGlobalInstallManagerByPresence;
exports.globalInstallArgs = globalInstallArgs;
exports.globalInstallFallbackArgs = globalInstallFallbackArgs;
exports.cleanupGlobalRenameDirs = cleanupGlobalRenameDirs;
const node_fs_1 = __importDefault(require("node:fs"));
const promises_1 = __importDefault(require("node:fs/promises"));
const node_os_1 = __importDefault(require("node:os"));
const node_path_1 = __importDefault(require("node:path"));
const runtime_sidecar_paths_js_1 = require("../plugins/runtime-sidecar-paths.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const utils_js_1 = require("../utils.js");
const npm_update_compat_sidecars_js_1 = require("./npm-update-compat-sidecars.js");
const package_dist_inventory_js_1 = require("./package-dist-inventory.js");
const package_json_js_1 = require("./package-json.js");
const path_prepend_js_1 = require("./path-prepend.js");
const runtime_guard_js_1 = require("./runtime-guard.js");
const PRIMARY_PACKAGE_NAME = "openclaw";
const ALL_PACKAGE_NAMES = [PRIMARY_PACKAGE_NAME];
const GLOBAL_RENAME_PREFIX = ".";
exports.OPENCLAW_MAIN_PACKAGE_SPEC = "github:openclaw/openclaw#main";
const COREPACK_ENABLE_DOWNLOAD_PROMPT_DEFAULT = "0";
const NPM_GLOBAL_INSTALL_QUIET_FLAGS = ["--no-fund", "--no-audit", "--loglevel=error"];
const NPM_GLOBAL_INSTALL_OMIT_OPTIONAL_FLAGS = [
    "--omit=optional",
    ...NPM_GLOBAL_INSTALL_QUIET_FLAGS,
];
const FIRST_PACKAGED_DIST_INVENTORY_VERSION = { major: 2026, minor: 4, patch: 15 };
function normalizePackageTarget(value) {
    return value.trim();
}
function isMainPackageTarget(value) {
    return (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(normalizePackageTarget(value)) === "main";
}
function isExplicitPackageInstallSpec(value) {
    const trimmed = normalizePackageTarget(value);
    if (!trimmed) {
        return false;
    }
    return (trimmed.includes("://") ||
        trimmed.includes("#") ||
        /^(?:file|github|git\+ssh|git\+https|git\+http|git\+file|npm):/i.test(trimmed));
}
function resolveExpectedInstalledVersionFromSpec(packageName, spec) {
    const normalizedPackageName = packageName.trim();
    const normalizedSpec = normalizePackageTarget(spec);
    if (!normalizedPackageName || !normalizedSpec.startsWith(`${normalizedPackageName}@`)) {
        return null;
    }
    const rawVersion = normalizedSpec.slice(normalizedPackageName.length + 1).trim();
    if (!rawVersion ||
        rawVersion.includes("/") ||
        rawVersion.includes(":") ||
        rawVersion.includes("#") ||
        /^(latest|beta|next|main)$/i.test(rawVersion)) {
        return null;
    }
    return rawVersion;
}
async function collectInstalledGlobalPackageErrors(params) {
    const errors = [];
    const installedVersion = await (0, package_json_js_1.readPackageVersion)(params.packageRoot);
    if (params.expectedVersion && installedVersion !== params.expectedVersion) {
        errors.push(`expected installed version ${params.expectedVersion}, found ${installedVersion ?? "<missing>"}`);
    }
    errors.push(...(await collectInstalledPackageDistErrors({
        packageRoot: params.packageRoot,
        installedVersion,
        expectedVersion: params.expectedVersion,
    })));
    return errors;
}
function shouldRequirePackagedDistInventory(version) {
    const parsed = (0, runtime_guard_js_1.parseSemver)(version ?? null);
    if (!parsed) {
        return false;
    }
    if (parsed.major !== FIRST_PACKAGED_DIST_INVENTORY_VERSION.major) {
        return parsed.major > FIRST_PACKAGED_DIST_INVENTORY_VERSION.major;
    }
    if (parsed.minor !== FIRST_PACKAGED_DIST_INVENTORY_VERSION.minor) {
        return parsed.minor > FIRST_PACKAGED_DIST_INVENTORY_VERSION.minor;
    }
    return parsed.patch >= FIRST_PACKAGED_DIST_INVENTORY_VERSION.patch;
}
async function collectInstalledPackageDistErrors(params) {
    const criticalPaths = await collectCriticalInstalledPackageDistPaths(params.packageRoot);
    let inventoryFiles = null;
    let inventoryError = null;
    try {
        inventoryFiles = await (0, package_dist_inventory_js_1.readPackageDistInventoryIfPresent)(params.packageRoot);
    }
    catch {
        inventoryError = `invalid package dist inventory ${package_dist_inventory_js_1.PACKAGE_DIST_INVENTORY_RELATIVE_PATH}`;
    }
    if (inventoryFiles !== null) {
        const actualFiles = await (0, package_dist_inventory_js_1.collectPackageDistInventory)(params.packageRoot);
        const inventoryErrors = await collectInstalledPathErrors({
            packageRoot: params.packageRoot,
            expectedFiles: inventoryFiles,
            actualFiles,
            missingMessage: (relativePath) => `missing packaged dist file ${relativePath}`,
            unexpectedMessage: (relativePath) => `unexpected packaged dist file ${relativePath}`,
        });
        const inventorySet = new Set(inventoryFiles);
        const supplementalCriticalPaths = criticalPaths.filter((relativePath) => !inventorySet.has(relativePath));
        if (supplementalCriticalPaths.length === 0) {
            return inventoryErrors;
        }
        return [
            ...inventoryErrors,
            ...(await collectInstalledPathErrors({
                packageRoot: params.packageRoot,
                expectedFiles: supplementalCriticalPaths,
                actualFiles,
                missingMessage: (relativePath) => `missing bundled runtime sidecar ${relativePath}`,
            })),
        ];
    }
    const criticalErrors = await collectInstalledPathErrors({
        packageRoot: params.packageRoot,
        expectedFiles: await collectLegacyInstalledPackageDistPaths(params.packageRoot),
        actualFiles: null,
        missingMessage: (relativePath) => `missing bundled runtime sidecar ${relativePath}`,
    });
    if (inventoryError) {
        return [inventoryError, ...criticalErrors];
    }
    if (shouldRequirePackagedDistInventory(params.installedVersion) ||
        shouldRequirePackagedDistInventory(params.expectedVersion)) {
        return [
            `missing package dist inventory ${package_dist_inventory_js_1.PACKAGE_DIST_INVENTORY_RELATIVE_PATH}`,
            ...criticalErrors,
        ];
    }
    return criticalErrors;
}
async function collectLegacyInstalledPackageDistPaths(packageRoot) {
    const expectedFiles = new Set(npm_update_compat_sidecars_js_1.NPM_UPDATE_COMPAT_SIDECAR_PATHS);
    for (const relativePath of await collectCriticalInstalledPackageDistPaths(packageRoot)) {
        expectedFiles.add(relativePath);
    }
    return [...expectedFiles].toSorted((left, right) => left.localeCompare(right));
}
async function collectCriticalInstalledPackageDistPaths(packageRoot) {
    const expectedFiles = new Set();
    await Promise.all(runtime_sidecar_paths_js_1.BUNDLED_RUNTIME_SIDECAR_PATHS.map(async (relativePath) => {
        if (npm_update_compat_sidecars_js_1.NPM_UPDATE_COMPAT_SIDECAR_PATHS.has(relativePath)) {
            return;
        }
        const pluginRoot = resolveBundledPluginRoot(relativePath);
        if (pluginRoot === null) {
            return;
        }
        if (npm_update_compat_sidecars_js_1.NPM_UPDATE_OMITTED_BUNDLED_PLUGIN_ROOTS.has(pluginRoot)) {
            return;
        }
        if ((await (0, utils_js_1.pathExists)(node_path_1.default.join(packageRoot, pluginRoot, "package.json"))) ||
            (await (0, utils_js_1.pathExists)(node_path_1.default.join(packageRoot, pluginRoot, "openclaw.plugin.json")))) {
            expectedFiles.add(relativePath);
        }
    }));
    return [...expectedFiles].toSorted((left, right) => left.localeCompare(right));
}
function resolveBundledPluginRoot(relativePath) {
    const match = /^dist\/extensions\/[^/]+/u.exec(relativePath);
    return match ? match[0] : null;
}
async function collectInstalledPathErrors(params) {
    const errors = [];
    const actualSet = params.actualFiles ? new Set(params.actualFiles) : null;
    for (const relativePath of params.expectedFiles) {
        const exists = actualSet !== null
            ? actualSet.has(relativePath)
            : await (0, utils_js_1.pathExists)(node_path_1.default.join(params.packageRoot, relativePath));
        if (!exists) {
            errors.push(params.missingMessage(relativePath));
        }
    }
    if (actualSet !== null && params.unexpectedMessage) {
        const expectedSet = new Set(params.expectedFiles);
        for (const relativePath of params.actualFiles ?? []) {
            if (!expectedSet.has(relativePath)) {
                errors.push(params.unexpectedMessage(relativePath));
            }
        }
    }
    return errors;
}
function canResolveRegistryVersionForPackageTarget(value) {
    const trimmed = normalizePackageTarget(value);
    if (!trimmed) {
        return true;
    }
    return !isMainPackageTarget(trimmed) && !isExplicitPackageInstallSpec(trimmed);
}
async function resolvePortableGitPathPrepend(env) {
    if (process.platform !== "win32") {
        return [];
    }
    const localAppData = env?.LOCALAPPDATA?.trim() || process.env.LOCALAPPDATA?.trim();
    if (!localAppData) {
        return [];
    }
    const portableGitRoot = node_path_1.default.join(localAppData, "OpenClaw", "deps", "portable-git");
    const candidates = [
        node_path_1.default.join(portableGitRoot, "mingw64", "bin"),
        node_path_1.default.join(portableGitRoot, "usr", "bin"),
        node_path_1.default.join(portableGitRoot, "cmd"),
        node_path_1.default.join(portableGitRoot, "bin"),
    ];
    const existing = [];
    for (const candidate of candidates) {
        if (await (0, utils_js_1.pathExists)(candidate)) {
            existing.push(candidate);
        }
    }
    return existing;
}
function applyWindowsPackageInstallEnv(env) {
    if (process.platform !== "win32") {
        return;
    }
    env.NPM_CONFIG_UPDATE_NOTIFIER = "false";
    env.NPM_CONFIG_FUND = "false";
    env.NPM_CONFIG_AUDIT = "false";
    env.NODE_LLAMA_CPP_SKIP_DOWNLOAD = "1";
}
function applyCorepackDownloadPromptEnv(env) {
    const current = env.COREPACK_ENABLE_DOWNLOAD_PROMPT?.trim();
    if (!current) {
        env.COREPACK_ENABLE_DOWNLOAD_PROMPT = COREPACK_ENABLE_DOWNLOAD_PROMPT_DEFAULT;
    }
}
function resolveGlobalInstallSpec(params) {
    const override = params.env?.OPENCLAW_UPDATE_PACKAGE_SPEC?.trim() ||
        process.env.OPENCLAW_UPDATE_PACKAGE_SPEC?.trim();
    if (override) {
        return override;
    }
    const target = normalizePackageTarget(params.tag);
    if (isMainPackageTarget(target)) {
        return exports.OPENCLAW_MAIN_PACKAGE_SPEC;
    }
    if (isExplicitPackageInstallSpec(target)) {
        return target;
    }
    return `${params.packageName}@${target}`;
}
async function createGlobalInstallEnv(env) {
    const pathPrepend = await resolvePortableGitPathPrepend(env);
    const sourceEnv = env ?? process.env;
    const hasCorepackDownloadPromptSetting = Boolean(sourceEnv.COREPACK_ENABLE_DOWNLOAD_PROMPT?.trim());
    const requiresMergedEnv = pathPrepend.length > 0 || process.platform === "win32" || !hasCorepackDownloadPromptSetting;
    if (!requiresMergedEnv) {
        return env;
    }
    const merged = Object.fromEntries(Object.entries(sourceEnv)
        .filter(([, value]) => value != null)
        .map(([key, value]) => [key, String(value)]));
    (0, path_prepend_js_1.applyPathPrepend)(merged, pathPrepend);
    applyWindowsPackageInstallEnv(merged);
    applyCorepackDownloadPromptEnv(merged);
    return merged;
}
async function tryRealpath(targetPath) {
    try {
        return await promises_1.default.realpath(targetPath);
    }
    catch {
        return node_path_1.default.resolve(targetPath);
    }
}
function resolveBunGlobalRoot() {
    const bunInstall = process.env.BUN_INSTALL?.trim() || node_path_1.default.join(node_os_1.default.homedir(), ".bun");
    return node_path_1.default.join(bunInstall, "install", "global", "node_modules");
}
function inferNpmPrefixFromPackageRoot(pkgRoot) {
    const trimmed = pkgRoot?.trim();
    if (!trimmed) {
        return null;
    }
    const normalized = node_path_1.default.resolve(trimmed);
    const nodeModulesDir = node_path_1.default.dirname(normalized);
    if (node_path_1.default.basename(nodeModulesDir) !== "node_modules") {
        return null;
    }
    const parentDir = node_path_1.default.dirname(nodeModulesDir);
    if (node_path_1.default.basename(parentDir) === "lib") {
        return node_path_1.default.dirname(parentDir);
    }
    if (process.platform === "win32" &&
        (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(node_path_1.default.basename(parentDir)) === "npm") {
        return parentDir;
    }
    return null;
}
function resolvePreferredNpmCommand(pkgRoot) {
    const prefix = inferNpmPrefixFromPackageRoot(pkgRoot);
    if (!prefix) {
        return null;
    }
    const candidate = process.platform === "win32" ? node_path_1.default.join(prefix, "npm.cmd") : node_path_1.default.join(prefix, "bin", "npm");
    return node_fs_1.default.existsSync(candidate) ? candidate : null;
}
function resolvePreferredGlobalManagerCommand(manager, pkgRoot) {
    if (manager !== "npm") {
        return manager;
    }
    return resolvePreferredNpmCommand(pkgRoot) ?? manager;
}
function resolveGlobalInstallCommand(manager, pkgRoot) {
    return {
        manager,
        command: resolvePreferredGlobalManagerCommand(manager, pkgRoot),
    };
}
function normalizeGlobalInstallCommand(managerOrCommand, pkgRoot) {
    return typeof managerOrCommand === "string"
        ? resolveGlobalInstallCommand(managerOrCommand, pkgRoot)
        : managerOrCommand;
}
async function resolveGlobalRoot(managerOrCommand, runCommand, timeoutMs, pkgRoot) {
    const resolved = normalizeGlobalInstallCommand(managerOrCommand, pkgRoot);
    if (resolved.manager === "bun") {
        return resolveBunGlobalRoot();
    }
    const argv = [resolved.command, "root", "-g"];
    const res = await runCommand(argv, { timeoutMs }).catch(() => null);
    if (!res || res.code !== 0) {
        return null;
    }
    const root = res.stdout.trim();
    return root || null;
}
async function resolveGlobalPackageRoot(managerOrCommand, runCommand, timeoutMs, pkgRoot) {
    const root = await resolveGlobalRoot(managerOrCommand, runCommand, timeoutMs, pkgRoot);
    if (!root) {
        return null;
    }
    return node_path_1.default.join(root, PRIMARY_PACKAGE_NAME);
}
async function resolveGlobalInstallTarget(params) {
    const command = normalizeGlobalInstallCommand(params.manager, params.pkgRoot);
    const globalRoot = await resolveGlobalRoot(command, params.runCommand, params.timeoutMs, params.pkgRoot);
    return {
        ...command,
        globalRoot,
        packageRoot: globalRoot ? node_path_1.default.join(globalRoot, PRIMARY_PACKAGE_NAME) : null,
    };
}
async function detectGlobalInstallManagerForRoot(runCommand, pkgRoot, timeoutMs) {
    const pkgReal = await tryRealpath(pkgRoot);
    const candidates = [
        { manager: "npm", argv: ["npm", "root", "-g"] },
        { manager: "pnpm", argv: ["pnpm", "root", "-g"] },
    ];
    for (const { manager, argv } of candidates) {
        const res = await runCommand(argv, { timeoutMs }).catch(() => null);
        if (!res || res.code !== 0) {
            continue;
        }
        const globalRoot = res.stdout.trim();
        if (!globalRoot) {
            continue;
        }
        const globalReal = await tryRealpath(globalRoot);
        for (const name of ALL_PACKAGE_NAMES) {
            const expected = node_path_1.default.join(globalReal, name);
            const expectedReal = await tryRealpath(expected);
            if (node_path_1.default.resolve(expectedReal) === node_path_1.default.resolve(pkgReal)) {
                return manager;
            }
        }
    }
    const bunGlobalRoot = resolveBunGlobalRoot();
    const bunGlobalReal = await tryRealpath(bunGlobalRoot);
    for (const name of ALL_PACKAGE_NAMES) {
        const bunExpected = node_path_1.default.join(bunGlobalReal, name);
        const bunExpectedReal = await tryRealpath(bunExpected);
        if (node_path_1.default.resolve(bunExpectedReal) === node_path_1.default.resolve(pkgReal)) {
            return "bun";
        }
    }
    if (resolvePreferredNpmCommand(pkgRoot)) {
        return "npm";
    }
    return null;
}
async function detectGlobalInstallManagerByPresence(runCommand, timeoutMs) {
    for (const manager of ["npm", "pnpm"]) {
        const root = await resolveGlobalRoot(manager, runCommand, timeoutMs);
        if (!root) {
            continue;
        }
        for (const name of ALL_PACKAGE_NAMES) {
            if (await (0, utils_js_1.pathExists)(node_path_1.default.join(root, name))) {
                return manager;
            }
        }
    }
    const bunRoot = resolveBunGlobalRoot();
    for (const name of ALL_PACKAGE_NAMES) {
        if (await (0, utils_js_1.pathExists)(node_path_1.default.join(bunRoot, name))) {
            return "bun";
        }
    }
    return null;
}
function globalInstallArgs(managerOrCommand, spec, pkgRoot) {
    const resolved = normalizeGlobalInstallCommand(managerOrCommand, pkgRoot);
    if (resolved.manager === "pnpm") {
        return [resolved.command, "add", "-g", spec];
    }
    if (resolved.manager === "bun") {
        return [resolved.command, "add", "-g", spec];
    }
    return [resolved.command, "i", "-g", spec, ...NPM_GLOBAL_INSTALL_QUIET_FLAGS];
}
function globalInstallFallbackArgs(managerOrCommand, spec, pkgRoot) {
    const resolved = normalizeGlobalInstallCommand(managerOrCommand, pkgRoot);
    if (resolved.manager !== "npm") {
        return null;
    }
    return [resolved.command, "i", "-g", spec, ...NPM_GLOBAL_INSTALL_OMIT_OPTIONAL_FLAGS];
}
async function cleanupGlobalRenameDirs(params) {
    const removed = [];
    const root = params.globalRoot.trim();
    const name = params.packageName.trim();
    if (!root || !name) {
        return { removed };
    }
    const prefix = `${GLOBAL_RENAME_PREFIX}${name}-`;
    let entries = [];
    try {
        entries = await promises_1.default.readdir(root);
    }
    catch {
        return { removed };
    }
    for (const entry of entries) {
        if (!entry.startsWith(prefix)) {
            continue;
        }
        const target = node_path_1.default.join(root, entry);
        try {
            const stat = await promises_1.default.lstat(target);
            if (!stat.isDirectory()) {
                continue;
            }
            await promises_1.default.rm(target, { recursive: true, force: true });
            removed.push(entry);
        }
        catch {
            // ignore cleanup failures
        }
    }
    return { removed };
}
