"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.CURSOR_BUNDLE_MANIFEST_RELATIVE_PATH = exports.CLAUDE_BUNDLE_MANIFEST_RELATIVE_PATH = exports.CODEX_BUNDLE_MANIFEST_RELATIVE_PATH = void 0;
exports.normalizeBundlePathList = normalizeBundlePathList;
exports.mergeBundlePathLists = mergeBundlePathLists;
exports.loadBundleManifest = loadBundleManifest;
exports.detectBundleManifestFormat = detectBundleManifestFormat;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const json5_1 = __importDefault(require("json5"));
const boundary_file_read_js_1 = require("../infra/boundary-file-read.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const utils_js_1 = require("../utils.js");
const manifest_js_1 = require("./manifest.js");
exports.CODEX_BUNDLE_MANIFEST_RELATIVE_PATH = ".codex-plugin/plugin.json";
exports.CLAUDE_BUNDLE_MANIFEST_RELATIVE_PATH = ".claude-plugin/plugin.json";
exports.CURSOR_BUNDLE_MANIFEST_RELATIVE_PATH = ".cursor-plugin/plugin.json";
function normalizePathList(value) {
    if (typeof value === "string") {
        const trimmed = value.trim();
        return trimmed ? [trimmed] : [];
    }
    if (!Array.isArray(value)) {
        return [];
    }
    return value
        .map((entry) => (0, string_coerce_js_1.normalizeOptionalString)(entry))
        .filter((entry) => Boolean(entry));
}
function normalizeBundlePathList(value) {
    return Array.from(new Set(normalizePathList(value)));
}
function mergeBundlePathLists(...groups) {
    const merged = [];
    const seen = new Set();
    for (const group of groups) {
        for (const entry of group) {
            if (seen.has(entry)) {
                continue;
            }
            seen.add(entry);
            merged.push(entry);
        }
    }
    return merged;
}
function hasInlineCapabilityValue(value) {
    if (typeof value === "string") {
        return value.trim().length > 0;
    }
    if (Array.isArray(value)) {
        return value.length > 0;
    }
    if ((0, utils_js_1.isRecord)(value)) {
        return Object.keys(value).length > 0;
    }
    return value === true;
}
function slugifyPluginId(raw, rootDir) {
    const fallback = node_path_1.default.basename(rootDir);
    const source = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(raw) || (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(fallback);
    const slug = source
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/-+/g, "-")
        .replace(/^-+|-+$/g, "");
    return slug || "bundle-plugin";
}
function loadBundleManifestFile(params) {
    const manifestPath = node_path_1.default.join(params.rootDir, params.manifestRelativePath);
    const opened = (0, boundary_file_read_js_1.openBoundaryFileSync)({
        absolutePath: manifestPath,
        rootPath: params.rootDir,
        boundaryLabel: "plugin root",
        rejectHardlinks: params.rejectHardlinks,
    });
    if (!opened.ok) {
        return (0, boundary_file_read_js_1.matchBoundaryFileOpenFailure)(opened, {
            path: () => {
                if (params.allowMissing) {
                    return { ok: true, raw: {}, manifestPath };
                }
                return { ok: false, error: `plugin manifest not found: ${manifestPath}`, manifestPath };
            },
            fallback: (failure) => ({
                ok: false,
                error: `unsafe plugin manifest path: ${manifestPath} (${failure.reason})`,
                manifestPath,
            }),
        });
    }
    try {
        const raw = json5_1.default.parse(node_fs_1.default.readFileSync(opened.fd, "utf-8"));
        if (!(0, utils_js_1.isRecord)(raw)) {
            return { ok: false, error: "plugin manifest must be an object", manifestPath };
        }
        return { ok: true, raw, manifestPath };
    }
    catch (err) {
        return {
            ok: false,
            error: `failed to parse plugin manifest: ${String(err)}`,
            manifestPath,
        };
    }
    finally {
        node_fs_1.default.closeSync(opened.fd);
    }
}
function resolveCodexSkillDirs(raw, rootDir) {
    const declared = normalizeBundlePathList(raw.skills);
    if (declared.length > 0) {
        return declared;
    }
    return node_fs_1.default.existsSync(node_path_1.default.join(rootDir, "skills")) ? ["skills"] : [];
}
function resolveCodexHookDirs(raw, rootDir) {
    const declared = normalizeBundlePathList(raw.hooks);
    if (declared.length > 0) {
        return declared;
    }
    return node_fs_1.default.existsSync(node_path_1.default.join(rootDir, "hooks")) ? ["hooks"] : [];
}
function resolveCursorSkillsRootDirs(raw, rootDir) {
    const declared = normalizeBundlePathList(raw.skills);
    const defaults = node_fs_1.default.existsSync(node_path_1.default.join(rootDir, "skills")) ? ["skills"] : [];
    return mergeBundlePathLists(defaults, declared);
}
function resolveCursorCommandRootDirs(raw, rootDir) {
    const declared = normalizeBundlePathList(raw.commands);
    const defaults = node_fs_1.default.existsSync(node_path_1.default.join(rootDir, ".cursor", "commands"))
        ? [".cursor/commands"]
        : [];
    return mergeBundlePathLists(defaults, declared);
}
function resolveCursorSkillDirs(raw, rootDir) {
    return mergeBundlePathLists(resolveCursorSkillsRootDirs(raw, rootDir), resolveCursorCommandRootDirs(raw, rootDir));
}
function resolveCursorAgentDirs(raw, rootDir) {
    const declared = normalizeBundlePathList(raw.subagents ?? raw.agents);
    const defaults = node_fs_1.default.existsSync(node_path_1.default.join(rootDir, ".cursor", "agents")) ? [".cursor/agents"] : [];
    return mergeBundlePathLists(defaults, declared);
}
function hasCursorHookCapability(raw, rootDir) {
    return (hasInlineCapabilityValue(raw.hooks) ||
        node_fs_1.default.existsSync(node_path_1.default.join(rootDir, ".cursor", "hooks.json")));
}
function hasCursorRulesCapability(raw, rootDir) {
    return (hasInlineCapabilityValue(raw.rules) || node_fs_1.default.existsSync(node_path_1.default.join(rootDir, ".cursor", "rules")));
}
function hasCursorMcpCapability(raw, rootDir) {
    return hasInlineCapabilityValue(raw.mcpServers) || node_fs_1.default.existsSync(node_path_1.default.join(rootDir, ".mcp.json"));
}
function resolveClaudeComponentPaths(raw, key, rootDir, defaults) {
    const declared = normalizeBundlePathList(raw[key]);
    const existingDefaults = defaults.filter((candidate) => node_fs_1.default.existsSync(node_path_1.default.join(rootDir, candidate)));
    return mergeBundlePathLists(existingDefaults, declared);
}
function resolveClaudeSkillsRootDirs(raw, rootDir) {
    return resolveClaudeComponentPaths(raw, "skills", rootDir, ["skills"]);
}
function resolveClaudeCommandRootDirs(raw, rootDir) {
    return resolveClaudeComponentPaths(raw, "commands", rootDir, ["commands"]);
}
function resolveClaudeSkillDirs(raw, rootDir) {
    return mergeBundlePathLists(resolveClaudeSkillsRootDirs(raw, rootDir), resolveClaudeCommandRootDirs(raw, rootDir), resolveClaudeAgentDirs(raw, rootDir), resolveClaudeOutputStylePaths(raw, rootDir));
}
function resolveClaudeAgentDirs(raw, rootDir) {
    return resolveClaudeComponentPaths(raw, "agents", rootDir, ["agents"]);
}
function resolveClaudeHookPaths(raw, rootDir) {
    return resolveClaudeComponentPaths(raw, "hooks", rootDir, ["hooks/hooks.json"]);
}
function resolveClaudeMcpPaths(raw, rootDir) {
    return resolveClaudeComponentPaths(raw, "mcpServers", rootDir, [".mcp.json"]);
}
function resolveClaudeLspPaths(raw, rootDir) {
    return resolveClaudeComponentPaths(raw, "lspServers", rootDir, [".lsp.json"]);
}
function resolveClaudeOutputStylePaths(raw, rootDir) {
    return resolveClaudeComponentPaths(raw, "outputStyles", rootDir, ["output-styles"]);
}
function resolveClaudeSettingsFiles(_raw, rootDir) {
    return node_fs_1.default.existsSync(node_path_1.default.join(rootDir, "settings.json")) ? ["settings.json"] : [];
}
function hasClaudeHookCapability(raw, rootDir) {
    return hasInlineCapabilityValue(raw.hooks) || resolveClaudeHookPaths(raw, rootDir).length > 0;
}
function buildCodexCapabilities(raw, rootDir) {
    const capabilities = [];
    if (resolveCodexSkillDirs(raw, rootDir).length > 0) {
        capabilities.push("skills");
    }
    if (resolveCodexHookDirs(raw, rootDir).length > 0) {
        capabilities.push("hooks");
    }
    if (hasInlineCapabilityValue(raw.mcpServers) || node_fs_1.default.existsSync(node_path_1.default.join(rootDir, ".mcp.json"))) {
        capabilities.push("mcpServers");
    }
    if (hasInlineCapabilityValue(raw.apps) || node_fs_1.default.existsSync(node_path_1.default.join(rootDir, ".app.json"))) {
        capabilities.push("apps");
    }
    return capabilities;
}
function buildClaudeCapabilities(raw, rootDir) {
    const capabilities = [];
    if (resolveClaudeSkillDirs(raw, rootDir).length > 0) {
        capabilities.push("skills");
    }
    if (resolveClaudeCommandRootDirs(raw, rootDir).length > 0) {
        capabilities.push("commands");
    }
    if (resolveClaudeAgentDirs(raw, rootDir).length > 0) {
        capabilities.push("agents");
    }
    if (hasClaudeHookCapability(raw, rootDir)) {
        capabilities.push("hooks");
    }
    if (hasInlineCapabilityValue(raw.mcpServers) || resolveClaudeMcpPaths(raw, rootDir).length > 0) {
        capabilities.push("mcpServers");
    }
    if (hasInlineCapabilityValue(raw.lspServers) || resolveClaudeLspPaths(raw, rootDir).length > 0) {
        capabilities.push("lspServers");
    }
    if (hasInlineCapabilityValue(raw.outputStyles) ||
        resolveClaudeOutputStylePaths(raw, rootDir).length > 0) {
        capabilities.push("outputStyles");
    }
    if (resolveClaudeSettingsFiles(raw, rootDir).length > 0) {
        capabilities.push("settings");
    }
    return capabilities;
}
function buildCursorCapabilities(raw, rootDir) {
    const capabilities = [];
    if (resolveCursorSkillDirs(raw, rootDir).length > 0) {
        capabilities.push("skills");
    }
    if (resolveCursorCommandRootDirs(raw, rootDir).length > 0) {
        capabilities.push("commands");
    }
    if (resolveCursorAgentDirs(raw, rootDir).length > 0) {
        capabilities.push("agents");
    }
    if (hasCursorHookCapability(raw, rootDir)) {
        capabilities.push("hooks");
    }
    if (hasCursorRulesCapability(raw, rootDir)) {
        capabilities.push("rules");
    }
    if (hasCursorMcpCapability(raw, rootDir)) {
        capabilities.push("mcpServers");
    }
    return capabilities;
}
function loadBundleManifest(params) {
    const rejectHardlinks = params.rejectHardlinks ?? true;
    const manifestRelativePath = params.bundleFormat === "codex"
        ? exports.CODEX_BUNDLE_MANIFEST_RELATIVE_PATH
        : params.bundleFormat === "cursor"
            ? exports.CURSOR_BUNDLE_MANIFEST_RELATIVE_PATH
            : exports.CLAUDE_BUNDLE_MANIFEST_RELATIVE_PATH;
    const loaded = loadBundleManifestFile({
        rootDir: params.rootDir,
        manifestRelativePath,
        rejectHardlinks,
        allowMissing: params.bundleFormat === "claude",
    });
    if (!loaded.ok) {
        return loaded;
    }
    const raw = loaded.raw;
    const interfaceRecord = (0, utils_js_1.isRecord)(raw.interface) ? raw.interface : undefined;
    const name = (0, string_coerce_js_1.normalizeOptionalString)(raw.name);
    const description = (0, string_coerce_js_1.normalizeOptionalString)(raw.description) ??
        (0, string_coerce_js_1.normalizeOptionalString)(raw.shortDescription) ??
        (0, string_coerce_js_1.normalizeOptionalString)(interfaceRecord?.shortDescription);
    const version = (0, string_coerce_js_1.normalizeOptionalString)(raw.version);
    if (params.bundleFormat === "codex") {
        const skills = resolveCodexSkillDirs(raw, params.rootDir);
        const hooks = resolveCodexHookDirs(raw, params.rootDir);
        return {
            ok: true,
            manifest: {
                id: slugifyPluginId(name, params.rootDir),
                name,
                description,
                version,
                skills,
                settingsFiles: [],
                hooks,
                bundleFormat: "codex",
                capabilities: buildCodexCapabilities(raw, params.rootDir),
            },
            manifestPath: loaded.manifestPath,
        };
    }
    if (params.bundleFormat === "cursor") {
        return {
            ok: true,
            manifest: {
                id: slugifyPluginId(name, params.rootDir),
                name,
                description,
                version,
                skills: resolveCursorSkillDirs(raw, params.rootDir),
                settingsFiles: [],
                hooks: [],
                bundleFormat: "cursor",
                capabilities: buildCursorCapabilities(raw, params.rootDir),
            },
            manifestPath: loaded.manifestPath,
        };
    }
    return {
        ok: true,
        manifest: {
            id: slugifyPluginId(name, params.rootDir),
            name,
            description,
            version,
            skills: resolveClaudeSkillDirs(raw, params.rootDir),
            settingsFiles: resolveClaudeSettingsFiles(raw, params.rootDir),
            hooks: resolveClaudeHookPaths(raw, params.rootDir),
            bundleFormat: "claude",
            capabilities: buildClaudeCapabilities(raw, params.rootDir),
        },
        manifestPath: loaded.manifestPath,
    };
}
function detectBundleManifestFormat(rootDir) {
    if (node_fs_1.default.existsSync(node_path_1.default.join(rootDir, exports.CODEX_BUNDLE_MANIFEST_RELATIVE_PATH))) {
        return "codex";
    }
    if (node_fs_1.default.existsSync(node_path_1.default.join(rootDir, exports.CURSOR_BUNDLE_MANIFEST_RELATIVE_PATH))) {
        return "cursor";
    }
    if (node_fs_1.default.existsSync(node_path_1.default.join(rootDir, exports.CLAUDE_BUNDLE_MANIFEST_RELATIVE_PATH))) {
        return "claude";
    }
    if (node_fs_1.default.existsSync(node_path_1.default.join(rootDir, manifest_js_1.PLUGIN_MANIFEST_FILENAME))) {
        return null;
    }
    if (manifest_js_1.DEFAULT_PLUGIN_ENTRY_CANDIDATES.some((candidate) => node_fs_1.default.existsSync(node_path_1.default.join(rootDir, candidate)))) {
        return null;
    }
    const manifestlessClaudeMarkers = [
        node_path_1.default.join(rootDir, "skills"),
        node_path_1.default.join(rootDir, "commands"),
        node_path_1.default.join(rootDir, "agents"),
        node_path_1.default.join(rootDir, "hooks", "hooks.json"),
        node_path_1.default.join(rootDir, ".mcp.json"),
        node_path_1.default.join(rootDir, ".lsp.json"),
        node_path_1.default.join(rootDir, "settings.json"),
    ];
    if (manifestlessClaudeMarkers.some((candidate) => node_fs_1.default.existsSync(candidate))) {
        return "claude";
    }
    return null;
}
