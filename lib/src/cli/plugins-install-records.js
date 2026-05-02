"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.extractInstalledNpmPackageName = extractInstalledNpmPackageName;
exports.extractInstalledNpmHookPackageName = extractInstalledNpmHookPackageName;
const npm_registry_spec_js_1 = require("../infra/npm-registry-spec.js");
function extractInstalledNpmPackageName(install) {
    if (install.source !== "npm") {
        return undefined;
    }
    const resolvedName = install.resolvedName?.trim();
    if (resolvedName) {
        return resolvedName;
    }
    return ((install.spec ? (0, npm_registry_spec_js_1.parseRegistryNpmSpec)(install.spec)?.name : undefined) ??
        (install.resolvedSpec ? (0, npm_registry_spec_js_1.parseRegistryNpmSpec)(install.resolvedSpec)?.name : undefined));
}
function extractInstalledNpmHookPackageName(install) {
    const resolvedName = install.resolvedName?.trim();
    if (resolvedName) {
        return resolvedName;
    }
    return ((install.spec ? (0, npm_registry_spec_js_1.parseRegistryNpmSpec)(install.spec)?.name : undefined) ??
        (install.resolvedSpec ? (0, npm_registry_spec_js_1.parseRegistryNpmSpec)(install.resolvedSpec)?.name : undefined));
}
