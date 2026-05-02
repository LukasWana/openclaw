"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildMediaLocalRoots = buildMediaLocalRoots;
exports.getDefaultMediaLocalRoots = getDefaultMediaLocalRoots;
exports.getAgentScopedMediaLocalRoots = getAgentScopedMediaLocalRoots;
exports.appendLocalMediaParentRoots = appendLocalMediaParentRoots;
exports.getAgentScopedMediaLocalRootsForSources = getAgentScopedMediaLocalRootsForSources;
const node_path_1 = __importDefault(require("node:path"));
const agent_scope_js_1 = require("../agents/agent-scope.js");
const tool_fs_policy_js_1 = require("../agents/tool-fs-policy.js");
const paths_js_1 = require("../config/paths.js");
const local_file_access_js_1 = require("../infra/local-file-access.js");
const tmp_openclaw_dir_js_1 = require("../infra/tmp-openclaw-dir.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const utils_js_1 = require("../utils.js");
const media_source_url_js_1 = require("./media-source-url.js");
let cachedPreferredTmpDir;
const DATA_URL_RE = /^data:/i;
const WINDOWS_DRIVE_RE = /^[A-Za-z]:[\\/]/;
function resolveCachedPreferredTmpDir() {
    if (!cachedPreferredTmpDir) {
        cachedPreferredTmpDir = (0, tmp_openclaw_dir_js_1.resolvePreferredOpenClawTmpDir)();
    }
    return cachedPreferredTmpDir;
}
function buildMediaLocalRoots(stateDir, configDir, options = {}) {
    const resolvedStateDir = node_path_1.default.resolve(stateDir);
    const resolvedConfigDir = node_path_1.default.resolve(configDir);
    const preferredTmpDir = options.preferredTmpDir ?? resolveCachedPreferredTmpDir();
    return Array.from(new Set([
        preferredTmpDir,
        node_path_1.default.join(resolvedConfigDir, "media"),
        node_path_1.default.join(resolvedStateDir, "media"),
        node_path_1.default.join(resolvedStateDir, "canvas"),
        node_path_1.default.join(resolvedStateDir, "workspace"),
        node_path_1.default.join(resolvedStateDir, "sandboxes"),
    ]));
}
function getDefaultMediaLocalRoots() {
    return buildMediaLocalRoots((0, paths_js_1.resolveStateDir)(), (0, utils_js_1.resolveConfigDir)());
}
function getAgentScopedMediaLocalRoots(cfg, agentId) {
    const roots = buildMediaLocalRoots((0, paths_js_1.resolveStateDir)(), (0, utils_js_1.resolveConfigDir)());
    const normalizedAgentId = (0, string_coerce_js_1.normalizeOptionalString)(agentId);
    if (!normalizedAgentId) {
        return roots;
    }
    const workspaceDir = (0, agent_scope_js_1.resolveAgentWorkspaceDir)(cfg, normalizedAgentId);
    if (!workspaceDir) {
        return roots;
    }
    const normalizedWorkspaceDir = node_path_1.default.resolve(workspaceDir);
    if (!roots.includes(normalizedWorkspaceDir)) {
        roots.push(normalizedWorkspaceDir);
    }
    return roots;
}
function resolveLocalMediaPath(source) {
    const trimmed = source.trim();
    if (!trimmed || (0, media_source_url_js_1.isPassThroughRemoteMediaSource)(trimmed) || DATA_URL_RE.test(trimmed)) {
        return undefined;
    }
    if (trimmed.startsWith("file://")) {
        try {
            return (0, local_file_access_js_1.safeFileURLToPath)(trimmed);
        }
        catch {
            return undefined;
        }
    }
    if (trimmed.startsWith("~")) {
        return (0, utils_js_1.resolveUserPath)(trimmed);
    }
    if (node_path_1.default.isAbsolute(trimmed) || WINDOWS_DRIVE_RE.test(trimmed)) {
        return node_path_1.default.resolve(trimmed);
    }
    return undefined;
}
function appendLocalMediaParentRoots(roots, mediaSources) {
    const appended = Array.from(new Set(roots.map((root) => node_path_1.default.resolve(root))));
    for (const source of mediaSources ?? []) {
        const localPath = resolveLocalMediaPath(source);
        if (!localPath) {
            continue;
        }
        const parentDir = node_path_1.default.dirname(localPath);
        if (parentDir === node_path_1.default.parse(parentDir).root) {
            continue;
        }
        const normalizedParent = node_path_1.default.resolve(parentDir);
        if (!appended.includes(normalizedParent)) {
            appended.push(normalizedParent);
        }
    }
    return appended;
}
function getAgentScopedMediaLocalRootsForSources(params) {
    const roots = getAgentScopedMediaLocalRoots(params.cfg, params.agentId);
    if ((0, tool_fs_policy_js_1.resolveEffectiveToolFsWorkspaceOnly)({ cfg: params.cfg, agentId: params.agentId })) {
        return roots;
    }
    if (!(0, tool_fs_policy_js_1.resolveEffectiveToolFsRootExpansionAllowed)({ cfg: params.cfg, agentId: params.agentId })) {
        return roots;
    }
    return appendLocalMediaParentRoots(roots, params.mediaSources);
}
