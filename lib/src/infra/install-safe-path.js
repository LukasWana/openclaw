"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.unscopedPackageName = unscopedPackageName;
exports.packageNameMatchesId = packageNameMatchesId;
exports.safeDirName = safeDirName;
exports.safePathSegmentHashed = safePathSegmentHashed;
exports.resolveSafeInstallDir = resolveSafeInstallDir;
exports.assertCanonicalPathWithinBase = assertCanonicalPathWithinBase;
const node_crypto_1 = require("node:crypto");
const promises_1 = __importDefault(require("node:fs/promises"));
const node_path_1 = __importDefault(require("node:path"));
const path_guards_js_1 = require("./path-guards.js");
function unscopedPackageName(name) {
    const trimmed = name.trim();
    if (!trimmed) {
        return trimmed;
    }
    return trimmed.includes("/") ? (trimmed.split("/").pop() ?? trimmed) : trimmed;
}
function packageNameMatchesId(packageName, id) {
    const trimmedId = id.trim();
    if (!trimmedId) {
        return false;
    }
    const trimmedPackageName = packageName.trim();
    if (!trimmedPackageName) {
        return false;
    }
    return trimmedId === trimmedPackageName || trimmedId === unscopedPackageName(trimmedPackageName);
}
function safeDirName(input) {
    const trimmed = input.trim();
    if (!trimmed) {
        return trimmed;
    }
    return trimmed.replaceAll("/", "__").replaceAll("\\", "__");
}
function safePathSegmentHashed(input) {
    const trimmed = input.trim();
    const base = trimmed
        .replaceAll(/[\\/]/g, "-")
        .replaceAll(/[^a-zA-Z0-9._-]/g, "-")
        .replaceAll(/-+/g, "-")
        .replaceAll(/^-+/g, "")
        .replaceAll(/-+$/g, "");
    const normalized = base.length > 0 ? base : "skill";
    const safe = normalized === "." || normalized === ".." ? "skill" : normalized;
    const hash = (0, node_crypto_1.createHash)("sha256").update(trimmed).digest("hex").slice(0, 10);
    if (safe !== trimmed) {
        const prefix = safe.length > 50 ? safe.slice(0, 50) : safe;
        return `${prefix}-${hash}`;
    }
    if (safe.length > 60) {
        return `${safe.slice(0, 50)}-${hash}`;
    }
    return safe;
}
function resolveSafeInstallDir(params) {
    const encodedName = (params.nameEncoder ?? safeDirName)(params.id);
    const targetDir = node_path_1.default.join(params.baseDir, encodedName);
    const resolvedBase = node_path_1.default.resolve(params.baseDir);
    const resolvedTarget = node_path_1.default.resolve(targetDir);
    const relative = node_path_1.default.relative(resolvedBase, resolvedTarget);
    if (!relative ||
        relative === ".." ||
        relative.startsWith(`..${node_path_1.default.sep}`) ||
        node_path_1.default.isAbsolute(relative)) {
        return { ok: false, error: params.invalidNameMessage };
    }
    return { ok: true, path: targetDir };
}
async function assertCanonicalPathWithinBase(params) {
    const baseDir = node_path_1.default.resolve(params.baseDir);
    const candidatePath = node_path_1.default.resolve(params.candidatePath);
    if (!(0, path_guards_js_1.isPathInside)(baseDir, candidatePath)) {
        throw new Error(`Invalid path: must stay within ${params.boundaryLabel}`);
    }
    const baseLstat = await promises_1.default.lstat(baseDir);
    if (!baseLstat.isDirectory() || baseLstat.isSymbolicLink()) {
        throw new Error(`Invalid ${params.boundaryLabel}: base directory must be a real directory`);
    }
    const baseRealPath = await promises_1.default.realpath(baseDir);
    const validateDirectory = async (dirPath) => {
        const dirLstat = await promises_1.default.lstat(dirPath);
        if (!dirLstat.isDirectory() || dirLstat.isSymbolicLink()) {
            throw new Error(`Invalid path: must stay within ${params.boundaryLabel}`);
        }
        const dirRealPath = await promises_1.default.realpath(dirPath);
        if (!(0, path_guards_js_1.isPathInside)(baseRealPath, dirRealPath)) {
            throw new Error(`Invalid path: must stay within ${params.boundaryLabel}`);
        }
    };
    try {
        await validateDirectory(candidatePath);
        return;
    }
    catch (err) {
        const code = err.code;
        if (code !== "ENOENT") {
            throw err;
        }
    }
    await validateDirectory(node_path_1.default.dirname(candidatePath));
}
