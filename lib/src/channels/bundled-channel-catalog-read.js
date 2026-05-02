"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.listBundledChannelCatalogEntries = listBundledChannelCatalogEntries;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const openclaw_root_js_1 = require("../infra/openclaw-root.js");
const bundled_dir_js_1 = require("../plugins/bundled-dir.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const OFFICIAL_CHANNEL_CATALOG_RELATIVE_PATH = node_path_1.default.join("dist", "channel-catalog.json");
function listPackageRoots() {
    return [
        (0, openclaw_root_js_1.resolveOpenClawPackageRootSync)({ cwd: process.cwd() }),
        (0, openclaw_root_js_1.resolveOpenClawPackageRootSync)({ moduleUrl: import.meta.url }),
    ].filter((entry, index, all) => Boolean(entry) && all.indexOf(entry) === index);
}
function listBundledExtensionPackageJsonPaths(env = process.env) {
    // Delegate to the plugin loader's resolver so channel metadata stays in lock
    // step with whichever bundled plugin tree is actually loaded at runtime
    // (source extensions/ in dev/test, dist/extensions in published installs,
    // dist-runtime/extensions when paired with dist, etc.). See
    // src/plugins/bundled-dir.ts for the full candidate-order policy and
    // src/plugins/bundled-dir.test.ts for the precedence coverage. Reusing the
    // resolver also picks up OPENCLAW_BUNDLED_PLUGINS_DIR overrides and the
    // bun --compile sibling layout for free.
    const extensionsRoot = (0, bundled_dir_js_1.resolveBundledPluginsDir)(env);
    if (!extensionsRoot) {
        return [];
    }
    try {
        return node_fs_1.default
            .readdirSync(extensionsRoot, { withFileTypes: true })
            .filter((entry) => entry.isDirectory())
            .map((entry) => node_path_1.default.join(extensionsRoot, entry.name, "package.json"))
            .filter((entry) => node_fs_1.default.existsSync(entry));
    }
    catch {
        return [];
    }
}
function readBundledExtensionCatalogEntriesSync() {
    const entries = [];
    for (const packageJsonPath of listBundledExtensionPackageJsonPaths()) {
        try {
            const payload = JSON.parse(node_fs_1.default.readFileSync(packageJsonPath, "utf8"));
            entries.push(payload);
        }
        catch {
            continue;
        }
    }
    return entries;
}
function readOfficialCatalogFileSync() {
    for (const packageRoot of listPackageRoots()) {
        const candidate = node_path_1.default.join(packageRoot, OFFICIAL_CHANNEL_CATALOG_RELATIVE_PATH);
        if (!node_fs_1.default.existsSync(candidate)) {
            continue;
        }
        try {
            const payload = JSON.parse(node_fs_1.default.readFileSync(candidate, "utf8"));
            return Array.isArray(payload.entries) ? payload.entries : [];
        }
        catch {
            continue;
        }
    }
    return [];
}
function toBundledChannelEntry(entry) {
    const channel = entry.openclaw?.channel;
    const id = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(channel?.id);
    if (!id || !channel) {
        return null;
    }
    const aliases = Array.isArray(channel.aliases)
        ? channel.aliases
            .map((alias) => (0, string_coerce_js_1.normalizeOptionalLowercaseString)(alias))
            .filter((alias) => Boolean(alias))
        : [];
    const order = typeof channel.order === "number" && Number.isFinite(channel.order)
        ? channel.order
        : Number.MAX_SAFE_INTEGER;
    return {
        id,
        channel,
        aliases,
        order,
    };
}
function listBundledChannelCatalogEntries() {
    const bundledEntries = readBundledExtensionCatalogEntriesSync()
        .map((entry) => toBundledChannelEntry(entry))
        .filter((entry) => Boolean(entry));
    if (bundledEntries.length > 0) {
        return bundledEntries;
    }
    return readOfficialCatalogFileSync()
        .map((entry) => toBundledChannelEntry(entry))
        .filter((entry) => Boolean(entry));
}
