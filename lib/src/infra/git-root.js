"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.DEFAULT_GIT_DISCOVERY_MAX_DEPTH = void 0;
exports.findGitRoot = findGitRoot;
exports.resolveGitHeadPath = resolveGitHeadPath;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
exports.DEFAULT_GIT_DISCOVERY_MAX_DEPTH = 12;
function walkUpFrom(startDir, opts, resolveAtDir) {
    let current = node_path_1.default.resolve(startDir);
    const maxDepth = opts.maxDepth ?? exports.DEFAULT_GIT_DISCOVERY_MAX_DEPTH;
    for (let i = 0; i < maxDepth; i += 1) {
        const resolved = resolveAtDir(current);
        if (resolved !== null && resolved !== undefined) {
            return resolved;
        }
        const parent = node_path_1.default.dirname(current);
        if (parent === current) {
            break;
        }
        current = parent;
    }
    return null;
}
function hasGitMarker(repoRoot) {
    const gitPath = node_path_1.default.join(repoRoot, ".git");
    try {
        const stat = node_fs_1.default.statSync(gitPath);
        return stat.isDirectory() || stat.isFile();
    }
    catch {
        return false;
    }
}
function findGitRoot(startDir, opts = {}) {
    // A `.git` file counts as a repo marker even if it is not a valid gitdir pointer.
    return walkUpFrom(startDir, opts, (repoRoot) => (hasGitMarker(repoRoot) ? repoRoot : null));
}
function resolveGitDirFromMarker(repoRoot) {
    const gitPath = node_path_1.default.join(repoRoot, ".git");
    try {
        const stat = node_fs_1.default.statSync(gitPath);
        if (stat.isDirectory()) {
            return gitPath;
        }
        if (!stat.isFile()) {
            return null;
        }
        const raw = node_fs_1.default.readFileSync(gitPath, "utf-8");
        const match = raw.match(/gitdir:\s*(.+)/i);
        if (!match?.[1]) {
            return null;
        }
        return node_path_1.default.resolve(repoRoot, match[1].trim());
    }
    catch {
        return null;
    }
}
function resolveGitHeadPath(startDir, opts = {}) {
    // Stricter than findGitRoot: keep walking until a resolvable git dir is found.
    return walkUpFrom(startDir, opts, (repoRoot) => {
        const gitDir = resolveGitDirFromMarker(repoRoot);
        return gitDir ? node_path_1.default.join(gitDir, "HEAD") : null;
    });
}
