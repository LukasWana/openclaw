"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.__testing = exports.resolveCommitHash = void 0;
const node_fs_1 = __importDefault(require("node:fs"));
const node_module_1 = require("node:module");
const node_path_1 = __importDefault(require("node:path"));
const node_url_1 = require("node:url");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const git_root_js_1 = require("./git-root.js");
const openclaw_root_js_1 = require("./openclaw-root.js");
const formatCommit = (value) => {
    if (!value) {
        return null;
    }
    const trimmed = value.trim();
    if (!trimmed) {
        return null;
    }
    const match = trimmed.match(/[0-9a-fA-F]{7,40}/);
    if (!match) {
        return null;
    }
    return (0, string_coerce_js_1.normalizeLowercaseStringOrEmpty)(match[0].slice(0, 7));
};
const cachedGitCommitBySearchDir = new Map();
function isMissingPathError(error) {
    if (!(error instanceof Error)) {
        return false;
    }
    const code = error.code;
    return code === "ENOENT" || code === "ENOTDIR";
}
const resolveCommitSearchDir = (options) => {
    if (options.cwd) {
        return node_path_1.default.resolve(options.cwd);
    }
    if (options.moduleUrl) {
        try {
            return node_path_1.default.dirname((0, node_url_1.fileURLToPath)(options.moduleUrl));
        }
        catch {
            // moduleUrl is not a valid file:// URL; fall back to process.cwd().
        }
    }
    return process.cwd();
};
/** Read at most `limit` bytes from a file to avoid unbounded reads. */
const safeReadFilePrefix = (filePath, limit = 256) => {
    const fd = node_fs_1.default.openSync(filePath, "r");
    try {
        const buf = Buffer.alloc(limit);
        const bytesRead = node_fs_1.default.readSync(fd, buf, 0, limit, 0);
        return buf.subarray(0, bytesRead).toString("utf-8");
    }
    finally {
        node_fs_1.default.closeSync(fd);
    }
};
const cacheGitCommit = (searchDir, commit) => {
    cachedGitCommitBySearchDir.set(searchDir, commit);
    return commit;
};
const clearCachedGitCommits = () => {
    cachedGitCommitBySearchDir.clear();
};
const resolveGitLookupDepth = (searchDir, packageRoot) => {
    if (!packageRoot) {
        return undefined;
    }
    const relative = node_path_1.default.relative(packageRoot, searchDir);
    if (relative.startsWith("..") || node_path_1.default.isAbsolute(relative)) {
        return undefined;
    }
    const depth = relative ? relative.split(node_path_1.default.sep).filter(Boolean).length : 0;
    return depth + 1;
};
const readCommitFromGit = (searchDir, packageRoot) => {
    const headPath = (0, git_root_js_1.resolveGitHeadPath)(searchDir, {
        maxDepth: resolveGitLookupDepth(searchDir, packageRoot),
    });
    if (!headPath) {
        return undefined;
    }
    const head = node_fs_1.default.readFileSync(headPath, "utf-8").trim();
    if (!head) {
        return null;
    }
    if (head.startsWith("ref:")) {
        const ref = head.replace(/^ref:\s*/i, "").trim();
        const refsBase = resolveGitRefsBase(headPath);
        const refPath = resolveRefPath(refsBase, ref);
        if (!refPath) {
            return null;
        }
        try {
            const refHash = safeReadFilePrefix(refPath).trim();
            return formatCommit(refHash);
        }
        catch (error) {
            if (!isMissingPathError(error)) {
                throw error;
            }
        }
        return readCommitFromPackedRefs(refsBase, ref);
    }
    return formatCommit(head);
};
const resolveGitRefsBase = (headPath) => {
    const gitDir = node_path_1.default.dirname(headPath);
    try {
        const commonDir = safeReadFilePrefix(node_path_1.default.join(gitDir, "commondir")).trim();
        if (commonDir) {
            return node_path_1.default.resolve(gitDir, commonDir);
        }
    }
    catch (error) {
        if (!isMissingPathError(error)) {
            throw error;
        }
        // Plain repo git dirs do not have commondir.
    }
    return gitDir;
};
const readCommitFromPackedRefs = (refsBase, ref) => {
    try {
        const packedRefs = node_fs_1.default.readFileSync(node_path_1.default.join(refsBase, "packed-refs"), "utf-8");
        for (const line of packedRefs.split("\n")) {
            if (!line || line.startsWith("#") || line.startsWith("^")) {
                continue;
            }
            const [commit, packedRef] = line.trim().split(/\s+/, 2);
            if (packedRef === ref) {
                return formatCommit(commit);
            }
        }
        return null;
    }
    catch (error) {
        if (!isMissingPathError(error)) {
            throw error;
        }
        return null;
    }
};
/** Safely resolve a git ref path, rejecting traversal attacks from a crafted HEAD file. */
const resolveRefPath = (refsBase, ref) => {
    if (!ref.startsWith("refs/")) {
        return null;
    }
    if (node_path_1.default.isAbsolute(ref)) {
        return null;
    }
    if (ref.split(/[/]/).includes("..")) {
        return null;
    }
    const resolved = node_path_1.default.resolve(refsBase, ref);
    const rel = node_path_1.default.relative(refsBase, resolved);
    if (!rel || rel.startsWith("..") || node_path_1.default.isAbsolute(rel)) {
        return null;
    }
    return resolved;
};
const readCommitFromPackageJson = () => {
    try {
        const require = (0, node_module_1.createRequire)(import.meta.url);
        const pkg = require("../../package.json");
        return formatCommit(pkg.gitHead ?? pkg.githead ?? null);
    }
    catch {
        return null;
    }
};
const readCommitFromBuildInfo = () => {
    try {
        const require = (0, node_module_1.createRequire)(import.meta.url);
        const candidates = ["../build-info.json", "./build-info.json"];
        for (const candidate of candidates) {
            try {
                const info = require(candidate);
                const formatted = formatCommit(info.commit ?? null);
                if (formatted) {
                    return formatted;
                }
            }
            catch {
                // ignore missing candidate
            }
        }
        return null;
    }
    catch {
        return null;
    }
};
const resolveCommitHash = (options = {}) => {
    const env = options.env ?? process.env;
    const readers = options.readers ?? {};
    const readGitCommit = readers.readGitCommit ?? readCommitFromGit;
    const envCommit = env.GIT_COMMIT?.trim() || env.GIT_SHA?.trim();
    const normalized = formatCommit(envCommit);
    if (normalized) {
        return normalized;
    }
    const searchDir = resolveCommitSearchDir(options);
    if (cachedGitCommitBySearchDir.has(searchDir)) {
        return cachedGitCommitBySearchDir.get(searchDir) ?? null;
    }
    const packageRoot = (0, openclaw_root_js_1.resolveOpenClawPackageRootSync)({
        cwd: options.cwd,
        moduleUrl: options.moduleUrl,
    });
    try {
        const gitCommit = readGitCommit(searchDir, packageRoot);
        if (gitCommit !== undefined) {
            return cacheGitCommit(searchDir, gitCommit);
        }
    }
    catch {
        // Fall through to baked metadata for packaged installs that are not in a live checkout.
    }
    const buildInfoCommit = readers.readBuildInfoCommit?.() ?? readCommitFromBuildInfo();
    if (buildInfoCommit) {
        return cacheGitCommit(searchDir, buildInfoCommit);
    }
    const pkgCommit = readers.readPackageJsonCommit?.() ?? readCommitFromPackageJson();
    if (pkgCommit) {
        return cacheGitCommit(searchDir, pkgCommit);
    }
    try {
        return cacheGitCommit(searchDir, readGitCommit(searchDir, packageRoot) ?? null);
    }
    catch {
        return cacheGitCommit(searchDir, null);
    }
};
exports.resolveCommitHash = resolveCommitHash;
exports.__testing = {
    clearCachedGitCommits,
};
