"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.loadHookEntriesFromDir = loadHookEntriesFromDir;
exports.discoverWorkspaceHookEntries = discoverWorkspaceHookEntries;
exports.buildWorkspaceHookSnapshot = buildWorkspaceHookSnapshot;
exports.loadWorkspaceHookEntries = loadWorkspaceHookEntries;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const legacy_names_js_1 = require("../compat/legacy-names.js");
const boundary_file_read_js_1 = require("../infra/boundary-file-read.js");
const subsystem_js_1 = require("../logging/subsystem.js");
const scan_paths_js_1 = require("../security/scan-paths.js");
const utils_js_1 = require("../utils.js");
const bundled_dir_js_1 = require("./bundled-dir.js");
const config_js_1 = require("./config.js");
const frontmatter_js_1 = require("./frontmatter.js");
const plugin_hooks_js_1 = require("./plugin-hooks.js");
const policy_js_1 = require("./policy.js");
const log = (0, subsystem_js_1.createSubsystemLogger)("hooks/workspace");
function filterHookEntries(entries, config, eligibility) {
    return entries.filter((entry) => (0, config_js_1.shouldIncludeHook)({ entry, config, eligibility }));
}
function readHookPackageManifest(dir) {
    const manifestPath = node_path_1.default.join(dir, "package.json");
    const raw = readBoundaryFileUtf8({
        absolutePath: manifestPath,
        rootPath: dir,
        boundaryLabel: "hook package directory",
    });
    if (raw === null) {
        return null;
    }
    try {
        return JSON.parse(raw);
    }
    catch {
        return null;
    }
}
function resolvePackageHooks(manifest) {
    const raw = manifest[legacy_names_js_1.MANIFEST_KEY]?.hooks;
    if (!Array.isArray(raw)) {
        return [];
    }
    return raw.map((entry) => (typeof entry === "string" ? entry.trim() : "")).filter(Boolean);
}
function resolveContainedDir(baseDir, targetDir) {
    const base = node_path_1.default.resolve(baseDir);
    const resolved = node_path_1.default.resolve(baseDir, targetDir);
    if (!(0, scan_paths_js_1.isPathInsideWithRealpath)(base, resolved, {
        requireRealpath: true,
    })) {
        return null;
    }
    return resolved;
}
function loadHookFromDir(params) {
    const hookMdPath = node_path_1.default.join(params.hookDir, "HOOK.md");
    const content = readBoundaryFileUtf8({
        absolutePath: hookMdPath,
        rootPath: params.hookDir,
        boundaryLabel: "hook directory",
    });
    if (content === null) {
        return null;
    }
    try {
        const frontmatter = (0, frontmatter_js_1.parseFrontmatter)(content);
        const name = frontmatter.name || params.nameHint || node_path_1.default.basename(params.hookDir);
        const description = frontmatter.description || "";
        const handlerCandidates = ["handler.ts", "handler.js", "index.ts", "index.js"];
        let handlerPath;
        for (const candidate of handlerCandidates) {
            const candidatePath = node_path_1.default.join(params.hookDir, candidate);
            const safeCandidatePath = resolveBoundaryFilePath({
                absolutePath: candidatePath,
                rootPath: params.hookDir,
                boundaryLabel: "hook directory",
            });
            if (safeCandidatePath) {
                handlerPath = safeCandidatePath;
                break;
            }
        }
        if (!handlerPath) {
            log.warn(`Hook "${name}" has HOOK.md but no handler file in ${params.hookDir}`);
            return null;
        }
        let baseDir = params.hookDir;
        try {
            baseDir = node_fs_1.default.realpathSync.native(params.hookDir);
        }
        catch {
            // keep the discovered path when realpath is unavailable
        }
        return {
            hook: {
                name,
                description,
                source: params.source,
                pluginId: params.pluginId,
                filePath: hookMdPath,
                baseDir,
                handlerPath,
            },
            frontmatter,
        };
    }
    catch (err) {
        const message = err instanceof Error ? (err.stack ?? err.message) : String(err);
        log.warn(`Failed to load hook from ${params.hookDir}: ${message}`);
        return null;
    }
}
/**
 * Scan a directory for hooks (subdirectories containing HOOK.md)
 */
function loadHooksFromDir(params) {
    const { dir, source, pluginId } = params;
    if (!node_fs_1.default.existsSync(dir)) {
        return [];
    }
    const stat = node_fs_1.default.statSync(dir);
    if (!stat.isDirectory()) {
        return [];
    }
    const hooks = [];
    const entries = node_fs_1.default.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
        if (!entry.isDirectory()) {
            continue;
        }
        const hookDir = node_path_1.default.join(dir, entry.name);
        const manifest = readHookPackageManifest(hookDir);
        const packageHooks = manifest ? resolvePackageHooks(manifest) : [];
        if (packageHooks.length > 0) {
            for (const hookPath of packageHooks) {
                const resolvedHookDir = resolveContainedDir(hookDir, hookPath);
                if (!resolvedHookDir) {
                    log.warn(`Ignoring out-of-package hook path "${hookPath}" in ${hookDir} (must be within package directory)`);
                    continue;
                }
                const hook = loadHookFromDir({
                    hookDir: resolvedHookDir,
                    source,
                    pluginId,
                    nameHint: node_path_1.default.basename(resolvedHookDir),
                });
                if (hook) {
                    hooks.push(hook);
                }
            }
            continue;
        }
        const hook = loadHookFromDir({
            hookDir,
            source,
            pluginId,
            nameHint: entry.name,
        });
        if (hook) {
            hooks.push(hook);
        }
    }
    return hooks;
}
function loadHookEntriesFromDir(params) {
    const hooks = loadHooksFromDir({
        dir: params.dir,
        source: params.source,
        pluginId: params.pluginId,
    });
    return hooks.map(({ hook, frontmatter }) => {
        const entry = {
            hook: {
                ...hook,
                source: params.source,
                pluginId: params.pluginId,
            },
            frontmatter,
            metadata: (0, frontmatter_js_1.resolveOpenClawMetadata)(frontmatter),
            invocation: (0, frontmatter_js_1.resolveHookInvocationPolicy)(frontmatter),
        };
        return entry;
    });
}
function discoverWorkspaceHookEntries(workspaceDir, opts) {
    const managedHooksDir = opts?.managedHooksDir ?? node_path_1.default.join(utils_js_1.CONFIG_DIR, "hooks");
    const workspaceHooksDir = node_path_1.default.join(workspaceDir, "hooks");
    const bundledHooksDir = opts?.bundledHooksDir ?? (0, bundled_dir_js_1.resolveBundledHooksDir)();
    const extraDirsRaw = opts?.config?.hooks?.internal?.load?.extraDirs ?? [];
    const extraDirs = extraDirsRaw
        .map((d) => (typeof d === "string" ? d.trim() : ""))
        .filter(Boolean);
    const pluginHookDirs = (0, plugin_hooks_js_1.resolvePluginHookDirs)({
        workspaceDir,
        config: opts?.config,
    });
    const bundledHooks = bundledHooksDir
        ? loadHookEntriesFromDir({
            dir: bundledHooksDir,
            source: "openclaw-bundled",
        })
        : [];
    const extraHooks = extraDirs.flatMap((dir) => {
        const resolved = (0, utils_js_1.resolveUserPath)(dir);
        return loadHookEntriesFromDir({
            dir: resolved,
            source: "openclaw-managed",
        });
    });
    const pluginHooks = pluginHookDirs.flatMap(({ dir, pluginId }) => loadHookEntriesFromDir({
        dir,
        source: "openclaw-plugin",
        pluginId,
    }));
    const managedHooks = loadHookEntriesFromDir({
        dir: managedHooksDir,
        source: "openclaw-managed",
    });
    const workspaceHooks = loadHookEntriesFromDir({
        dir: workspaceHooksDir,
        source: "openclaw-workspace",
    });
    return [...extraHooks, ...bundledHooks, ...pluginHooks, ...managedHooks, ...workspaceHooks];
}
function buildWorkspaceHookSnapshot(workspaceDir, opts) {
    const hookEntries = opts?.entries ?? loadWorkspaceHookEntries(workspaceDir, opts);
    const eligible = filterHookEntries(hookEntries, opts?.config, opts?.eligibility);
    return {
        hooks: eligible.map((entry) => ({
            name: entry.hook.name,
            events: entry.metadata?.events ?? [],
        })),
        resolvedHooks: eligible.map((entry) => entry.hook),
        version: opts?.snapshotVersion,
    };
}
function loadWorkspaceHookEntries(workspaceDir, opts) {
    return (0, policy_js_1.resolveHookEntries)(opts?.entries ?? discoverWorkspaceHookEntries(workspaceDir, opts), {
        onCollisionIgnored: ({ name, kept, ignored }) => {
            log.warn(`Ignoring ${ignored.hook.source} hook "${name}" because it cannot override ${kept.hook.source} hook code`);
        },
    });
}
function readBoundaryFileUtf8(params) {
    return withOpenedBoundaryFileSync(params, (opened) => {
        try {
            return node_fs_1.default.readFileSync(opened.fd, "utf-8");
        }
        catch {
            return null;
        }
    });
}
function withOpenedBoundaryFileSync(params, read) {
    const opened = (0, boundary_file_read_js_1.openBoundaryFileSync)({
        absolutePath: params.absolutePath,
        rootPath: params.rootPath,
        boundaryLabel: params.boundaryLabel,
    });
    if (!opened.ok) {
        return null;
    }
    try {
        return read({ fd: opened.fd, path: opened.path });
    }
    finally {
        node_fs_1.default.closeSync(opened.fd);
    }
}
function resolveBoundaryFilePath(params) {
    return withOpenedBoundaryFileSync(params, (opened) => opened.path);
}
