"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ModelRegistry = exports.AuthStorage = void 0;
exports.normalizeDiscoveredPiModel = normalizeDiscoveredPiModel;
exports.scrubLegacyStaticAuthJsonEntriesForDiscovery = scrubLegacyStaticAuthJsonEntriesForDiscovery;
exports.addEnvBackedPiCredentials = addEnvBackedPiCredentials;
exports.resolvePiCredentialsForDiscovery = resolvePiCredentialsForDiscovery;
exports.discoverAuthStorage = discoverAuthStorage;
exports.discoverModels = discoverModels;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const PiCodingAgent = __importStar(require("@mariozechner/pi-coding-agent"));
const provider_model_compat_js_1 = require("../plugins/provider-model-compat.js");
const provider_runtime_js_1 = require("../plugins/provider-runtime.js");
const synthetic_auth_runtime_js_1 = require("../plugins/synthetic-auth.runtime.js");
const utils_js_1 = require("../utils.js");
const store_js_1 = require("./auth-profiles/store.js");
const model_auth_env_vars_js_1 = require("./model-auth-env-vars.js");
const model_auth_env_js_1 = require("./model-auth-env.js");
const pi_auth_credentials_js_1 = require("./pi-auth-credentials.js");
const PiAuthStorageClass = PiCodingAgent.AuthStorage;
exports.AuthStorage = PiAuthStorageClass;
const PiModelRegistryClass = PiCodingAgent.ModelRegistry;
exports.ModelRegistry = PiModelRegistryClass;
function createInMemoryAuthStorageBackend(initialData) {
    let snapshot = JSON.stringify(initialData, null, 2);
    return {
        withLock(update) {
            const { result, next } = update(snapshot);
            if (typeof next === "string") {
                snapshot = next;
            }
            return result;
        },
    };
}
function normalizeDiscoveredPiModel(value, agentDir) {
    if (!(0, utils_js_1.isRecord)(value)) {
        return value;
    }
    if (typeof value.id !== "string" ||
        typeof value.name !== "string" ||
        typeof value.provider !== "string") {
        return value;
    }
    const model = value;
    const pluginNormalized = (0, provider_runtime_js_1.normalizeProviderResolvedModelWithPlugin)({
        provider: model.provider,
        context: {
            provider: model.provider,
            modelId: model.id,
            model: model,
            agentDir,
        },
    }) ?? model;
    const compatNormalized = (0, provider_runtime_js_1.applyProviderResolvedModelCompatWithPlugins)({
        provider: model.provider,
        context: {
            provider: model.provider,
            modelId: model.id,
            model: pluginNormalized,
            agentDir,
        },
    }) ?? pluginNormalized;
    const transportNormalized = (0, provider_runtime_js_1.applyProviderResolvedTransportWithPlugin)({
        provider: model.provider,
        context: {
            provider: model.provider,
            modelId: model.id,
            model: compatNormalized,
            agentDir,
        },
    }) ?? compatNormalized;
    if (!(0, utils_js_1.isRecord)(transportNormalized) ||
        typeof transportNormalized.id !== "string" ||
        typeof transportNormalized.name !== "string" ||
        typeof transportNormalized.provider !== "string" ||
        typeof transportNormalized.api !== "string") {
        return value;
    }
    return (0, provider_model_compat_js_1.normalizeModelCompat)(transportNormalized);
}
function instantiatePiModelRegistry(authStorage, modelsJsonPath) {
    const Registry = PiModelRegistryClass;
    if (typeof Registry.create === "function") {
        return Registry.create(authStorage, modelsJsonPath);
    }
    return new Registry(authStorage, modelsJsonPath);
}
function createOpenClawModelRegistry(authStorage, modelsJsonPath, agentDir) {
    const registry = instantiatePiModelRegistry(authStorage, modelsJsonPath);
    const getAll = registry.getAll.bind(registry);
    const getAvailable = registry.getAvailable.bind(registry);
    const find = registry.find.bind(registry);
    registry.getAll = () => getAll().map((entry) => normalizeDiscoveredPiModel(entry, agentDir));
    registry.getAvailable = () => getAvailable().map((entry) => normalizeDiscoveredPiModel(entry, agentDir));
    registry.find = (provider, modelId) => normalizeDiscoveredPiModel(find(provider, modelId), agentDir);
    return registry;
}
function scrubLegacyStaticAuthJsonEntriesForDiscovery(pathname) {
    if (process.env.OPENCLAW_AUTH_STORE_READONLY === "1") {
        return;
    }
    if (!node_fs_1.default.existsSync(pathname)) {
        return;
    }
    let parsed;
    try {
        parsed = JSON.parse(node_fs_1.default.readFileSync(pathname, "utf8"));
    }
    catch {
        return;
    }
    if (!(0, utils_js_1.isRecord)(parsed)) {
        return;
    }
    let changed = false;
    for (const [provider, value] of Object.entries(parsed)) {
        if (!(0, utils_js_1.isRecord)(value)) {
            continue;
        }
        if (value.type !== "api_key") {
            continue;
        }
        delete parsed[provider];
        changed = true;
    }
    if (!changed) {
        return;
    }
    if (Object.keys(parsed).length === 0) {
        node_fs_1.default.rmSync(pathname, { force: true });
        return;
    }
    node_fs_1.default.writeFileSync(pathname, `${JSON.stringify(parsed, null, 2)}\n`, "utf8");
    node_fs_1.default.chmodSync(pathname, 0o600);
}
function createAuthStorage(AuthStorageLike, path, creds) {
    const withInMemory = AuthStorageLike;
    if (typeof withInMemory.inMemory === "function") {
        return withInMemory.inMemory(creds);
    }
    const withFromStorage = AuthStorageLike;
    if (typeof withFromStorage.fromStorage === "function") {
        const backendCtor = PiCodingAgent.InMemoryAuthStorageBackend;
        const backend = typeof backendCtor === "function"
            ? new backendCtor()
            : createInMemoryAuthStorageBackend(creds);
        backend.withLock(() => ({
            result: undefined,
            next: JSON.stringify(creds, null, 2),
        }));
        return withFromStorage.fromStorage(backend);
    }
    const withFactory = AuthStorageLike;
    const withRuntimeOverride = (typeof withFactory.create === "function"
        ? withFactory.create(path)
        : new AuthStorageLike(path));
    const hasRuntimeApiKeyOverride = typeof withRuntimeOverride.setRuntimeApiKey === "function"; // pragma: allowlist secret
    if (hasRuntimeApiKeyOverride) {
        for (const [provider, credential] of Object.entries(creds)) {
            if (credential.type === "api_key") {
                withRuntimeOverride.setRuntimeApiKey(provider, credential.key);
                continue;
            }
            withRuntimeOverride.setRuntimeApiKey(provider, credential.access);
        }
    }
    return withRuntimeOverride;
}
function addEnvBackedPiCredentials(credentials, env = process.env) {
    const next = { ...credentials };
    // pi-coding-agent hides providers from its registry when auth storage lacks
    // a matching credential entry. Mirror env-backed provider auth here so
    // live/model discovery sees the same providers runtime auth can use.
    for (const provider of Object.keys((0, model_auth_env_vars_js_1.resolveProviderEnvApiKeyCandidates)({ env }))) {
        if (next[provider]) {
            continue;
        }
        const resolved = (0, model_auth_env_js_1.resolveEnvApiKey)(provider, env);
        if (!resolved?.apiKey) {
            continue;
        }
        next[provider] = {
            type: "api_key",
            key: resolved.apiKey,
        };
    }
    return next;
}
function resolvePiCredentialsForDiscovery(agentDir) {
    const store = (0, store_js_1.ensureAuthProfileStore)(agentDir, { allowKeychainPrompt: false });
    const credentials = addEnvBackedPiCredentials((0, pi_auth_credentials_js_1.resolvePiCredentialMapFromStore)(store));
    for (const provider of (0, synthetic_auth_runtime_js_1.resolveRuntimeSyntheticAuthProviderRefs)()) {
        if (credentials[provider]) {
            continue;
        }
        const resolved = (0, provider_runtime_js_1.resolveProviderSyntheticAuthWithPlugin)({
            provider,
            context: {
                config: undefined,
                provider,
                providerConfig: undefined,
            },
        });
        const apiKey = resolved?.apiKey?.trim();
        if (!apiKey) {
            continue;
        }
        credentials[provider] = {
            type: "api_key",
            key: apiKey,
        };
    }
    return credentials;
}
// Compatibility helpers for pi-coding-agent 0.50+ (discover* helpers removed).
function discoverAuthStorage(agentDir) {
    const credentials = resolvePiCredentialsForDiscovery(agentDir);
    const authPath = node_path_1.default.join(agentDir, "auth.json");
    scrubLegacyStaticAuthJsonEntriesForDiscovery(authPath);
    return createAuthStorage(PiAuthStorageClass, authPath, credentials);
}
function discoverModels(authStorage, agentDir) {
    return createOpenClawModelRegistry(authStorage, node_path_1.default.join(agentDir, "models.json"), agentDir);
}
