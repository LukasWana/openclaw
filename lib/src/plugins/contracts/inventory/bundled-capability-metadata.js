"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.BUNDLED_AUTO_ENABLE_PROVIDER_PLUGIN_IDS = exports.BUNDLED_LEGACY_PLUGIN_ID_ALIASES = exports.BUNDLED_PLUGIN_CONTRACT_SNAPSHOTS = void 0;
exports.buildBundledPluginContractSnapshot = buildBundledPluginContractSnapshot;
exports.hasBundledPluginContractSnapshotCapabilities = hasBundledPluginContractSnapshotCapabilities;
exports.resolveBundledContractSnapshotPluginIds = resolveBundledContractSnapshotPluginIds;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const node_url_1 = require("node:url");
const bundled_plugin_scan_js_1 = require("../../bundled-plugin-scan.js");
const manifest_js_1 = require("../../manifest.js");
const sdk_alias_js_1 = require("../../sdk-alias.js");
const shared_js_1 = require("../shared.js");
const CURRENT_MODULE_PATH = (0, node_url_1.fileURLToPath)(import.meta.url);
const OPENCLAW_PACKAGE_ROOT = (0, sdk_alias_js_1.resolveLoaderPackageRoot)({
    modulePath: CURRENT_MODULE_PATH,
    moduleUrl: import.meta.url,
}) ?? (0, node_url_1.fileURLToPath)(new URL("../../../..", import.meta.url));
const RUNNING_FROM_BUILT_ARTIFACT = CURRENT_MODULE_PATH.includes(`${node_path_1.default.sep}dist${node_path_1.default.sep}`) ||
    CURRENT_MODULE_PATH.includes(`${node_path_1.default.sep}dist-runtime${node_path_1.default.sep}`);
function readJsonRecord(filePath) {
    try {
        const raw = JSON.parse(node_fs_1.default.readFileSync(filePath, "utf-8"));
        return raw && typeof raw === "object" && !Array.isArray(raw)
            ? raw
            : undefined;
    }
    catch {
        return undefined;
    }
}
function readBundledCapabilityManifest(pluginDir) {
    const packageJson = readJsonRecord(node_path_1.default.join(pluginDir, "package.json"));
    const extensions = (0, bundled_plugin_scan_js_1.normalizeBundledPluginStringList)(packageJson?.openclaw && typeof packageJson.openclaw === "object"
        ? packageJson.openclaw.extensions
        : undefined);
    if (extensions.length === 0) {
        return undefined;
    }
    const raw = readJsonRecord(node_path_1.default.join(pluginDir, manifest_js_1.PLUGIN_MANIFEST_FILENAME));
    const id = typeof raw?.id === "string" ? raw.id.trim() : "";
    if (!id) {
        return undefined;
    }
    return raw;
}
function listBundledCapabilityManifests() {
    const scanDir = (0, bundled_plugin_scan_js_1.resolveBundledPluginScanDir)({
        packageRoot: OPENCLAW_PACKAGE_ROOT,
        runningFromBuiltArtifact: RUNNING_FROM_BUILT_ARTIFACT,
    });
    if (!scanDir) {
        return [];
    }
    return node_fs_1.default
        .readdirSync(scanDir, { withFileTypes: true })
        .filter((entry) => entry.isDirectory())
        .map((entry) => readBundledCapabilityManifest(node_path_1.default.join(scanDir, entry.name)))
        .filter((manifest) => manifest !== undefined)
        .toSorted((left, right) => left.id.localeCompare(right.id));
}
const BUNDLED_CAPABILITY_MANIFESTS = listBundledCapabilityManifests();
function buildBundledPluginContractSnapshot(manifest) {
    return {
        pluginId: manifest.id,
        cliBackendIds: (0, shared_js_1.uniqueStrings)(manifest.cliBackends, (value) => value.trim()),
        providerIds: (0, shared_js_1.uniqueStrings)(manifest.providers, (value) => value.trim()),
        speechProviderIds: (0, shared_js_1.uniqueStrings)(manifest.contracts?.speechProviders, (value) => value.trim()),
        realtimeTranscriptionProviderIds: (0, shared_js_1.uniqueStrings)(manifest.contracts?.realtimeTranscriptionProviders, (value) => value.trim()),
        realtimeVoiceProviderIds: (0, shared_js_1.uniqueStrings)(manifest.contracts?.realtimeVoiceProviders, (value) => value.trim()),
        mediaUnderstandingProviderIds: (0, shared_js_1.uniqueStrings)(manifest.contracts?.mediaUnderstandingProviders, (value) => value.trim()),
        imageGenerationProviderIds: (0, shared_js_1.uniqueStrings)(manifest.contracts?.imageGenerationProviders, (value) => value.trim()),
        videoGenerationProviderIds: (0, shared_js_1.uniqueStrings)(manifest.contracts?.videoGenerationProviders, (value) => value.trim()),
        musicGenerationProviderIds: (0, shared_js_1.uniqueStrings)(manifest.contracts?.musicGenerationProviders, (value) => value.trim()),
        webFetchProviderIds: (0, shared_js_1.uniqueStrings)(manifest.contracts?.webFetchProviders, (value) => value.trim()),
        webSearchProviderIds: (0, shared_js_1.uniqueStrings)(manifest.contracts?.webSearchProviders, (value) => value.trim()),
        toolNames: (0, shared_js_1.uniqueStrings)(manifest.contracts?.tools, (value) => value.trim()),
    };
}
function hasBundledPluginContractSnapshotCapabilities(entry) {
    return (entry.cliBackendIds.length > 0 ||
        entry.providerIds.length > 0 ||
        entry.speechProviderIds.length > 0 ||
        entry.realtimeTranscriptionProviderIds.length > 0 ||
        entry.realtimeVoiceProviderIds.length > 0 ||
        entry.mediaUnderstandingProviderIds.length > 0 ||
        entry.imageGenerationProviderIds.length > 0 ||
        entry.videoGenerationProviderIds.length > 0 ||
        entry.musicGenerationProviderIds.length > 0 ||
        entry.webFetchProviderIds.length > 0 ||
        entry.webSearchProviderIds.length > 0 ||
        entry.toolNames.length > 0);
}
exports.BUNDLED_PLUGIN_CONTRACT_SNAPSHOTS = BUNDLED_CAPABILITY_MANIFESTS.map(buildBundledPluginContractSnapshot)
    .filter(hasBundledPluginContractSnapshotCapabilities)
    .toSorted((left, right) => left.pluginId.localeCompare(right.pluginId));
exports.BUNDLED_LEGACY_PLUGIN_ID_ALIASES = Object.fromEntries(BUNDLED_CAPABILITY_MANIFESTS.flatMap((manifest) => (manifest.legacyPluginIds ?? []).map((legacyPluginId) => [legacyPluginId, manifest.id])).toSorted(([left], [right]) => left.localeCompare(right)));
exports.BUNDLED_AUTO_ENABLE_PROVIDER_PLUGIN_IDS = Object.fromEntries(BUNDLED_CAPABILITY_MANIFESTS.flatMap((manifest) => (manifest.autoEnableWhenConfiguredProviders ?? []).map((providerId) => [
    providerId,
    manifest.id,
])).toSorted(([left], [right]) => left.localeCompare(right)));
function resolveBundledContractSnapshotPluginIds(key) {
    return exports.BUNDLED_PLUGIN_CONTRACT_SNAPSHOTS.filter((entry) => entry[key].length > 0)
        .map((entry) => entry.pluginId)
        .toSorted((left, right) => left.localeCompare(right));
}
