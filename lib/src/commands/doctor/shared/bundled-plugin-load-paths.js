"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.scanBundledPluginLoadPathMigrations = scanBundledPluginLoadPathMigrations;
exports.collectBundledPluginLoadPathWarnings = collectBundledPluginLoadPathWarnings;
exports.maybeRepairBundledPluginLoadPaths = maybeRepairBundledPluginLoadPaths;
const node_path_1 = __importDefault(require("node:path"));
const agent_scope_js_1 = require("../../../agents/agent-scope.js");
const bundled_sources_js_1 = require("../../../plugins/bundled-sources.js");
const ansi_js_1 = require("../../../terminal/ansi.js");
const utils_js_1 = require("../../../utils.js");
const object_js_1 = require("./object.js");
function resolveBundledWorkspaceDir(cfg) {
    return (0, agent_scope_js_1.resolveAgentWorkspaceDir)(cfg, (0, agent_scope_js_1.resolveDefaultAgentId)(cfg)) ?? undefined;
}
function normalizeBundledLookupPath(targetPath) {
    const normalized = node_path_1.default.normalize(targetPath);
    const root = node_path_1.default.parse(normalized).root;
    let trimmed = normalized;
    while (trimmed.length > root.length && (trimmed.endsWith(node_path_1.default.sep) || trimmed.endsWith("/"))) {
        trimmed = trimmed.slice(0, -1);
    }
    return trimmed;
}
function buildLegacyBundledPath(localPath) {
    const normalized = normalizeBundledLookupPath(localPath);
    for (const bundledRoot of [
        node_path_1.default.join("dist", "extensions"),
        node_path_1.default.join("dist-runtime", "extensions"),
    ]) {
        const marker = `${bundledRoot}${node_path_1.default.sep}`;
        const markerIndex = normalized.lastIndexOf(marker);
        if (markerIndex === -1) {
            continue;
        }
        const packageRoot = normalized.slice(0, markerIndex);
        const bundledLeaf = normalized.slice(markerIndex + marker.length);
        if (!bundledLeaf) {
            continue;
        }
        return node_path_1.default.join(packageRoot, "extensions", bundledLeaf);
    }
    return null;
}
function scanBundledPluginLoadPathMigrations(cfg, env = process.env) {
    const plugins = (0, object_js_1.asObjectRecord)(cfg.plugins);
    const load = (0, object_js_1.asObjectRecord)(plugins?.load);
    const rawPaths = Array.isArray(load?.paths) ? load.paths : [];
    if (rawPaths.length === 0) {
        return [];
    }
    const bundled = (0, bundled_sources_js_1.resolveBundledPluginSources)({
        workspaceDir: resolveBundledWorkspaceDir(cfg),
        env,
    });
    if (bundled.size === 0) {
        return [];
    }
    const legacyPathMap = new Map();
    for (const source of bundled.values()) {
        const legacyPath = buildLegacyBundledPath(source.localPath);
        if (!legacyPath) {
            continue;
        }
        legacyPathMap.set(normalizeBundledLookupPath(legacyPath), {
            pluginId: source.pluginId,
            toPath: source.localPath,
        });
    }
    const hits = [];
    for (const rawPath of rawPaths) {
        if (typeof rawPath !== "string") {
            continue;
        }
        const normalized = normalizeBundledLookupPath((0, utils_js_1.resolveUserPath)(rawPath, env));
        const match = legacyPathMap.get(normalized);
        if (!match) {
            continue;
        }
        hits.push({
            pluginId: match.pluginId,
            fromPath: rawPath,
            toPath: match.toPath,
            pathLabel: "plugins.load.paths",
        });
    }
    return hits;
}
function collectBundledPluginLoadPathWarnings(params) {
    if (params.hits.length === 0) {
        return [];
    }
    const lines = params.hits.map((hit) => `- ${hit.pathLabel}: legacy bundled plugin path "${hit.fromPath}" still points at ${hit.pluginId}; current packaged path is "${hit.toPath}".`);
    lines.push(`- Run "${params.doctorFixCommand}" to rewrite these bundled plugin paths.`);
    return lines.map((line) => (0, ansi_js_1.sanitizeForLog)(line));
}
function maybeRepairBundledPluginLoadPaths(cfg, env = process.env) {
    const hits = scanBundledPluginLoadPathMigrations(cfg, env);
    if (hits.length === 0) {
        return { config: cfg, changes: [] };
    }
    const next = structuredClone(cfg);
    const paths = next.plugins?.load?.paths;
    if (!Array.isArray(paths)) {
        return { config: cfg, changes: [] };
    }
    const replacements = new Map(hits.map((hit) => [normalizeBundledLookupPath((0, utils_js_1.resolveUserPath)(hit.fromPath, env)), hit]));
    const seen = new Set();
    const rewritten = [];
    for (const entry of paths) {
        if (typeof entry !== "string") {
            rewritten.push(entry);
            continue;
        }
        const resolved = normalizeBundledLookupPath((0, utils_js_1.resolveUserPath)(entry, env));
        const replacement = replacements.get(resolved)?.toPath ?? entry;
        const replacementResolved = normalizeBundledLookupPath((0, utils_js_1.resolveUserPath)(replacement, env));
        if (seen.has(replacementResolved)) {
            continue;
        }
        seen.add(replacementResolved);
        rewritten.push(replacement);
    }
    next.plugins = {
        ...next.plugins,
        load: {
            ...next.plugins?.load,
            paths: rewritten,
        },
    };
    return {
        config: next,
        changes: hits.map((hit) => `- plugins.load.paths: rewrote bundled ${hit.pluginId} path from ${hit.fromPath} to ${hit.toPath}`),
    };
}
