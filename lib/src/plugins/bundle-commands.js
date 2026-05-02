"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.loadEnabledClaudeBundleCommands = loadEnabledClaudeBundleCommands;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const boundary_file_read_js_1 = require("../infra/boundary-file-read.js");
const frontmatter_js_1 = require("../markdown/frontmatter.js");
const scan_paths_js_1 = require("../security/scan-paths.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const bundle_manifest_js_1 = require("./bundle-manifest.js");
const config_state_js_1 = require("./config-state.js");
const manifest_registry_js_1 = require("./manifest-registry.js");
function parseFrontmatterBool(value, fallback) {
    const normalized = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(value);
    if (!normalized) {
        return fallback;
    }
    if (normalized === "true" || normalized === "yes" || normalized === "1") {
        return true;
    }
    if (normalized === "false" || normalized === "no" || normalized === "0") {
        return false;
    }
    return fallback;
}
function stripFrontmatter(content) {
    const normalized = content.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
    if (!normalized.startsWith("---")) {
        return normalized.trim();
    }
    const endIndex = normalized.indexOf("\n---", 3);
    if (endIndex === -1) {
        return normalized.trim();
    }
    return normalized.slice(endIndex + 4).trim();
}
function readClaudeBundleManifest(rootDir) {
    const manifestPath = node_path_1.default.join(rootDir, bundle_manifest_js_1.CLAUDE_BUNDLE_MANIFEST_RELATIVE_PATH);
    const opened = (0, boundary_file_read_js_1.openBoundaryFileSync)({
        absolutePath: manifestPath,
        rootPath: rootDir,
        boundaryLabel: "plugin root",
        rejectHardlinks: true,
    });
    if (!opened.ok) {
        return {};
    }
    try {
        const raw = JSON.parse(node_fs_1.default.readFileSync(opened.fd, "utf-8"));
        return raw && typeof raw === "object" && !Array.isArray(raw)
            ? raw
            : {};
    }
    catch {
        return {};
    }
    finally {
        node_fs_1.default.closeSync(opened.fd);
    }
}
function resolveClaudeCommandRootDirs(rootDir) {
    const raw = readClaudeBundleManifest(rootDir);
    const declared = (0, bundle_manifest_js_1.normalizeBundlePathList)(raw.commands);
    const defaults = node_fs_1.default.existsSync(node_path_1.default.join(rootDir, "commands")) ? ["commands"] : [];
    return (0, bundle_manifest_js_1.mergeBundlePathLists)(defaults, declared);
}
function listMarkdownFilesRecursive(rootDir) {
    const pending = [rootDir];
    const files = [];
    while (pending.length > 0) {
        const current = pending.pop();
        if (!current) {
            continue;
        }
        let entries;
        try {
            entries = node_fs_1.default.readdirSync(current, { withFileTypes: true });
        }
        catch {
            continue;
        }
        for (const entry of entries) {
            if (entry.name.startsWith(".")) {
                continue;
            }
            const fullPath = node_path_1.default.join(current, entry.name);
            if (entry.isDirectory()) {
                pending.push(fullPath);
                continue;
            }
            if (entry.isFile() && (0, string_coerce_js_1.normalizeOptionalLowercaseString)(entry.name)?.endsWith(".md")) {
                files.push(fullPath);
            }
        }
    }
    return files.toSorted((a, b) => a.localeCompare(b));
}
function toDefaultCommandName(rootDir, filePath) {
    const relativePath = node_path_1.default.relative(rootDir, filePath);
    const withoutExt = relativePath.replace(/\.[^.]+$/u, "");
    return withoutExt.split(node_path_1.default.sep).join(":");
}
function toDefaultDescription(rawName, promptTemplate) {
    const firstLine = promptTemplate
        .split(/\r?\n/u)
        .map((line) => line.trim())
        .find(Boolean);
    return firstLine || rawName;
}
function loadBundleCommandsFromRoot(params) {
    const entries = [];
    for (const filePath of listMarkdownFilesRecursive(params.commandRoot)) {
        let raw;
        try {
            raw = node_fs_1.default.readFileSync(filePath, "utf-8");
        }
        catch {
            continue;
        }
        const frontmatter = (0, frontmatter_js_1.parseFrontmatterBlock)(raw);
        if (parseFrontmatterBool(frontmatter["disable-model-invocation"], false)) {
            continue;
        }
        const promptTemplate = stripFrontmatter(raw);
        if (!promptTemplate) {
            continue;
        }
        const rawName = (0, string_coerce_js_1.normalizeOptionalString)(frontmatter.name) ||
            toDefaultCommandName(params.commandRoot, filePath);
        if (!rawName) {
            continue;
        }
        const description = (0, string_coerce_js_1.normalizeOptionalString)(frontmatter.description) ||
            toDefaultDescription(rawName, promptTemplate);
        entries.push({
            pluginId: params.pluginId,
            rawName,
            description,
            promptTemplate,
            sourceFilePath: filePath,
        });
    }
    return entries;
}
function loadEnabledClaudeBundleCommands(params) {
    const registry = (0, manifest_registry_js_1.loadPluginManifestRegistry)({
        workspaceDir: params.workspaceDir,
        config: params.cfg,
        cache: false,
    });
    const normalizedPlugins = (0, config_state_js_1.normalizePluginsConfig)(params.cfg?.plugins);
    const commands = [];
    for (const record of registry.plugins) {
        if (record.format !== "bundle" ||
            record.bundleFormat !== "claude" ||
            !(record.bundleCapabilities ?? []).includes("commands")) {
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
        for (const relativeRoot of resolveClaudeCommandRootDirs(record.rootDir)) {
            const commandRoot = node_path_1.default.resolve(record.rootDir, relativeRoot);
            if (!node_fs_1.default.existsSync(commandRoot)) {
                continue;
            }
            if (!(0, scan_paths_js_1.isPathInsideWithRealpath)(record.rootDir, commandRoot, { requireRealpath: true })) {
                continue;
            }
            commands.push(...loadBundleCommandsFromRoot({ pluginId: record.id, commandRoot }));
        }
    }
    return commands;
}
