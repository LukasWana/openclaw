"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveStableNodePath = void 0;
exports.isVersionManagedNodePath = isVersionManagedNodePath;
exports.isSystemNodePath = isSystemNodePath;
exports.resolveSystemNodePath = resolveSystemNodePath;
exports.resolveSystemNodeInfo = resolveSystemNodeInfo;
exports.renderSystemNodeWarning = renderSystemNodeWarning;
exports.resolvePreferredNodePath = resolvePreferredNodePath;
const node_child_process_1 = require("node:child_process");
const promises_1 = __importDefault(require("node:fs/promises"));
const node_path_1 = __importDefault(require("node:path"));
const node_util_1 = require("node:util");
const runtime_guard_js_1 = require("../infra/runtime-guard.js");
const stable_node_path_js_1 = require("../infra/stable-node-path.js");
Object.defineProperty(exports, "resolveStableNodePath", { enumerable: true, get: function () { return stable_node_path_js_1.resolveStableNodePath; } });
const windows_install_roots_js_1 = require("../infra/windows-install-roots.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const VERSION_MANAGER_MARKERS = [
    "/.nvm/",
    "/.fnm/",
    "/.volta/",
    "/.asdf/",
    "/.n/",
    "/.nodenv/",
    "/.nodebrew/",
    "/nvs/",
];
function getPathModule(platform) {
    return platform === "win32" ? node_path_1.default.win32 : node_path_1.default.posix;
}
function isNodeExecPath(execPath, platform) {
    const pathModule = getPathModule(platform);
    const base = (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(pathModule.basename(execPath));
    return base === "node" || base === "node.exe";
}
function normalizeForCompare(input, platform) {
    const pathModule = getPathModule(platform);
    const normalized = pathModule.normalize(input).replaceAll("\\", "/");
    if (platform === "win32") {
        return (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(normalized);
    }
    return normalized;
}
function buildSystemNodeCandidates(env, platform) {
    if (platform === "darwin") {
        return ["/opt/homebrew/bin/node", "/usr/local/bin/node", "/usr/bin/node"];
    }
    if (platform === "linux") {
        return ["/usr/local/bin/node", "/usr/bin/node"];
    }
    if (platform === "win32") {
        const pathModule = getPathModule(platform);
        return (0, windows_install_roots_js_1.getWindowsProgramFilesRoots)(env).map((root) => pathModule.join(root, "nodejs", "node.exe"));
    }
    return [];
}
const execFileAsync = (0, node_util_1.promisify)(node_child_process_1.execFile);
async function resolveNodeVersion(nodePath, execFileImpl) {
    try {
        const { stdout } = await execFileImpl(nodePath, ["-p", "process.versions.node"], {
            encoding: "utf8",
        });
        const value = stdout.trim();
        return value ? value : null;
    }
    catch {
        return null;
    }
}
function isVersionManagedNodePath(nodePath, platform = process.platform) {
    const normalized = normalizeForCompare(nodePath, platform);
    return VERSION_MANAGER_MARKERS.some((marker) => normalized.includes(marker));
}
function isSystemNodePath(nodePath, env = process.env, platform = process.platform) {
    const normalized = normalizeForCompare(nodePath, platform);
    return buildSystemNodeCandidates(env, platform).some((candidate) => {
        const normalizedCandidate = normalizeForCompare(candidate, platform);
        return normalized === normalizedCandidate;
    });
}
async function resolveSystemNodePath(env = process.env, platform = process.platform) {
    const candidates = buildSystemNodeCandidates(env, platform);
    for (const candidate of candidates) {
        try {
            await promises_1.default.access(candidate);
            return candidate;
        }
        catch {
            // keep going
        }
    }
    return null;
}
async function resolveSystemNodeInfo(params) {
    const env = params.env ?? process.env;
    const platform = params.platform ?? process.platform;
    const systemNode = await resolveSystemNodePath(env, platform);
    if (!systemNode) {
        return null;
    }
    const version = await resolveNodeVersion(systemNode, params.execFile ?? execFileAsync);
    return {
        path: systemNode,
        version,
        supported: (0, runtime_guard_js_1.isSupportedNodeVersion)(version),
    };
}
function renderSystemNodeWarning(systemNode, selectedNodePath) {
    if (!systemNode || systemNode.supported) {
        return null;
    }
    const versionLabel = systemNode.version ?? "unknown";
    const selectedLabel = selectedNodePath ? ` Using ${selectedNodePath} for the daemon.` : "";
    return `System Node ${versionLabel} at ${systemNode.path} is below the required Node 22.14+.${selectedLabel} Install Node 24 (recommended) or Node 22 LTS from nodejs.org or Homebrew.`;
}
async function resolvePreferredNodePath(params) {
    if (params.runtime !== "node") {
        return undefined;
    }
    // Prefer the node that is currently running `openclaw gateway install`.
    // This respects the user's active version manager (fnm/nvm/volta/etc.).
    const platform = params.platform ?? process.platform;
    const currentExecPath = params.execPath ?? process.execPath;
    if (currentExecPath && isNodeExecPath(currentExecPath, platform)) {
        const execFileImpl = params.execFile ?? execFileAsync;
        const version = await resolveNodeVersion(currentExecPath, execFileImpl);
        if ((0, runtime_guard_js_1.isSupportedNodeVersion)(version)) {
            return (0, stable_node_path_js_1.resolveStableNodePath)(currentExecPath);
        }
    }
    // Fall back to system node.
    const systemNode = await resolveSystemNodeInfo(params);
    if (!systemNode?.supported) {
        return undefined;
    }
    return systemNode.path;
}
