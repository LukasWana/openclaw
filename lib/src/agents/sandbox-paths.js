"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveSandboxInputPath = resolveSandboxInputPath;
exports.resolveSandboxPath = resolveSandboxPath;
exports.assertSandboxPath = assertSandboxPath;
exports.assertMediaNotDataUrl = assertMediaNotDataUrl;
exports.resolveSandboxedMediaSource = resolveSandboxedMediaSource;
const node_os_1 = __importDefault(require("node:os"));
const node_path_1 = __importDefault(require("node:path"));
const node_url_1 = require("node:url");
const archive_path_js_1 = require("../infra/archive-path.js");
const local_file_access_js_1 = require("../infra/local-file-access.js");
const path_alias_guards_js_1 = require("../infra/path-alias-guards.js");
const path_guards_js_1 = require("../infra/path-guards.js");
const tmp_openclaw_dir_js_1 = require("../infra/tmp-openclaw-dir.js");
const media_source_url_js_1 = require("../media/media-source-url.js");
const UNICODE_SPACES = /[\u00A0\u2000-\u200A\u202F\u205F\u3000]/g;
const DATA_URL_RE = /^data:/i;
const SANDBOX_CONTAINER_WORKDIR = "/workspace";
function normalizeUnicodeSpaces(str) {
    return str.replace(UNICODE_SPACES, " ");
}
function normalizeAtPrefix(filePath) {
    return filePath.startsWith("@") ? filePath.slice(1) : filePath;
}
function expandPath(filePath) {
    const normalized = normalizeUnicodeSpaces(normalizeAtPrefix(filePath));
    if (normalized === "~") {
        return node_os_1.default.homedir();
    }
    if (normalized.startsWith("~/")) {
        return node_os_1.default.homedir() + normalized.slice(1);
    }
    return normalized;
}
/** True when the path is absolute for the current platform or a Windows drive path (e.g. C:\\...), even if path.isAbsolute is false under POSIX rules. */
function hostPathLooksAbsolute(expanded) {
    return node_path_1.default.isAbsolute(expanded) || (0, archive_path_js_1.isWindowsDrivePath)(expanded);
}
function resolveToCwd(filePath, cwd) {
    const expanded = expandPath(filePath);
    // Drive-letter paths first: on Unix path.isAbsolute is false for C:/...; on Windows we still normalize.
    if ((0, archive_path_js_1.isWindowsDrivePath)(expanded)) {
        return node_path_1.default.win32.normalize(expanded);
    }
    if (node_path_1.default.isAbsolute(expanded)) {
        return expanded;
    }
    return node_path_1.default.resolve(cwd, expanded);
}
function resolveSandboxInputPath(filePath, cwd) {
    return resolveToCwd(filePath, cwd);
}
function resolveSandboxPath(params) {
    const resolved = resolveSandboxInputPath(params.filePath, params.cwd);
    const rootResolved = node_path_1.default.resolve(params.root);
    const relative = node_path_1.default.relative(rootResolved, resolved);
    if (!relative || relative === "") {
        return { resolved, relative: "" };
    }
    if (relative.startsWith("..") || node_path_1.default.isAbsolute(relative) || (0, archive_path_js_1.isWindowsDrivePath)(relative)) {
        throw new Error(`Path escapes sandbox root (${shortPath(rootResolved)}): ${params.filePath}`);
    }
    return { resolved, relative };
}
async function assertSandboxPath(params) {
    const resolved = resolveSandboxPath(params);
    const policy = {
        allowFinalSymlinkForUnlink: params.allowFinalSymlinkForUnlink,
        allowFinalHardlinkForUnlink: params.allowFinalHardlinkForUnlink,
    };
    await (0, path_alias_guards_js_1.assertNoPathAliasEscape)({
        absolutePath: resolved.resolved,
        rootPath: params.root,
        boundaryLabel: "sandbox root",
        policy,
    });
    return resolved;
}
function assertMediaNotDataUrl(media) {
    const raw = media.trim();
    if (DATA_URL_RE.test(raw)) {
        throw new Error("data: URLs are not supported for media. Use buffer instead.");
    }
}
async function resolveSandboxedMediaSource(params) {
    const raw = params.media.trim();
    if (!raw) {
        return raw;
    }
    if ((0, media_source_url_js_1.isPassThroughRemoteMediaSource)(raw)) {
        return raw;
    }
    let candidate = raw;
    if (/^file:\/\//i.test(candidate)) {
        const workspaceMappedFromUrl = mapContainerWorkspaceFileUrl({
            fileUrl: candidate,
            sandboxRoot: params.sandboxRoot,
        });
        if (workspaceMappedFromUrl) {
            candidate = workspaceMappedFromUrl;
        }
        else {
            try {
                candidate = (0, local_file_access_js_1.safeFileURLToPath)(candidate);
            }
            catch (err) {
                throw new Error(`Invalid file:// URL for sandboxed media: ${err.message}`, {
                    cause: err,
                });
            }
        }
    }
    const containerWorkspaceMapped = mapContainerWorkspacePath({
        candidate,
        sandboxRoot: params.sandboxRoot,
    });
    if (containerWorkspaceMapped) {
        candidate = containerWorkspaceMapped;
    }
    (0, local_file_access_js_1.assertNoWindowsNetworkPath)(candidate, "Sandbox media path");
    const tmpMediaPath = await resolveAllowedTmpMediaPath({
        candidate,
        sandboxRoot: params.sandboxRoot,
    });
    if (tmpMediaPath) {
        return tmpMediaPath;
    }
    const sandboxResult = await assertSandboxPath({
        filePath: candidate,
        cwd: params.sandboxRoot,
        root: params.sandboxRoot,
    });
    return sandboxResult.resolved;
}
function mapContainerWorkspaceFileUrl(params) {
    let parsed;
    try {
        parsed = new node_url_1.URL(params.fileUrl);
    }
    catch {
        return undefined;
    }
    if (parsed.protocol !== "file:") {
        return undefined;
    }
    const host = parsed.hostname.trim().toLowerCase();
    if (host && host !== "localhost") {
        return undefined;
    }
    if ((0, local_file_access_js_1.hasEncodedFileUrlSeparator)(parsed.pathname)) {
        return undefined;
    }
    // Sandbox paths are Linux-style (/workspace/*). Parse the URL path directly so
    // Windows hosts can still accept file:///workspace/... media references.
    let normalizedPathname;
    try {
        normalizedPathname = decodeURIComponent(parsed.pathname).replace(/\\/g, "/");
    }
    catch {
        return undefined;
    }
    if (normalizedPathname !== SANDBOX_CONTAINER_WORKDIR &&
        !normalizedPathname.startsWith(`${SANDBOX_CONTAINER_WORKDIR}/`)) {
        return undefined;
    }
    return mapContainerWorkspacePath({
        candidate: normalizedPathname,
        sandboxRoot: params.sandboxRoot,
    });
}
function mapContainerWorkspacePath(params) {
    const normalized = params.candidate.replace(/\\/g, "/");
    if (normalized === SANDBOX_CONTAINER_WORKDIR) {
        return node_path_1.default.resolve(params.sandboxRoot);
    }
    const prefix = `${SANDBOX_CONTAINER_WORKDIR}/`;
    if (!normalized.startsWith(prefix)) {
        return undefined;
    }
    const rel = normalized.slice(prefix.length);
    if (!rel) {
        return node_path_1.default.resolve(params.sandboxRoot);
    }
    return node_path_1.default.resolve(params.sandboxRoot, ...rel.split("/").filter(Boolean));
}
async function resolveAllowedTmpMediaPath(params) {
    const candidateIsAbsolute = hostPathLooksAbsolute(expandPath(params.candidate));
    if (!candidateIsAbsolute) {
        return undefined;
    }
    const resolved = node_path_1.default.resolve(resolveSandboxInputPath(params.candidate, params.sandboxRoot));
    const openClawTmpDir = node_path_1.default.resolve((0, tmp_openclaw_dir_js_1.resolvePreferredOpenClawTmpDir)());
    if (!(0, path_guards_js_1.isPathInside)(openClawTmpDir, resolved)) {
        return undefined;
    }
    await assertNoTmpAliasEscape({ filePath: resolved, tmpRoot: openClawTmpDir });
    return resolved;
}
async function assertNoTmpAliasEscape(params) {
    await (0, path_alias_guards_js_1.assertNoPathAliasEscape)({
        absolutePath: params.filePath,
        rootPath: params.tmpRoot,
        boundaryLabel: "tmp root",
    });
}
function shortPath(value) {
    if (value.startsWith(node_os_1.default.homedir())) {
        return `~${value.slice(node_os_1.default.homedir().length)}`;
    }
    return value;
}
