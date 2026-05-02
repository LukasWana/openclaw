"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.collectPluginConfigContractMatches = collectPluginConfigContractMatches;
exports.resolvePluginConfigContractsById = resolvePluginConfigContractsById;
const utils_js_1 = require("../utils.js");
const bundled_plugin_metadata_js_1 = require("./bundled-plugin-metadata.js");
const manifest_registry_js_1 = require("./manifest-registry.js");
function normalizePathPattern(pathPattern) {
    return pathPattern
        .split(".")
        .map((segment) => segment.trim())
        .filter(Boolean);
}
function appendPathSegment(path, segment) {
    if (!path) {
        return segment;
    }
    return /^\d+$/.test(segment) ? `${path}[${segment}]` : `${path}.${segment}`;
}
function collectPluginConfigContractMatches(params) {
    const pattern = normalizePathPattern(params.pathPattern);
    if (pattern.length === 0) {
        return [];
    }
    let states = [{ segments: [], value: params.root }];
    for (const segment of pattern) {
        const nextStates = [];
        for (const state of states) {
            if (segment === "*") {
                if (Array.isArray(state.value)) {
                    for (const [index, value] of state.value.entries()) {
                        nextStates.push({
                            segments: [...state.segments, String(index)],
                            value,
                        });
                    }
                    continue;
                }
                if ((0, utils_js_1.isRecord)(state.value)) {
                    for (const [key, value] of Object.entries(state.value)) {
                        nextStates.push({
                            segments: [...state.segments, key],
                            value,
                        });
                    }
                }
                continue;
            }
            if (Array.isArray(state.value)) {
                const index = Number.parseInt(segment, 10);
                if (Number.isInteger(index) && index >= 0 && index < state.value.length) {
                    nextStates.push({
                        segments: [...state.segments, segment],
                        value: state.value[index],
                    });
                }
                continue;
            }
            if (!(0, utils_js_1.isRecord)(state.value) || !Object.prototype.hasOwnProperty.call(state.value, segment)) {
                continue;
            }
            nextStates.push({
                segments: [...state.segments, segment],
                value: state.value[segment],
            });
        }
        states = nextStates;
        if (states.length === 0) {
            break;
        }
    }
    return states.map((state) => ({
        path: state.segments.reduce(appendPathSegment, ""),
        value: state.value,
    }));
}
function resolvePluginConfigContractsById(params) {
    const matches = new Map();
    const pluginIds = [
        ...new Set(params.pluginIds.map((pluginId) => pluginId.trim()).filter(Boolean)),
    ];
    if (pluginIds.length === 0) {
        return matches;
    }
    const resolvedPluginIds = new Set();
    const registry = (0, manifest_registry_js_1.loadPluginManifestRegistry)({
        config: params.config,
        workspaceDir: params.workspaceDir,
        env: params.env,
        cache: params.cache,
    });
    for (const plugin of registry.plugins) {
        if (!pluginIds.includes(plugin.id)) {
            continue;
        }
        resolvedPluginIds.add(plugin.id);
        if (!plugin.configContracts) {
            continue;
        }
        matches.set(plugin.id, {
            origin: plugin.origin,
            configContracts: plugin.configContracts,
        });
    }
    if (params.fallbackToBundledMetadata ?? true) {
        for (const pluginId of pluginIds) {
            if (matches.has(pluginId) || resolvedPluginIds.has(pluginId)) {
                continue;
            }
            const bundled = (0, bundled_plugin_metadata_js_1.findBundledPluginMetadataById)(pluginId);
            if (!bundled?.manifest.configContracts) {
                continue;
            }
            matches.set(pluginId, {
                origin: "bundled",
                configContracts: bundled.manifest.configContracts,
            });
        }
    }
    return matches;
}
