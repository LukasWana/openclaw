"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveOpenClawPackageRoot = resolveOpenClawPackageRoot;
exports.resolveOpenClawPackageRootSync = resolveOpenClawPackageRootSync;
const node_path_1 = __importDefault(require("node:path"));
const node_url_1 = require("node:url");
const openclaw_root_fs_runtime_js_1 = require("./openclaw-root.fs.runtime.js");
const CORE_PACKAGE_NAMES = new Set(["openclaw"]);
function parsePackageName(raw) {
    const parsed = JSON.parse(raw);
    return typeof parsed.name === "string" ? parsed.name : null;
}
async function readPackageName(dir) {
    try {
        return parsePackageName(await openclaw_root_fs_runtime_js_1.openClawRootFs.readFile(node_path_1.default.join(dir, "package.json"), "utf-8"));
    }
    catch {
        return null;
    }
}
function readPackageNameSync(dir) {
    try {
        return parsePackageName(openclaw_root_fs_runtime_js_1.openClawRootFsSync.readFileSync(node_path_1.default.join(dir, "package.json"), "utf-8"));
    }
    catch {
        return null;
    }
}
async function findPackageRoot(startDir, maxDepth = 12) {
    for (const current of iterAncestorDirs(startDir, maxDepth)) {
        const name = await readPackageName(current);
        if (name && CORE_PACKAGE_NAMES.has(name)) {
            return current;
        }
    }
    return null;
}
function findPackageRootSync(startDir, maxDepth = 12) {
    for (const current of iterAncestorDirs(startDir, maxDepth)) {
        const name = readPackageNameSync(current);
        if (name && CORE_PACKAGE_NAMES.has(name)) {
            return current;
        }
    }
    return null;
}
function* iterAncestorDirs(startDir, maxDepth) {
    let current = node_path_1.default.resolve(startDir);
    for (let i = 0; i < maxDepth; i += 1) {
        yield current;
        const parent = node_path_1.default.dirname(current);
        if (parent === current) {
            break;
        }
        current = parent;
    }
}
function candidateDirsFromArgv1(argv1) {
    const normalized = node_path_1.default.resolve(argv1);
    const candidates = [node_path_1.default.dirname(normalized)];
    // Resolve symlinks for version managers (nvm, fnm, n, Homebrew/Linuxbrew)
    // that create symlinks in bin/ pointing to the real package location.
    try {
        const resolved = openclaw_root_fs_runtime_js_1.openClawRootFsSync.realpathSync(normalized);
        if (resolved !== normalized) {
            candidates.push(node_path_1.default.dirname(resolved));
        }
    }
    catch {
        // realpathSync throws if path doesn't exist; keep original candidates
    }
    const parts = normalized.split(node_path_1.default.sep);
    const binIndex = parts.lastIndexOf(".bin");
    if (binIndex > 0 && parts[binIndex - 1] === "node_modules") {
        const binName = node_path_1.default.basename(normalized);
        const nodeModulesDir = parts.slice(0, binIndex).join(node_path_1.default.sep);
        candidates.push(node_path_1.default.join(nodeModulesDir, binName));
    }
    return candidates;
}
async function resolveOpenClawPackageRoot(opts) {
    for (const candidate of buildCandidates(opts)) {
        const found = await findPackageRoot(candidate);
        if (found) {
            return found;
        }
    }
    return null;
}
function resolveOpenClawPackageRootSync(opts) {
    for (const candidate of buildCandidates(opts)) {
        const found = findPackageRootSync(candidate);
        if (found) {
            return found;
        }
    }
    return null;
}
function buildCandidates(opts) {
    const candidates = [];
    if (opts.moduleUrl) {
        try {
            candidates.push(node_path_1.default.dirname((0, node_url_1.fileURLToPath)(opts.moduleUrl)));
        }
        catch {
            // Ignore invalid file:// URLs and keep other package-root hints.
        }
    }
    if (opts.argv1) {
        candidates.push(...candidateDirsFromArgv1(opts.argv1));
    }
    if (opts.cwd) {
        candidates.push(opts.cwd);
    }
    return candidates;
}
