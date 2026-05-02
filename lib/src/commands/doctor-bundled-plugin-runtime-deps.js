"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.scanBundledPluginRuntimeDeps = scanBundledPluginRuntimeDeps;
exports.maybeRepairBundledPluginRuntimeDeps = maybeRepairBundledPluginRuntimeDeps;
const node_child_process_1 = require("node:child_process");
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const command_format_js_1 = require("../cli/command-format.js");
const openclaw_root_js_1 = require("../infra/openclaw-root.js");
const note_js_1 = require("../terminal/note.js");
function isSourceCheckoutRoot(packageRoot) {
    return (node_fs_1.default.existsSync(node_path_1.default.join(packageRoot, ".git")) &&
        node_fs_1.default.existsSync(node_path_1.default.join(packageRoot, "src")) &&
        node_fs_1.default.existsSync(node_path_1.default.join(packageRoot, "extensions")));
}
function dependencySentinelPath(depName) {
    return node_path_1.default.join("node_modules", ...depName.split("/"), "package.json");
}
function collectRuntimeDeps(packageJson) {
    return {
        ...packageJson.dependencies,
        ...packageJson.optionalDependencies,
    };
}
function collectBundledPluginRuntimeDeps(params) {
    const versionMap = new Map();
    for (const entry of node_fs_1.default.readdirSync(params.extensionsDir, { withFileTypes: true })) {
        if (!entry.isDirectory()) {
            continue;
        }
        const pluginId = entry.name;
        const packageJsonPath = node_path_1.default.join(params.extensionsDir, pluginId, "package.json");
        if (!node_fs_1.default.existsSync(packageJsonPath)) {
            continue;
        }
        try {
            const packageJson = JSON.parse(node_fs_1.default.readFileSync(packageJsonPath, "utf8"));
            for (const [name, rawVersion] of Object.entries(collectRuntimeDeps(packageJson))) {
                if (typeof rawVersion !== "string" || rawVersion.trim() === "") {
                    continue;
                }
                const version = rawVersion.trim();
                const byVersion = versionMap.get(name) ?? new Map();
                const pluginIds = byVersion.get(version) ?? new Set();
                pluginIds.add(pluginId);
                byVersion.set(version, pluginIds);
                versionMap.set(name, byVersion);
            }
        }
        catch {
            // Ignore malformed plugin manifests; doctor will surface those separately.
        }
    }
    const deps = [];
    const conflicts = [];
    for (const [name, byVersion] of versionMap.entries()) {
        if (byVersion.size === 1) {
            const [version, pluginIds] = [...byVersion.entries()][0] ?? [];
            if (version) {
                deps.push({
                    name,
                    version,
                    pluginIds: [...pluginIds].toSorted((a, b) => a.localeCompare(b)),
                });
            }
            continue;
        }
        const versions = [...byVersion.keys()].toSorted((a, b) => a.localeCompare(b));
        const pluginIdsByVersion = new Map();
        for (const [version, pluginIds] of byVersion.entries()) {
            pluginIdsByVersion.set(version, [...pluginIds].toSorted((a, b) => a.localeCompare(b)));
        }
        conflicts.push({
            name,
            versions,
            pluginIdsByVersion,
        });
    }
    return {
        deps: deps.toSorted((a, b) => a.name.localeCompare(b.name)),
        conflicts: conflicts.toSorted((a, b) => a.name.localeCompare(b.name)),
    };
}
function scanBundledPluginRuntimeDeps(params) {
    if (isSourceCheckoutRoot(params.packageRoot)) {
        return { missing: [], conflicts: [] };
    }
    const extensionsDir = node_path_1.default.join(params.packageRoot, "dist", "extensions");
    if (!node_fs_1.default.existsSync(extensionsDir)) {
        return { missing: [], conflicts: [] };
    }
    const { deps, conflicts } = collectBundledPluginRuntimeDeps({ extensionsDir });
    const missing = deps.filter((dep) => !node_fs_1.default.existsSync(node_path_1.default.join(params.packageRoot, dependencySentinelPath(dep.name))));
    return { missing, conflicts };
}
function createNestedNpmInstallEnv(env) {
    const nextEnv = { ...env };
    delete nextEnv.npm_config_global;
    delete nextEnv.npm_config_location;
    delete nextEnv.npm_config_prefix;
    return nextEnv;
}
function installBundledRuntimeDeps(params) {
    const result = (0, node_child_process_1.spawnSync)("npm", [
        "install",
        "--omit=dev",
        "--no-save",
        "--package-lock=false",
        "--ignore-scripts",
        "--legacy-peer-deps",
        ...params.missingSpecs,
    ], {
        cwd: params.packageRoot,
        encoding: "utf8",
        env: createNestedNpmInstallEnv(params.env),
        stdio: "pipe",
        shell: false,
    });
    if (result.status !== 0) {
        const output = [result.stderr, result.stdout].filter(Boolean).join("\n").trim();
        throw new Error(output || "npm install failed");
    }
}
async function maybeRepairBundledPluginRuntimeDeps(params) {
    const packageRoot = params.packageRoot ??
        (0, openclaw_root_js_1.resolveOpenClawPackageRootSync)({
            argv1: process.argv[1],
            cwd: process.cwd(),
            moduleUrl: import.meta.url,
        });
    if (!packageRoot) {
        return;
    }
    const { missing, conflicts } = scanBundledPluginRuntimeDeps({ packageRoot });
    if (conflicts.length > 0) {
        const conflictLines = conflicts.flatMap((conflict) => [
            `- ${conflict.name}: ${conflict.versions.join(", ")}`,
            ...conflict.versions.flatMap((version) => {
                const pluginIds = conflict.pluginIdsByVersion.get(version) ?? [];
                return pluginIds.length > 0 ? [`  - ${version}: ${pluginIds.join(", ")}`] : [];
            }),
        ]);
        (0, note_js_1.note)([
            "Bundled plugin runtime deps use conflicting versions.",
            ...conflictLines,
            `Update bundled plugins and rerun ${(0, command_format_js_1.formatCliCommand)("openclaw doctor")}.`,
        ].join("\n"), "Bundled plugins");
    }
    if (missing.length === 0) {
        return;
    }
    const missingSpecs = missing.map((dep) => `${dep.name}@${dep.version}`);
    (0, note_js_1.note)([
        "Bundled plugin runtime deps are missing.",
        ...missing.map((dep) => `- ${dep.name}@${dep.version} (used by ${dep.pluginIds.join(", ")})`),
        `Fix: run ${(0, command_format_js_1.formatCliCommand)("openclaw doctor --fix")} to install them.`,
    ].join("\n"), "Bundled plugins");
    const shouldRepair = params.prompter.shouldRepair ||
        (await params.prompter.confirmAutoFix({
            message: "Install missing bundled plugin runtime deps now?",
            initialValue: true,
        }));
    if (!shouldRepair) {
        return;
    }
    try {
        const install = params.installDeps ??
            ((installParams) => installBundledRuntimeDeps({
                packageRoot: installParams.packageRoot,
                missingSpecs: installParams.missingSpecs,
                env: params.env ?? process.env,
            }));
        install({ packageRoot, missingSpecs });
        (0, note_js_1.note)(`Installed bundled plugin deps: ${missingSpecs.join(", ")}`, "Bundled plugins");
    }
    catch (error) {
        params.runtime.error(`Failed to install bundled plugin runtime deps: ${String(error)}`);
    }
}
