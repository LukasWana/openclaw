"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.enforceSourceManagedProviderSecrets = enforceSourceManagedProviderSecrets;
const types_secrets_js_1 = require("../config/types.secrets.js");
const utils_js_1 = require("../utils.js");
const model_auth_markers_js_1 = require("./model-auth-markers.js");
function normalizeSourceProviderLookup(providers) {
    if (!providers) {
        return {};
    }
    const out = {};
    for (const [key, provider] of Object.entries(providers)) {
        const normalizedKey = key.trim();
        if (!normalizedKey || !(0, utils_js_1.isRecord)(provider)) {
            continue;
        }
        out[normalizedKey] = provider;
    }
    return out;
}
function resolveSourceManagedApiKeyMarker(params) {
    const sourceApiKeyRef = (0, types_secrets_js_1.resolveSecretInputRef)({
        value: params.sourceProvider?.apiKey,
        defaults: params.sourceSecretDefaults,
    }).ref;
    if (!sourceApiKeyRef || !sourceApiKeyRef.id.trim()) {
        return undefined;
    }
    return sourceApiKeyRef.source === "env"
        ? sourceApiKeyRef.id.trim()
        : (0, model_auth_markers_js_1.resolveNonEnvSecretRefApiKeyMarker)(sourceApiKeyRef.source);
}
function resolveSourceManagedHeaderMarkers(params) {
    const sourceHeaders = (0, utils_js_1.isRecord)(params.sourceProvider?.headers)
        ? params.sourceProvider.headers
        : undefined;
    if (!sourceHeaders) {
        return {};
    }
    const markers = {};
    for (const [headerName, headerValue] of Object.entries(sourceHeaders)) {
        const sourceHeaderRef = (0, types_secrets_js_1.resolveSecretInputRef)({
            value: headerValue,
            defaults: params.sourceSecretDefaults,
        }).ref;
        if (!sourceHeaderRef || !sourceHeaderRef.id.trim()) {
            continue;
        }
        markers[headerName] =
            sourceHeaderRef.source === "env"
                ? (0, model_auth_markers_js_1.resolveEnvSecretRefHeaderValueMarker)(sourceHeaderRef.id)
                : (0, model_auth_markers_js_1.resolveNonEnvSecretRefHeaderValueMarker)(sourceHeaderRef.source);
    }
    return markers;
}
function enforceSourceManagedProviderSecrets(params) {
    const { providers } = params;
    if (!providers) {
        return providers;
    }
    const sourceProvidersByKey = normalizeSourceProviderLookup(params.sourceProviders);
    if (Object.keys(sourceProvidersByKey).length === 0) {
        return providers;
    }
    let nextProviders = null;
    for (const [providerKey, provider] of Object.entries(providers)) {
        if (!(0, utils_js_1.isRecord)(provider)) {
            continue;
        }
        const sourceProvider = sourceProvidersByKey[providerKey.trim()];
        if (!sourceProvider) {
            continue;
        }
        let nextProvider = provider;
        let providerMutated = false;
        const sourceApiKeyMarker = resolveSourceManagedApiKeyMarker({
            sourceProvider,
            sourceSecretDefaults: params.sourceSecretDefaults,
        });
        if (sourceApiKeyMarker) {
            params.secretRefManagedProviders?.add(providerKey.trim());
            if (nextProvider.apiKey !== sourceApiKeyMarker) {
                providerMutated = true;
                nextProvider = {
                    ...nextProvider,
                    apiKey: sourceApiKeyMarker,
                };
            }
        }
        const sourceHeaderMarkers = resolveSourceManagedHeaderMarkers({
            sourceProvider,
            sourceSecretDefaults: params.sourceSecretDefaults,
        });
        if (Object.keys(sourceHeaderMarkers).length > 0) {
            const currentHeaders = (0, utils_js_1.isRecord)(nextProvider.headers)
                ? nextProvider.headers
                : undefined;
            const nextHeaders = {
                ...currentHeaders,
            };
            let headersMutated = !currentHeaders;
            for (const [headerName, marker] of Object.entries(sourceHeaderMarkers)) {
                if (nextHeaders[headerName] === marker) {
                    continue;
                }
                headersMutated = true;
                nextHeaders[headerName] = marker;
            }
            if (headersMutated) {
                providerMutated = true;
                nextProvider = {
                    ...nextProvider,
                    headers: nextHeaders,
                };
            }
        }
        if (!providerMutated) {
            continue;
        }
        if (!nextProviders) {
            nextProviders = { ...providers };
        }
        nextProviders[providerKey] = nextProvider;
    }
    return nextProviders ?? providers;
}
