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
Object.defineProperty(exports, "__esModule", { value: true });
exports.isRecord = void 0;
exports.ensureObject = ensureObject;
exports.normalizeKnownProvider = normalizeKnownProvider;
exports.hasConfiguredSecretRef = hasConfiguredSecretRef;
exports.resolveRuntimeWebProviderSurface = resolveRuntimeWebProviderSurface;
exports.resolveRuntimeWebProviderSelection = resolveRuntimeWebProviderSelection;
const types_secrets_js_1 = require("../config/types.secrets.js");
const lazy_runtime_js_1 = require("../shared/lazy-runtime.js");
const string_coerce_js_1 = require("../shared/string-coerce.js");
const runtime_shared_js_1 = require("./runtime-shared.js");
var shared_js_1 = require("./shared.js");
Object.defineProperty(exports, "isRecord", { enumerable: true, get: function () { return shared_js_1.isRecord; } });
const shared_js_2 = require("./shared.js");
const loadResolveManifestContractOwnerPluginId = (0, lazy_runtime_js_1.createLazyRuntimeNamedExport)(() => Promise.resolve().then(() => __importStar(require("./runtime-web-tools-manifest.runtime.js"))), "resolveManifestContractOwnerPluginId");
function ensureObject(target, key) {
    const current = target[key];
    if ((0, shared_js_2.isRecord)(current)) {
        return current;
    }
    const next = {};
    target[key] = next;
    return next;
}
function normalizeKnownProvider(value, providers) {
    const normalized = (0, string_coerce_js_1.normalizeOptionalLowercaseString)(value);
    if (!normalized) {
        return undefined;
    }
    if (providers.some((provider) => provider.id === normalized)) {
        return normalized;
    }
    return undefined;
}
function hasConfiguredSecretRef(value, defaults) {
    return Boolean((0, types_secrets_js_1.resolveSecretInputRef)({
        value,
        defaults,
    }).ref);
}
async function resolveRuntimeWebProviderSurface(params) {
    let configuredBundledPluginId = params.configuredBundledPluginIdHint;
    if (!configuredBundledPluginId && params.rawProvider) {
        const resolveManifestContractOwnerPluginId = await loadResolveManifestContractOwnerPluginId();
        configuredBundledPluginId = resolveManifestContractOwnerPluginId({
            contract: params.contract,
            value: params.rawProvider,
            origin: "bundled",
            config: params.sourceConfig,
            env: { ...process.env, ...params.context.env },
        });
    }
    let allProviders = params.sortProviders(await params.resolveProviders({
        configuredBundledPluginId,
    }));
    if (params.rawProvider &&
        params.configuredBundledPluginIdHint &&
        configuredBundledPluginId &&
        !allProviders.some((provider) => provider.id === params.rawProvider)) {
        configuredBundledPluginId = undefined;
    }
    if (params.rawProvider && !configuredBundledPluginId) {
        const resolveManifestContractOwnerPluginId = await loadResolveManifestContractOwnerPluginId();
        configuredBundledPluginId = resolveManifestContractOwnerPluginId({
            contract: params.contract,
            value: params.rawProvider,
            origin: "bundled",
            config: params.sourceConfig,
            env: { ...process.env, ...params.context.env },
        });
        allProviders = params.sortProviders(await params.resolveProviders({
            configuredBundledPluginId,
        }));
    }
    const hasConfiguredSurface = Boolean(params.toolConfig) ||
        allProviders.some((provider) => {
            if (params.ignoreKeylessProvidersForConfiguredSurface &&
                provider.requiresCredential === false) {
                return false;
            }
            return (params.readConfiguredCredential({
                provider,
                config: params.sourceConfig,
                toolConfig: params.toolConfig,
            }) !== undefined);
        });
    const providers = hasConfiguredSurface || !params.emptyProvidersWhenSurfaceMissing ? allProviders : [];
    const configuredProvider = normalizeKnownProvider(params.rawProvider, params.normalizeConfiguredProviderAgainstActiveProviders ? providers : allProviders);
    if (params.rawProvider && !configuredProvider) {
        const diagnostic = {
            code: params.invalidAutoDetectCode,
            message: `${params.providerPath} is "${params.rawProvider}". Falling back to auto-detect precedence.`,
            path: params.providerPath,
        };
        params.diagnostics.push(diagnostic);
        params.metadataDiagnostics.push(diagnostic);
        (0, runtime_shared_js_1.pushWarning)(params.context, {
            code: params.invalidAutoDetectCode,
            path: params.providerPath,
            message: diagnostic.message,
        });
    }
    return {
        providers,
        configuredProvider,
        enabled: hasConfiguredSurface && (!(0, shared_js_2.isRecord)(params.toolConfig) || params.toolConfig.enabled !== false),
        hasConfiguredSurface,
    };
}
async function resolveRuntimeWebProviderSelection(params) {
    if (params.configuredProvider) {
        params.metadata.providerConfigured = params.configuredProvider;
        params.metadata.providerSource = "configured";
    }
    if (params.enabled) {
        const candidates = params.configuredProvider
            ? params.providers.filter((provider) => provider.id === params.configuredProvider)
            : params.providers;
        const unresolvedWithoutFallback = [];
        let selectedProvider;
        let selectedResolution;
        let keylessFallbackProvider;
        for (const provider of candidates) {
            if (provider.requiresCredential === false) {
                if (params.deferKeylessFallback && !params.configuredProvider) {
                    keylessFallbackProvider || (keylessFallbackProvider = provider);
                    continue;
                }
                selectedProvider = provider.id;
                selectedResolution = {
                    source: "missing",
                    secretRefConfigured: false,
                    fallbackUsedAfterRefFailure: false,
                };
                break;
            }
            const path = params.inactivePathsForProvider(provider)[0] ?? "";
            const value = params.readConfiguredCredential({
                provider,
                config: params.sourceConfig,
                toolConfig: params.toolConfig,
            });
            const resolution = await params.resolveSecretInput({
                value,
                path,
                envVars: "envVars" in provider && Array.isArray(provider.envVars) ? provider.envVars : [],
            });
            if (resolution.secretRefConfigured && resolution.fallbackUsedAfterRefFailure) {
                const diagnostic = {
                    code: params.fallbackUsedCode,
                    message: `${path} SecretRef could not be resolved; using ${resolution.fallbackEnvVar ?? "env fallback"}. ` +
                        (resolution.unresolvedRefReason ?? "").trim(),
                    path,
                };
                params.diagnostics.push(diagnostic);
                params.metadata.diagnostics.push(diagnostic);
                (0, runtime_shared_js_1.pushWarning)(params.context, {
                    code: params.fallbackUsedCode,
                    path,
                    message: diagnostic.message,
                });
            }
            if (resolution.secretRefConfigured && !resolution.value && resolution.unresolvedRefReason) {
                unresolvedWithoutFallback.push({
                    provider: provider.id,
                    path,
                    reason: resolution.unresolvedRefReason,
                });
            }
            if (params.configuredProvider) {
                selectedProvider = provider.id;
                selectedResolution = resolution;
                if (resolution.value) {
                    params.setResolvedCredential({
                        resolvedConfig: params.resolvedConfig,
                        provider,
                        value: resolution.value,
                    });
                }
                break;
            }
            if (resolution.value) {
                selectedProvider = provider.id;
                selectedResolution = resolution;
                params.setResolvedCredential({
                    resolvedConfig: params.resolvedConfig,
                    provider,
                    value: resolution.value,
                });
                break;
            }
        }
        if (!selectedProvider && keylessFallbackProvider) {
            selectedProvider = keylessFallbackProvider.id;
            selectedResolution = {
                source: "missing",
                secretRefConfigured: false,
                fallbackUsedAfterRefFailure: false,
            };
        }
        const failUnresolvedNoFallback = (unresolved) => {
            const diagnostic = {
                code: params.noFallbackCode,
                message: unresolved.reason,
                path: unresolved.path,
            };
            params.diagnostics.push(diagnostic);
            params.metadata.diagnostics.push(diagnostic);
            (0, runtime_shared_js_1.pushWarning)(params.context, {
                code: params.noFallbackCode,
                path: unresolved.path,
                message: unresolved.reason,
            });
            throw new Error(`[${params.noFallbackCode}] ${unresolved.reason}`);
        };
        if (params.configuredProvider) {
            const unresolved = unresolvedWithoutFallback[0];
            if (unresolved) {
                failUnresolvedNoFallback(unresolved);
            }
        }
        else {
            if (!selectedProvider && unresolvedWithoutFallback.length > 0) {
                failUnresolvedNoFallback(unresolvedWithoutFallback[0]);
            }
            if (selectedProvider) {
                const selectedProviderEntry = params.providers.find((entry) => entry.id === selectedProvider);
                const selectedDetails = selectedProviderEntry?.requiresCredential === false
                    ? `${params.scopePath} auto-detected keyless provider "${selectedProvider}" as the default fallback.`
                    : `${params.scopePath} auto-detected provider "${selectedProvider}" from available credentials.`;
                const diagnostic = {
                    code: params.autoDetectSelectedCode,
                    message: selectedDetails,
                    path: `${params.scopePath}.provider`,
                };
                params.diagnostics.push(diagnostic);
                params.metadata.diagnostics.push(diagnostic);
            }
        }
        if (selectedProvider) {
            params.metadata.selectedProvider = selectedProvider;
            params.metadata.selectedProviderKeySource = selectedResolution?.source;
            if (!params.configuredProvider) {
                params.metadata.providerSource = "auto-detect";
            }
            const provider = params.providers.find((entry) => entry.id === selectedProvider);
            if (provider && params.mergeRuntimeMetadata) {
                await params.mergeRuntimeMetadata({
                    provider,
                    metadata: params.metadata,
                    toolConfig: params.toolConfig,
                    selectedResolution,
                });
            }
        }
    }
    if (params.enabled && !params.configuredProvider && params.metadata.selectedProvider) {
        for (const provider of params.providers) {
            if (provider.id === params.metadata.selectedProvider) {
                continue;
            }
            const value = params.readConfiguredCredential({
                provider,
                config: params.sourceConfig,
                toolConfig: params.toolConfig,
            });
            if (!params.hasConfiguredSecretRef(value, params.defaults)) {
                continue;
            }
            for (const path of params.inactivePathsForProvider(provider)) {
                (0, runtime_shared_js_1.pushInactiveSurfaceWarning)({
                    context: params.context,
                    path,
                    details: `${params.scopePath} auto-detected provider is "${params.metadata.selectedProvider}".`,
                });
            }
        }
    }
    else if (params.toolConfig && !params.enabled) {
        for (const provider of params.providers) {
            const value = params.readConfiguredCredential({
                provider,
                config: params.sourceConfig,
                toolConfig: params.toolConfig,
            });
            if (!params.hasConfiguredSecretRef(value, params.defaults)) {
                continue;
            }
            for (const path of params.inactivePathsForProvider(provider)) {
                (0, runtime_shared_js_1.pushInactiveSurfaceWarning)({
                    context: params.context,
                    path,
                    details: `${params.scopePath} is disabled.`,
                });
            }
        }
    }
    if (params.enabled && params.toolConfig && params.configuredProvider) {
        for (const provider of params.providers) {
            if (provider.id === params.configuredProvider) {
                continue;
            }
            const value = params.readConfiguredCredential({
                provider,
                config: params.sourceConfig,
                toolConfig: params.toolConfig,
            });
            if (!params.hasConfiguredSecretRef(value, params.defaults)) {
                continue;
            }
            for (const path of params.inactivePathsForProvider(provider)) {
                (0, runtime_shared_js_1.pushInactiveSurfaceWarning)({
                    context: params.context,
                    path,
                    details: `${params.scopePath}.provider is "${params.configuredProvider}".`,
                });
            }
        }
    }
}
