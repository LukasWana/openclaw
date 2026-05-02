"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.findBundledPluginSourceInMap = findBundledPluginSourceInMap;
exports.resolveBundledPluginSources = resolveBundledPluginSources;
exports.findBundledPluginSource = findBundledPluginSource;
exports.resolveBundledPluginInstallCommandHint = resolveBundledPluginInstallCommandHint;
const string_coerce_js_1 = require("../shared/string-coerce.js");
const discovery_js_1 = require("./discovery.js");
const manifest_js_1 = require("./manifest.js");
function findBundledPluginSourceInMap(params) {
    const targetValue = params.lookup.value.trim();
    if (!targetValue) {
        return undefined;
    }
    if (params.lookup.kind === "pluginId") {
        return params.bundled.get(targetValue);
    }
    for (const source of params.bundled.values()) {
        if (source.npmSpec === targetValue) {
            return source;
        }
    }
    return undefined;
}
function resolveBundledPluginSources(params) {
    const discovery = (0, discovery_js_1.discoverOpenClawPlugins)({
        workspaceDir: params.workspaceDir,
        env: params.env,
    });
    const bundled = new Map();
    for (const candidate of discovery.candidates) {
        if (candidate.origin !== "bundled") {
            continue;
        }
        const manifest = (0, manifest_js_1.loadPluginManifest)(candidate.rootDir, false);
        if (!manifest.ok) {
            continue;
        }
        const pluginId = manifest.manifest.id;
        if (bundled.has(pluginId)) {
            continue;
        }
        const npmSpec = (0, string_coerce_js_1.normalizeOptionalString)(candidate.packageManifest?.install?.npmSpec) ||
            (0, string_coerce_js_1.normalizeOptionalString)(candidate.packageName) ||
            undefined;
        bundled.set(pluginId, {
            pluginId,
            localPath: candidate.rootDir,
            npmSpec,
        });
    }
    return bundled;
}
function findBundledPluginSource(params) {
    const bundled = resolveBundledPluginSources({
        workspaceDir: params.workspaceDir,
        env: params.env,
    });
    return findBundledPluginSourceInMap({
        bundled,
        lookup: params.lookup,
    });
}
function resolveBundledPluginInstallCommandHint(params) {
    const bundledSource = findBundledPluginSource({
        lookup: { kind: "pluginId", value: params.pluginId },
        workspaceDir: params.workspaceDir,
        env: params.env,
    });
    if (!bundledSource?.localPath) {
        return null;
    }
    return `openclaw plugins install ${bundledSource.localPath}`;
}
