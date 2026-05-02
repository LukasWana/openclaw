"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizeSandboxHostPath = normalizeSandboxHostPath;
exports.resolveSandboxHostPathViaExistingAncestor = resolveSandboxHostPathViaExistingAncestor;
const node_path_1 = require("node:path");
const boundary_path_js_1 = require("../../infra/boundary-path.js");
function stripWindowsNamespacePrefix(input) {
    if (input.startsWith("\\\\?\\")) {
        const withoutPrefix = input.slice(4);
        if (withoutPrefix.toUpperCase().startsWith("UNC\\")) {
            return `\\\\${withoutPrefix.slice(4)}`;
        }
        return withoutPrefix;
    }
    if (input.startsWith("//?/")) {
        const withoutPrefix = input.slice(4);
        if (withoutPrefix.toUpperCase().startsWith("UNC/")) {
            return `//${withoutPrefix.slice(4)}`;
        }
        return withoutPrefix;
    }
    return input;
}
/**
 * Normalize a POSIX host path: resolve `.`, `..`, collapse `//`, strip trailing `/`.
 */
function normalizeSandboxHostPath(raw) {
    const trimmed = stripWindowsNamespacePrefix(raw.trim());
    if (!trimmed) {
        return "/";
    }
    const normalized = node_path_1.posix.normalize(trimmed.replaceAll("\\", "/"));
    return normalized.replace(/\/+$/, "") || "/";
}
/**
 * Resolve a path through the deepest existing ancestor so parent symlinks are honored
 * even when the final source leaf does not exist yet.
 */
function resolveSandboxHostPathViaExistingAncestor(sourcePath) {
    if (!sourcePath.startsWith("/")) {
        return sourcePath;
    }
    return normalizeSandboxHostPath((0, boundary_path_js_1.resolvePathViaExistingAncestorSync)(sourcePath));
}
