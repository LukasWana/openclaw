"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.DEFAULT_PLUGIN_ENTRY_CANDIDATES = exports.PLUGIN_MANIFEST_FILENAMES = exports.PLUGIN_MANIFEST_FILENAME = void 0;
exports.resolvePluginManifestPath = resolvePluginManifestPath;
exports.loadPluginManifest = loadPluginManifest;
exports.getPackageManifestMetadata = getPackageManifestMetadata;
exports.resolvePackageExtensionEntries = resolvePackageExtensionEntries;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const json5_1 = __importDefault(require("json5"));
const legacy_names_js_1 = require("../compat/legacy-names.js");
const boundary_file_read_js_1 = require("../infra/boundary-file-read.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const string_normalization_js_1 = require("../shared/string-normalization.js");
const utils_js_1 = require("../utils.js");
const manifest_command_aliases_js_1 = require("./manifest-command-aliases.js");
exports.PLUGIN_MANIFEST_FILENAME = "openclaw.plugin.json";
exports.PLUGIN_MANIFEST_FILENAMES = [exports.PLUGIN_MANIFEST_FILENAME];
function normalizeStringListRecord(value) {
    if (!(0, utils_js_1.isRecord)(value)) {
        return undefined;
    }
    const normalized = {};
    for (const [key, rawValues] of Object.entries(value)) {
        const providerId = (0, string_coerce_js_1.normalizeOptionalString)(key) ?? "";
        if (!providerId) {
            continue;
        }
        const values = (0, string_normalization_js_1.normalizeTrimmedStringList)(rawValues);
        if (values.length === 0) {
            continue;
        }
        normalized[providerId] = values;
    }
    return Object.keys(normalized).length > 0 ? normalized : undefined;
}
function normalizeStringRecord(value) {
    if (!(0, utils_js_1.isRecord)(value)) {
        return undefined;
    }
    const normalized = {};
    for (const [rawKey, rawValue] of Object.entries(value)) {
        const key = (0, string_coerce_js_1.normalizeOptionalString)(rawKey) ?? "";
        const value = (0, string_coerce_js_1.normalizeOptionalString)(rawValue) ?? "";
        if (!key || !value) {
            continue;
        }
        normalized[key] = value;
    }
    return Object.keys(normalized).length > 0 ? normalized : undefined;
}
function normalizeManifestContracts(value) {
    if (!(0, utils_js_1.isRecord)(value)) {
        return undefined;
    }
    const memoryEmbeddingProviders = (0, string_normalization_js_1.normalizeTrimmedStringList)(value.memoryEmbeddingProviders);
    const speechProviders = (0, string_normalization_js_1.normalizeTrimmedStringList)(value.speechProviders);
    const realtimeTranscriptionProviders = (0, string_normalization_js_1.normalizeTrimmedStringList)(value.realtimeTranscriptionProviders);
    const realtimeVoiceProviders = (0, string_normalization_js_1.normalizeTrimmedStringList)(value.realtimeVoiceProviders);
    const mediaUnderstandingProviders = (0, string_normalization_js_1.normalizeTrimmedStringList)(value.mediaUnderstandingProviders);
    const imageGenerationProviders = (0, string_normalization_js_1.normalizeTrimmedStringList)(value.imageGenerationProviders);
    const videoGenerationProviders = (0, string_normalization_js_1.normalizeTrimmedStringList)(value.videoGenerationProviders);
    const musicGenerationProviders = (0, string_normalization_js_1.normalizeTrimmedStringList)(value.musicGenerationProviders);
    const webFetchProviders = (0, string_normalization_js_1.normalizeTrimmedStringList)(value.webFetchProviders);
    const webSearchProviders = (0, string_normalization_js_1.normalizeTrimmedStringList)(value.webSearchProviders);
    const tools = (0, string_normalization_js_1.normalizeTrimmedStringList)(value.tools);
    const contracts = {
        ...(memoryEmbeddingProviders.length > 0 ? { memoryEmbeddingProviders } : {}),
        ...(speechProviders.length > 0 ? { speechProviders } : {}),
        ...(realtimeTranscriptionProviders.length > 0 ? { realtimeTranscriptionProviders } : {}),
        ...(realtimeVoiceProviders.length > 0 ? { realtimeVoiceProviders } : {}),
        ...(mediaUnderstandingProviders.length > 0 ? { mediaUnderstandingProviders } : {}),
        ...(imageGenerationProviders.length > 0 ? { imageGenerationProviders } : {}),
        ...(videoGenerationProviders.length > 0 ? { videoGenerationProviders } : {}),
        ...(musicGenerationProviders.length > 0 ? { musicGenerationProviders } : {}),
        ...(webFetchProviders.length > 0 ? { webFetchProviders } : {}),
        ...(webSearchProviders.length > 0 ? { webSearchProviders } : {}),
        ...(tools.length > 0 ? { tools } : {}),
    };
    return Object.keys(contracts).length > 0 ? contracts : undefined;
}
function isManifestConfigLiteral(value) {
    return (value === null ||
        typeof value === "string" ||
        typeof value === "number" ||
        typeof value === "boolean");
}
function normalizeManifestDangerousConfigFlags(value) {
    if (!Array.isArray(value)) {
        return undefined;
    }
    const normalized = [];
    for (const entry of value) {
        if (!(0, utils_js_1.isRecord)(entry)) {
            continue;
        }
        const path = (0, string_coerce_js_1.normalizeOptionalString)(entry.path) ?? "";
        if (!path || !isManifestConfigLiteral(entry.equals)) {
            continue;
        }
        normalized.push({ path, equals: entry.equals });
    }
    return normalized.length > 0 ? normalized : undefined;
}
function normalizeManifestSecretInputPaths(value) {
    if (!Array.isArray(value)) {
        return undefined;
    }
    const normalized = [];
    for (const entry of value) {
        if (!(0, utils_js_1.isRecord)(entry)) {
            continue;
        }
        const path = (0, string_coerce_js_1.normalizeOptionalString)(entry.path) ?? "";
        if (!path) {
            continue;
        }
        const expected = entry.expected === "string" ? entry.expected : undefined;
        normalized.push({
            path,
            ...(expected ? { expected } : {}),
        });
    }
    return normalized.length > 0 ? normalized : undefined;
}
function normalizeManifestConfigContracts(value) {
    if (!(0, utils_js_1.isRecord)(value)) {
        return undefined;
    }
    const compatibilityMigrationPaths = (0, string_normalization_js_1.normalizeTrimmedStringList)(value.compatibilityMigrationPaths);
    const compatibilityRuntimePaths = (0, string_normalization_js_1.normalizeTrimmedStringList)(value.compatibilityRuntimePaths);
    const rawSecretInputs = (0, utils_js_1.isRecord)(value.secretInputs) ? value.secretInputs : undefined;
    const dangerousFlags = normalizeManifestDangerousConfigFlags(value.dangerousFlags);
    const secretInputPaths = rawSecretInputs
        ? normalizeManifestSecretInputPaths(rawSecretInputs.paths)
        : undefined;
    const secretInputs = secretInputPaths && secretInputPaths.length > 0
        ? {
            ...(rawSecretInputs?.bundledDefaultEnabled === true
                ? { bundledDefaultEnabled: true }
                : rawSecretInputs?.bundledDefaultEnabled === false
                    ? { bundledDefaultEnabled: false }
                    : {}),
            paths: secretInputPaths,
        }
        : undefined;
    const configContracts = {
        ...(compatibilityMigrationPaths.length > 0 ? { compatibilityMigrationPaths } : {}),
        ...(compatibilityRuntimePaths.length > 0 ? { compatibilityRuntimePaths } : {}),
        ...(dangerousFlags ? { dangerousFlags } : {}),
        ...(secretInputs ? { secretInputs } : {}),
    };
    return Object.keys(configContracts).length > 0 ? configContracts : undefined;
}
function normalizeManifestModelSupport(value) {
    if (!(0, utils_js_1.isRecord)(value)) {
        return undefined;
    }
    const modelPrefixes = (0, string_normalization_js_1.normalizeTrimmedStringList)(value.modelPrefixes);
    const modelPatterns = (0, string_normalization_js_1.normalizeTrimmedStringList)(value.modelPatterns);
    const modelSupport = {
        ...(modelPrefixes.length > 0 ? { modelPrefixes } : {}),
        ...(modelPatterns.length > 0 ? { modelPatterns } : {}),
    };
    return Object.keys(modelSupport).length > 0 ? modelSupport : undefined;
}
function normalizeManifestActivation(value) {
    if (!(0, utils_js_1.isRecord)(value)) {
        return undefined;
    }
    const onProviders = (0, string_normalization_js_1.normalizeTrimmedStringList)(value.onProviders);
    const onAgentHarnesses = (0, string_normalization_js_1.normalizeTrimmedStringList)(value.onAgentHarnesses);
    const onCommands = (0, string_normalization_js_1.normalizeTrimmedStringList)(value.onCommands);
    const onChannels = (0, string_normalization_js_1.normalizeTrimmedStringList)(value.onChannels);
    const onRoutes = (0, string_normalization_js_1.normalizeTrimmedStringList)(value.onRoutes);
    const onCapabilities = (0, string_normalization_js_1.normalizeTrimmedStringList)(value.onCapabilities).filter((capability) => capability === "provider" ||
        capability === "channel" ||
        capability === "tool" ||
        capability === "hook");
    const activation = {
        ...(onProviders.length > 0 ? { onProviders } : {}),
        ...(onAgentHarnesses.length > 0 ? { onAgentHarnesses } : {}),
        ...(onCommands.length > 0 ? { onCommands } : {}),
        ...(onChannels.length > 0 ? { onChannels } : {}),
        ...(onRoutes.length > 0 ? { onRoutes } : {}),
        ...(onCapabilities.length > 0 ? { onCapabilities } : {}),
    };
    return Object.keys(activation).length > 0 ? activation : undefined;
}
function normalizeManifestSetupProviders(value) {
    if (!Array.isArray(value)) {
        return undefined;
    }
    const normalized = [];
    for (const entry of value) {
        if (!(0, utils_js_1.isRecord)(entry)) {
            continue;
        }
        const id = (0, string_coerce_js_1.normalizeOptionalString)(entry.id) ?? "";
        if (!id) {
            continue;
        }
        const authMethods = (0, string_normalization_js_1.normalizeTrimmedStringList)(entry.authMethods);
        const envVars = (0, string_normalization_js_1.normalizeTrimmedStringList)(entry.envVars);
        normalized.push({
            id,
            ...(authMethods.length > 0 ? { authMethods } : {}),
            ...(envVars.length > 0 ? { envVars } : {}),
        });
    }
    return normalized.length > 0 ? normalized : undefined;
}
function normalizeManifestSetup(value) {
    if (!(0, utils_js_1.isRecord)(value)) {
        return undefined;
    }
    const providers = normalizeManifestSetupProviders(value.providers);
    const cliBackends = (0, string_normalization_js_1.normalizeTrimmedStringList)(value.cliBackends);
    const configMigrations = (0, string_normalization_js_1.normalizeTrimmedStringList)(value.configMigrations);
    const requiresRuntime = typeof value.requiresRuntime === "boolean" ? value.requiresRuntime : undefined;
    const setup = {
        ...(providers ? { providers } : {}),
        ...(cliBackends.length > 0 ? { cliBackends } : {}),
        ...(configMigrations.length > 0 ? { configMigrations } : {}),
        ...(requiresRuntime !== undefined ? { requiresRuntime } : {}),
    };
    return Object.keys(setup).length > 0 ? setup : undefined;
}
function normalizeManifestQaRunners(value) {
    if (!Array.isArray(value)) {
        return undefined;
    }
    const normalized = [];
    for (const entry of value) {
        if (!(0, utils_js_1.isRecord)(entry)) {
            continue;
        }
        const commandName = (0, string_coerce_js_1.normalizeOptionalString)(entry.commandName) ?? "";
        if (!commandName) {
            continue;
        }
        const description = (0, string_coerce_js_1.normalizeOptionalString)(entry.description) ?? "";
        normalized.push({
            commandName,
            ...(description ? { description } : {}),
        });
    }
    return normalized.length > 0 ? normalized : undefined;
}
function normalizeProviderAuthChoices(value) {
    if (!Array.isArray(value)) {
        return undefined;
    }
    const normalized = [];
    for (const entry of value) {
        if (!(0, utils_js_1.isRecord)(entry)) {
            continue;
        }
        const provider = (0, string_coerce_js_1.normalizeOptionalString)(entry.provider) ?? "";
        const method = (0, string_coerce_js_1.normalizeOptionalString)(entry.method) ?? "";
        const choiceId = (0, string_coerce_js_1.normalizeOptionalString)(entry.choiceId) ?? "";
        if (!provider || !method || !choiceId) {
            continue;
        }
        const choiceLabel = (0, string_coerce_js_1.normalizeOptionalString)(entry.choiceLabel) ?? "";
        const choiceHint = (0, string_coerce_js_1.normalizeOptionalString)(entry.choiceHint) ?? "";
        const assistantPriority = typeof entry.assistantPriority === "number" && Number.isFinite(entry.assistantPriority)
            ? entry.assistantPriority
            : undefined;
        const assistantVisibility = entry.assistantVisibility === "manual-only" || entry.assistantVisibility === "visible"
            ? entry.assistantVisibility
            : undefined;
        const deprecatedChoiceIds = (0, string_normalization_js_1.normalizeTrimmedStringList)(entry.deprecatedChoiceIds);
        const groupId = (0, string_coerce_js_1.normalizeOptionalString)(entry.groupId) ?? "";
        const groupLabel = (0, string_coerce_js_1.normalizeOptionalString)(entry.groupLabel) ?? "";
        const groupHint = (0, string_coerce_js_1.normalizeOptionalString)(entry.groupHint) ?? "";
        const optionKey = (0, string_coerce_js_1.normalizeOptionalString)(entry.optionKey) ?? "";
        const cliFlag = (0, string_coerce_js_1.normalizeOptionalString)(entry.cliFlag) ?? "";
        const cliOption = (0, string_coerce_js_1.normalizeOptionalString)(entry.cliOption) ?? "";
        const cliDescription = (0, string_coerce_js_1.normalizeOptionalString)(entry.cliDescription) ?? "";
        const onboardingScopes = (0, string_normalization_js_1.normalizeTrimmedStringList)(entry.onboardingScopes).filter((scope) => scope === "text-inference" || scope === "image-generation");
        normalized.push({
            provider,
            method,
            choiceId,
            ...(choiceLabel ? { choiceLabel } : {}),
            ...(choiceHint ? { choiceHint } : {}),
            ...(assistantPriority !== undefined ? { assistantPriority } : {}),
            ...(assistantVisibility ? { assistantVisibility } : {}),
            ...(deprecatedChoiceIds.length > 0 ? { deprecatedChoiceIds } : {}),
            ...(groupId ? { groupId } : {}),
            ...(groupLabel ? { groupLabel } : {}),
            ...(groupHint ? { groupHint } : {}),
            ...(optionKey ? { optionKey } : {}),
            ...(cliFlag ? { cliFlag } : {}),
            ...(cliOption ? { cliOption } : {}),
            ...(cliDescription ? { cliDescription } : {}),
            ...(onboardingScopes.length > 0 ? { onboardingScopes } : {}),
        });
    }
    return normalized.length > 0 ? normalized : undefined;
}
function normalizeChannelConfigs(value) {
    if (!(0, utils_js_1.isRecord)(value)) {
        return undefined;
    }
    const normalized = {};
    for (const [key, rawEntry] of Object.entries(value)) {
        const channelId = (0, string_coerce_js_1.normalizeOptionalString)(key) ?? "";
        if (!channelId || !(0, utils_js_1.isRecord)(rawEntry)) {
            continue;
        }
        const schema = (0, utils_js_1.isRecord)(rawEntry.schema) ? rawEntry.schema : null;
        if (!schema) {
            continue;
        }
        const uiHints = (0, utils_js_1.isRecord)(rawEntry.uiHints)
            ? rawEntry.uiHints
            : undefined;
        const runtime = (0, utils_js_1.isRecord)(rawEntry.runtime) && typeof rawEntry.runtime.safeParse === "function"
            ? rawEntry.runtime
            : undefined;
        const label = (0, string_coerce_js_1.normalizeOptionalString)(rawEntry.label) ?? "";
        const description = (0, string_coerce_js_1.normalizeOptionalString)(rawEntry.description) ?? "";
        const preferOver = (0, string_normalization_js_1.normalizeTrimmedStringList)(rawEntry.preferOver);
        normalized[channelId] = {
            schema,
            ...(uiHints ? { uiHints } : {}),
            ...(runtime ? { runtime } : {}),
            ...(label ? { label } : {}),
            ...(description ? { description } : {}),
            ...(preferOver.length > 0 ? { preferOver } : {}),
        };
    }
    return Object.keys(normalized).length > 0 ? normalized : undefined;
}
function resolvePluginManifestPath(rootDir) {
    for (const filename of exports.PLUGIN_MANIFEST_FILENAMES) {
        const candidate = node_path_1.default.join(rootDir, filename);
        if (node_fs_1.default.existsSync(candidate)) {
            return candidate;
        }
    }
    return node_path_1.default.join(rootDir, exports.PLUGIN_MANIFEST_FILENAME);
}
function parsePluginKind(raw) {
    if (typeof raw === "string") {
        return raw;
    }
    if (Array.isArray(raw) && raw.length > 0 && raw.every((k) => typeof k === "string")) {
        return raw.length === 1 ? raw[0] : raw;
    }
    return undefined;
}
function loadPluginManifest(rootDir, rejectHardlinks = true) {
    const manifestPath = resolvePluginManifestPath(rootDir);
    const opened = (0, boundary_file_read_js_1.openBoundaryFileSync)({
        absolutePath: manifestPath,
        rootPath: rootDir,
        boundaryLabel: "plugin root",
        rejectHardlinks,
    });
    if (!opened.ok) {
        return (0, boundary_file_read_js_1.matchBoundaryFileOpenFailure)(opened, {
            path: () => ({
                ok: false,
                error: `plugin manifest not found: ${manifestPath}`,
                manifestPath,
            }),
            fallback: (failure) => ({
                ok: false,
                error: `unsafe plugin manifest path: ${manifestPath} (${failure.reason})`,
                manifestPath,
            }),
        });
    }
    let raw;
    try {
        raw = json5_1.default.parse(node_fs_1.default.readFileSync(opened.fd, "utf-8"));
    }
    catch (err) {
        return {
            ok: false,
            error: `failed to parse plugin manifest: ${String(err)}`,
            manifestPath,
        };
    }
    finally {
        node_fs_1.default.closeSync(opened.fd);
    }
    if (!(0, utils_js_1.isRecord)(raw)) {
        return { ok: false, error: "plugin manifest must be an object", manifestPath };
    }
    const id = (0, string_coerce_js_1.normalizeOptionalString)(raw.id) ?? "";
    if (!id) {
        return { ok: false, error: "plugin manifest requires id", manifestPath };
    }
    const configSchema = (0, utils_js_1.isRecord)(raw.configSchema) ? raw.configSchema : null;
    if (!configSchema) {
        return { ok: false, error: "plugin manifest requires configSchema", manifestPath };
    }
    const kind = parsePluginKind(raw.kind);
    const enabledByDefault = raw.enabledByDefault === true;
    const legacyPluginIds = (0, string_normalization_js_1.normalizeTrimmedStringList)(raw.legacyPluginIds);
    const autoEnableWhenConfiguredProviders = (0, string_normalization_js_1.normalizeTrimmedStringList)(raw.autoEnableWhenConfiguredProviders);
    const name = (0, string_coerce_js_1.normalizeOptionalString)(raw.name);
    const description = (0, string_coerce_js_1.normalizeOptionalString)(raw.description);
    const version = (0, string_coerce_js_1.normalizeOptionalString)(raw.version);
    const channels = (0, string_normalization_js_1.normalizeTrimmedStringList)(raw.channels);
    const providers = (0, string_normalization_js_1.normalizeTrimmedStringList)(raw.providers);
    const providerDiscoveryEntry = (0, string_coerce_js_1.normalizeOptionalString)(raw.providerDiscoveryEntry);
    const modelSupport = normalizeManifestModelSupport(raw.modelSupport);
    const cliBackends = (0, string_normalization_js_1.normalizeTrimmedStringList)(raw.cliBackends);
    const commandAliases = (0, manifest_command_aliases_js_1.normalizeManifestCommandAliases)(raw.commandAliases);
    const providerAuthEnvVars = normalizeStringListRecord(raw.providerAuthEnvVars);
    const providerAuthAliases = normalizeStringRecord(raw.providerAuthAliases);
    const channelEnvVars = normalizeStringListRecord(raw.channelEnvVars);
    const providerAuthChoices = normalizeProviderAuthChoices(raw.providerAuthChoices);
    const activation = normalizeManifestActivation(raw.activation);
    const setup = normalizeManifestSetup(raw.setup);
    const qaRunners = normalizeManifestQaRunners(raw.qaRunners);
    const skills = (0, string_normalization_js_1.normalizeTrimmedStringList)(raw.skills);
    const contracts = normalizeManifestContracts(raw.contracts);
    const configContracts = normalizeManifestConfigContracts(raw.configContracts);
    const channelConfigs = normalizeChannelConfigs(raw.channelConfigs);
    let uiHints;
    if ((0, utils_js_1.isRecord)(raw.uiHints)) {
        uiHints = raw.uiHints;
    }
    return {
        ok: true,
        manifest: {
            id,
            configSchema,
            ...(enabledByDefault ? { enabledByDefault } : {}),
            ...(legacyPluginIds.length > 0 ? { legacyPluginIds } : {}),
            ...(autoEnableWhenConfiguredProviders.length > 0
                ? { autoEnableWhenConfiguredProviders }
                : {}),
            kind,
            channels,
            providers,
            providerDiscoveryEntry,
            modelSupport,
            cliBackends,
            commandAliases,
            providerAuthEnvVars,
            providerAuthAliases,
            channelEnvVars,
            providerAuthChoices,
            activation,
            setup,
            qaRunners,
            skills,
            name,
            description,
            version,
            uiHints,
            contracts,
            configContracts,
            channelConfigs,
        },
        manifestPath,
    };
}
exports.DEFAULT_PLUGIN_ENTRY_CANDIDATES = [
    "index.ts",
    "index.js",
    "index.mjs",
    "index.cjs",
];
function getPackageManifestMetadata(manifest) {
    if (!manifest) {
        return undefined;
    }
    return manifest[legacy_names_js_1.MANIFEST_KEY];
}
function resolvePackageExtensionEntries(manifest) {
    const raw = getPackageManifestMetadata(manifest)?.extensions;
    if (!Array.isArray(raw)) {
        return { status: "missing", entries: [] };
    }
    const entries = raw.map((entry) => (0, string_coerce_js_1.normalizeOptionalString)(entry) ?? "").filter(Boolean);
    if (entries.length === 0) {
        return { status: "empty", entries: [] };
    }
    return { status: "ok", entries };
}
