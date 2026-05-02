"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.toRelativeWorkspacePath = toRelativeWorkspacePath;
exports.toRelativeSandboxPath = toRelativeSandboxPath;
exports.resolvePathFromInput = resolvePathFromInput;
const node_path_1 = __importDefault(require("node:path"));
const path_guards_js_1 = require("../infra/path-guards.js");
const sandbox_paths_js_1 = require("./sandbox-paths.js");
function throwPathEscapesBoundary(params) {
    const boundary = params.options?.boundaryLabel ?? "workspace root";
    const suffix = params.options?.includeRootInError ? ` (${params.rootResolved})` : "";
    throw new Error(`Path escapes ${boundary}${suffix}: ${params.candidate}`);
}
function validateRelativePathWithinBoundary(params) {
    if (params.relativePath === "" || params.relativePath === ".") {
        if (params.options?.allowRoot) {
            return "";
        }
        throwPathEscapesBoundary({
            options: params.options,
            rootResolved: params.rootResolved,
            candidate: params.candidate,
        });
    }
    if (params.relativePath.startsWith("..") || params.isAbsolutePath(params.relativePath)) {
        throwPathEscapesBoundary({
            options: params.options,
            rootResolved: params.rootResolved,
            candidate: params.candidate,
        });
    }
    return params.relativePath;
}
function toRelativePathUnderRoot(params) {
    const resolvedInput = (0, sandbox_paths_js_1.resolveSandboxInputPath)(params.candidate, params.options?.cwd ?? params.root);
    if (process.platform === "win32") {
        const rootResolved = node_path_1.default.win32.resolve(params.root);
        const resolvedCandidate = node_path_1.default.win32.resolve(resolvedInput);
        const rootForCompare = (0, path_guards_js_1.normalizeWindowsPathForComparison)(rootResolved);
        const targetForCompare = (0, path_guards_js_1.normalizeWindowsPathForComparison)(resolvedCandidate);
        const relative = node_path_1.default.win32.relative(rootForCompare, targetForCompare);
        return validateRelativePathWithinBoundary({
            relativePath: relative,
            isAbsolutePath: node_path_1.default.win32.isAbsolute,
            options: params.options,
            rootResolved,
            candidate: params.candidate,
        });
    }
    const rootResolved = node_path_1.default.resolve(params.root);
    const resolvedCandidate = node_path_1.default.resolve(resolvedInput);
    const relative = node_path_1.default.relative(rootResolved, resolvedCandidate);
    return validateRelativePathWithinBoundary({
        relativePath: relative,
        isAbsolutePath: node_path_1.default.isAbsolute,
        options: params.options,
        rootResolved,
        candidate: params.candidate,
    });
}
function toRelativeBoundaryPath(params) {
    return toRelativePathUnderRoot({
        root: params.root,
        candidate: params.candidate,
        options: {
            allowRoot: params.options?.allowRoot,
            cwd: params.options?.cwd,
            boundaryLabel: params.boundaryLabel,
            includeRootInError: params.includeRootInError,
        },
    });
}
function toRelativeWorkspacePath(root, candidate, options) {
    return toRelativeBoundaryPath({
        root,
        candidate,
        options,
        boundaryLabel: "workspace root",
    });
}
function toRelativeSandboxPath(root, candidate, options) {
    return toRelativeBoundaryPath({
        root,
        candidate,
        options,
        boundaryLabel: "sandbox root",
        includeRootInError: true,
    });
}
function resolvePathFromInput(filePath, cwd) {
    return node_path_1.default.normalize((0, sandbox_paths_js_1.resolveSandboxInputPath)(filePath, cwd));
}
