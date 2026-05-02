"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildChannelUiCatalog = buildChannelUiCatalog;
exports.listChannelPluginCatalogEntries = listChannelPluginCatalogEntries;
exports.getChannelPluginCatalogEntry = getChannelPluginCatalogEntry;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const legacy_names_js_1 = require("../../compat/legacy-names.js");
const openclaw_root_js_1 = require("../../infra/openclaw-root.js");
const channel_catalog_registry_js_1 = require("../../plugins/channel-catalog-registry.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const utils_js_1 = require("../../utils.js");
const exposure_js_1 = require("./exposure.js");
const ORIGIN_PRIORITY = {
    config: 0,
    workspace: 1,
    global: 2,
    bundled: 3,
};
const EXTERNAL_CATALOG_PRIORITY = ORIGIN_PRIORITY.bundled + 1;
const FALLBACK_CATALOG_PRIORITY = EXTERNAL_CATALOG_PRIORITY + 1;
const ENV_CATALOG_PATHS = ["OPENCLAW_PLUGIN_CATALOG_PATHS", "OPENCLAW_MPM_CATALOG_PATHS"];
const OFFICIAL_CHANNEL_CATALOG_RELATIVE_PATH = node_path_1.default.join("dist", "channel-catalog.json");
function parseCatalogEntries(raw) {
    if (Array.isArray(raw)) {
        return raw.filter((entry) => (0, utils_js_1.isRecord)(entry));
    }
    if (!(0, utils_js_1.isRecord)(raw)) {
        return [];
    }
    const list = raw.entries ?? raw.packages ?? raw.plugins;
    if (!Array.isArray(list)) {
        return [];
    }
    return list.filter((entry) => (0, utils_js_1.isRecord)(entry));
}
function splitEnvPaths(value) {
    const trimmed = value.trim();
    if (!trimmed) {
        return [];
    }
    return trimmed
        .split(/[;,]/g)
        .flatMap((chunk) => chunk.split(node_path_1.default.delimiter))
        .map((entry) => entry.trim())
        .filter(Boolean);
}
function resolveDefaultCatalogPaths(env) {
    const configDir = (0, utils_js_1.resolveConfigDir)(env);
    return [
        node_path_1.default.join(configDir, "mpm", "plugins.json"),
        node_path_1.default.join(configDir, "mpm", "catalog.json"),
        node_path_1.default.join(configDir, "plugins", "catalog.json"),
    ];
}
function resolveExternalCatalogPaths(options) {
    if (options.catalogPaths && options.catalogPaths.length > 0) {
        return options.catalogPaths.map((entry) => entry.trim()).filter(Boolean);
    }
    const env = options.env ?? process.env;
    for (const key of ENV_CATALOG_PATHS) {
        const raw = env[key];
        if (raw && raw.trim()) {
            return splitEnvPaths(raw);
        }
    }
    return resolveDefaultCatalogPaths(env);
}
function loadExternalCatalogEntries(options) {
    const paths = resolveExternalCatalogPaths(options).map((rawPath) => (0, utils_js_1.resolveUserPath)(rawPath, options.env ?? process.env));
    return loadCatalogEntriesFromPaths(paths);
}
function loadCatalogEntriesFromPaths(paths) {
    const entries = [];
    for (const resolvedPath of paths) {
        if (!node_fs_1.default.existsSync(resolvedPath)) {
            continue;
        }
        try {
            const payload = JSON.parse(node_fs_1.default.readFileSync(resolvedPath, "utf-8"));
            entries.push(...parseCatalogEntries(payload));
        }
        catch {
            // Ignore invalid catalog files.
        }
    }
    return entries;
}
function resolveOfficialCatalogPaths(options) {
    if (options.officialCatalogPaths && options.officialCatalogPaths.length > 0) {
        return options.officialCatalogPaths.map((entry) => entry.trim()).filter(Boolean);
    }
    const packageRoots = [
        (0, openclaw_root_js_1.resolveOpenClawPackageRootSync)({ cwd: process.cwd() }),
        (0, openclaw_root_js_1.resolveOpenClawPackageRootSync)({ moduleUrl: import.meta.url }),
    ].filter((entry, index, all) => Boolean(entry) && all.indexOf(entry) === index);
    const candidates = packageRoots.map((packageRoot) => node_path_1.default.join(packageRoot, OFFICIAL_CHANNEL_CATALOG_RELATIVE_PATH));
    if (process.execPath) {
        const execDir = node_path_1.default.dirname(process.execPath);
        candidates.push(node_path_1.default.join(execDir, OFFICIAL_CHANNEL_CATALOG_RELATIVE_PATH));
        candidates.push(node_path_1.default.join(execDir, "channel-catalog.json"));
    }
    return candidates.filter((entry, index, all) => entry && all.indexOf(entry) === index);
}
function loadOfficialCatalogEntries(options) {
    return loadCatalogEntriesFromPaths(resolveOfficialCatalogPaths(options))
        .map((entry) => buildExternalCatalogEntry(entry))
        .filter((entry) => Boolean(entry));
}
function toChannelMeta(params) {
    const label = params.channel.label?.trim();
    if (!label) {
        return null;
    }
    const selectionLabel = params.channel.selectionLabel?.trim() || label;
    const detailLabel = params.channel.detailLabel?.trim();
    const docsPath = params.channel.docsPath?.trim() || `/channels/${params.id}`;
    const blurb = params.channel.blurb?.trim() || "";
    const systemImage = params.channel.systemImage?.trim();
    const exposure = (0, exposure_js_1.resolveChannelExposure)(params.channel);
    return {
        id: params.id,
        label,
        selectionLabel,
        ...(detailLabel ? { detailLabel } : {}),
        docsPath,
        docsLabel: (0, string_coerce_js_1.normalizeOptionalString)(params.channel.docsLabel),
        blurb,
        ...(params.channel.aliases ? { aliases: params.channel.aliases } : {}),
        ...(params.channel.preferOver ? { preferOver: params.channel.preferOver } : {}),
        ...(params.channel.order !== undefined ? { order: params.channel.order } : {}),
        ...(params.channel.selectionDocsPrefix
            ? { selectionDocsPrefix: params.channel.selectionDocsPrefix }
            : {}),
        ...(params.channel.selectionDocsOmitLabel !== undefined
            ? { selectionDocsOmitLabel: params.channel.selectionDocsOmitLabel }
            : {}),
        ...(params.channel.selectionExtras ? { selectionExtras: params.channel.selectionExtras } : {}),
        ...(systemImage ? { systemImage } : {}),
        ...(params.channel.markdownCapable !== undefined
            ? { markdownCapable: params.channel.markdownCapable }
            : {}),
        exposure,
        ...(params.channel.quickstartAllowFrom !== undefined
            ? { quickstartAllowFrom: params.channel.quickstartAllowFrom }
            : {}),
        ...(params.channel.forceAccountBinding !== undefined
            ? { forceAccountBinding: params.channel.forceAccountBinding }
            : {}),
        ...(params.channel.preferSessionLookupForAnnounceTarget !== undefined
            ? {
                preferSessionLookupForAnnounceTarget: params.channel.preferSessionLookupForAnnounceTarget,
            }
            : {}),
    };
}
function resolveInstallInfo(params) {
    const npmSpec = params.install?.npmSpec?.trim() ?? params.packageName?.trim();
    if (!npmSpec) {
        return null;
    }
    let localPath = (0, string_coerce_js_1.normalizeOptionalString)(params.install?.localPath);
    if (!localPath && params.workspaceDir && params.packageDir) {
        localPath = node_path_1.default.relative(params.workspaceDir, params.packageDir) || undefined;
    }
    const defaultChoice = params.install?.defaultChoice ?? (localPath ? "local" : "npm");
    return {
        npmSpec,
        ...(localPath ? { localPath } : {}),
        ...(defaultChoice ? { defaultChoice } : {}),
    };
}
function buildCatalogEntryFromManifest(params) {
    if (!params.channel) {
        return null;
    }
    const id = params.channel.id?.trim();
    if (!id) {
        return null;
    }
    const meta = toChannelMeta({ channel: params.channel, id });
    if (!meta) {
        return null;
    }
    const install = resolveInstallInfo({
        install: params.install,
        packageName: params.packageName,
        packageDir: params.packageDir,
        workspaceDir: params.workspaceDir,
    });
    if (!install) {
        return null;
    }
    const pluginId = (0, string_coerce_js_1.normalizeOptionalString)(params.pluginId);
    return {
        id,
        ...(pluginId ? { pluginId } : {}),
        ...(params.origin ? { origin: params.origin } : {}),
        meta,
        install,
    };
}
function buildExternalCatalogEntry(entry) {
    const manifest = entry[legacy_names_js_1.MANIFEST_KEY];
    return buildCatalogEntryFromManifest({
        packageName: entry.name,
        channel: manifest?.channel,
        install: manifest?.install,
    });
}
function buildChannelUiCatalog(plugins) {
    const entries = plugins.map((plugin) => {
        const detailLabel = plugin.meta.detailLabel ?? plugin.meta.selectionLabel ?? plugin.meta.label;
        return {
            id: plugin.id,
            label: plugin.meta.label,
            detailLabel,
            ...(plugin.meta.systemImage ? { systemImage: plugin.meta.systemImage } : {}),
        };
    });
    const order = entries.map((entry) => entry.id);
    const labels = {};
    const detailLabels = {};
    const systemImages = {};
    const byId = {};
    for (const entry of entries) {
        labels[entry.id] = entry.label;
        detailLabels[entry.id] = entry.detailLabel;
        if (entry.systemImage) {
            systemImages[entry.id] = entry.systemImage;
        }
        byId[entry.id] = entry;
    }
    return { entries, order, labels, detailLabels, systemImages, byId };
}
function listChannelPluginCatalogEntries(options = {}) {
    const manifestEntries = (0, channel_catalog_registry_js_1.listChannelCatalogEntries)({
        workspaceDir: options.workspaceDir,
        env: options.env,
    });
    const resolved = new Map();
    for (const candidate of manifestEntries) {
        if (options.excludeWorkspace && candidate.origin === "workspace") {
            continue;
        }
        const entry = buildCatalogEntryFromManifest({
            pluginId: candidate.pluginId,
            packageName: candidate.packageName,
            packageDir: candidate.rootDir,
            origin: candidate.origin,
            workspaceDir: candidate.workspaceDir ?? options.workspaceDir,
            channel: candidate.channel,
            install: candidate.install,
        });
        if (!entry) {
            continue;
        }
        const priority = ORIGIN_PRIORITY[candidate.origin] ?? 99;
        const existing = resolved.get(entry.id);
        if (!existing || priority < existing.priority) {
            resolved.set(entry.id, { entry, priority });
        }
    }
    for (const entry of loadOfficialCatalogEntries(options)) {
        const priority = FALLBACK_CATALOG_PRIORITY;
        const existing = resolved.get(entry.id);
        if (!existing || priority < existing.priority) {
            resolved.set(entry.id, { entry, priority });
        }
    }
    const externalEntries = loadExternalCatalogEntries(options)
        .map((entry) => buildExternalCatalogEntry(entry))
        .filter((entry) => Boolean(entry));
    for (const entry of externalEntries) {
        // External catalogs are the supported override seam for shipped fallback
        // metadata, but discovered plugins should still win when they are present.
        const priority = EXTERNAL_CATALOG_PRIORITY;
        const existing = resolved.get(entry.id);
        if (!existing || priority < existing.priority) {
            resolved.set(entry.id, { entry, priority });
        }
    }
    return Array.from(resolved.values())
        .map(({ entry }) => entry)
        .toSorted((a, b) => {
        const orderA = a.meta.order ?? 999;
        const orderB = b.meta.order ?? 999;
        if (orderA !== orderB) {
            return orderA - orderB;
        }
        return a.meta.label.localeCompare(b.meta.label);
    });
}
function getChannelPluginCatalogEntry(id, options = {}) {
    const trimmed = id.trim();
    if (!trimmed) {
        return undefined;
    }
    return listChannelPluginCatalogEntries(options).find((entry) => entry.id === trimmed);
}
