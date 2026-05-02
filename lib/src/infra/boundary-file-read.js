"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.canUseBoundaryFileOpen = canUseBoundaryFileOpen;
exports.openBoundaryFileSync = openBoundaryFileSync;
exports.matchBoundaryFileOpenFailure = matchBoundaryFileOpenFailure;
exports.openBoundaryFile = openBoundaryFile;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const boundary_path_js_1 = require("./boundary-path.js");
const safe_open_sync_js_1 = require("./safe-open-sync.js");
function canUseBoundaryFileOpen(ioFs) {
    return (typeof ioFs.openSync === "function" &&
        typeof ioFs.closeSync === "function" &&
        typeof ioFs.fstatSync === "function" &&
        typeof ioFs.lstatSync === "function" &&
        typeof ioFs.realpathSync === "function" &&
        typeof ioFs.readFileSync === "function" &&
        typeof ioFs.constants === "object" &&
        ioFs.constants !== null);
}
function openBoundaryFileSync(params) {
    const ioFs = params.ioFs ?? node_fs_1.default;
    const resolved = resolveBoundaryFilePathGeneric({
        absolutePath: params.absolutePath,
        resolve: (absolutePath) => (0, boundary_path_js_1.resolveBoundaryPathSync)({
            absolutePath,
            rootPath: params.rootPath,
            rootCanonicalPath: params.rootRealPath,
            boundaryLabel: params.boundaryLabel,
            skipLexicalRootCheck: params.skipLexicalRootCheck,
        }),
    });
    if (resolved instanceof Promise) {
        return toBoundaryValidationError(new Error("Unexpected async boundary resolution"));
    }
    return finalizeBoundaryFileOpen({
        resolved,
        maxBytes: params.maxBytes,
        rejectHardlinks: params.rejectHardlinks,
        allowedType: params.allowedType,
        ioFs,
    });
}
function matchBoundaryFileOpenFailure(failure, handlers) {
    switch (failure.reason) {
        case "path":
            return handlers.path ? handlers.path(failure) : handlers.fallback(failure);
        case "validation":
            return handlers.validation ? handlers.validation(failure) : handlers.fallback(failure);
        case "io":
            return handlers.io ? handlers.io(failure) : handlers.fallback(failure);
    }
    return handlers.fallback(failure);
}
function openBoundaryFileResolved(params) {
    const opened = (0, safe_open_sync_js_1.openVerifiedFileSync)({
        filePath: params.absolutePath,
        resolvedPath: params.resolvedPath,
        rejectHardlinks: params.rejectHardlinks ?? true,
        maxBytes: params.maxBytes,
        allowedType: params.allowedType,
        ioFs: params.ioFs,
    });
    if (!opened.ok) {
        return opened;
    }
    return {
        ok: true,
        path: opened.path,
        fd: opened.fd,
        stat: opened.stat,
        rootRealPath: params.rootRealPath,
    };
}
function finalizeBoundaryFileOpen(params) {
    if ("ok" in params.resolved) {
        return params.resolved;
    }
    return openBoundaryFileResolved({
        absolutePath: params.resolved.absolutePath,
        resolvedPath: params.resolved.resolvedPath,
        rootRealPath: params.resolved.rootRealPath,
        maxBytes: params.maxBytes,
        rejectHardlinks: params.rejectHardlinks,
        allowedType: params.allowedType,
        ioFs: params.ioFs,
    });
}
async function openBoundaryFile(params) {
    const ioFs = params.ioFs ?? node_fs_1.default;
    const maybeResolved = resolveBoundaryFilePathGeneric({
        absolutePath: params.absolutePath,
        resolve: (absolutePath) => (0, boundary_path_js_1.resolveBoundaryPath)({
            absolutePath,
            rootPath: params.rootPath,
            rootCanonicalPath: params.rootRealPath,
            boundaryLabel: params.boundaryLabel,
            policy: params.aliasPolicy,
            skipLexicalRootCheck: params.skipLexicalRootCheck,
        }),
    });
    const resolved = maybeResolved instanceof Promise ? await maybeResolved : maybeResolved;
    return finalizeBoundaryFileOpen({
        resolved,
        maxBytes: params.maxBytes,
        rejectHardlinks: params.rejectHardlinks,
        allowedType: params.allowedType,
        ioFs,
    });
}
function toBoundaryValidationError(error) {
    return { ok: false, reason: "validation", error };
}
function mapResolvedBoundaryPath(absolutePath, resolved) {
    return {
        absolutePath,
        resolvedPath: resolved.canonicalPath,
        rootRealPath: resolved.rootCanonicalPath,
    };
}
function resolveBoundaryFilePathGeneric(params) {
    const absolutePath = node_path_1.default.resolve(params.absolutePath);
    try {
        const resolved = params.resolve(absolutePath);
        if (resolved instanceof Promise) {
            return resolved
                .then((value) => mapResolvedBoundaryPath(absolutePath, value))
                .catch((error) => toBoundaryValidationError(error));
        }
        return mapResolvedBoundaryPath(absolutePath, resolved);
    }
    catch (error) {
        return toBoundaryValidationError(error);
    }
}
