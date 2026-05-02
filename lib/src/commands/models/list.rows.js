"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.loadListModelRegistry = loadListModelRegistry;
exports.appendDiscoveredRows = appendDiscoveredRows;
exports.appendCatalogSupplementRows = appendCatalogSupplementRows;
exports.appendConfiguredRows = appendConfiguredRows;
const model_suppression_js_1 = require("../../agents/model-suppression.js");
const provider_id_js_1 = require("../../agents/provider-id.js");
const list_registry_js_1 = require("./list.registry.js");
const list_runtime_js_1 = require("./list.runtime.js");
const shared_js_1 = require("./shared.js");
function matchesRowFilter(filter, model) {
    if (filter.provider && (0, provider_id_js_1.normalizeProviderId)(model.provider) !== filter.provider) {
        return false;
    }
    if (filter.local && !(0, shared_js_1.isLocalBaseUrl)(model.baseUrl ?? "")) {
        return false;
    }
    return true;
}
function buildRow(params) {
    const configured = params.context.configuredByKey.get(params.key);
    return (0, list_registry_js_1.toModelRow)({
        model: params.model,
        key: params.key,
        tags: configured ? Array.from(configured.tags) : [],
        aliases: configured?.aliases ?? [],
        availableKeys: params.context.availableKeys,
        cfg: params.context.cfg,
        authStore: params.context.authStore,
        allowProviderAvailabilityFallback: params.allowProviderAvailabilityFallback ?? false,
    });
}
async function loadListModelRegistry(cfg, opts) {
    const loaded = await (0, list_registry_js_1.loadModelRegistry)(cfg, opts);
    return {
        ...loaded,
        discoveredKeys: new Set(loaded.models.map((model) => (0, shared_js_1.modelKey)(model.provider, model.id))),
    };
}
function appendDiscoveredRows(params) {
    const seenKeys = new Set();
    const sorted = [...params.models].toSorted((a, b) => {
        const providerCompare = a.provider.localeCompare(b.provider);
        if (providerCompare !== 0) {
            return providerCompare;
        }
        return a.id.localeCompare(b.id);
    });
    for (const model of sorted) {
        if ((0, model_suppression_js_1.shouldSuppressBuiltInModel)({
            provider: model.provider,
            id: model.id,
            baseUrl: model.baseUrl,
            config: params.context.cfg,
        })) {
            continue;
        }
        if (!matchesRowFilter(params.context.filter, model)) {
            continue;
        }
        const key = (0, shared_js_1.modelKey)(model.provider, model.id);
        params.rows.push(buildRow({
            model,
            key,
            context: params.context,
        }));
        seenKeys.add(key);
    }
    return seenKeys;
}
async function appendCatalogSupplementRows(params) {
    const catalog = await (0, list_runtime_js_1.loadModelCatalog)({ config: params.context.cfg });
    for (const entry of catalog) {
        if (params.context.filter.provider &&
            (0, provider_id_js_1.normalizeProviderId)(entry.provider) !== params.context.filter.provider) {
            continue;
        }
        const key = (0, shared_js_1.modelKey)(entry.provider, entry.id);
        if (params.seenKeys.has(key)) {
            continue;
        }
        const model = (0, list_runtime_js_1.resolveModelWithRegistry)({
            provider: entry.provider,
            modelId: entry.id,
            modelRegistry: params.modelRegistry,
            cfg: params.context.cfg,
        });
        if (!model || !matchesRowFilter(params.context.filter, model)) {
            continue;
        }
        if ((0, model_suppression_js_1.shouldSuppressBuiltInModel)({
            provider: model.provider,
            id: model.id,
            baseUrl: model.baseUrl,
            config: params.context.cfg,
        })) {
            continue;
        }
        params.rows.push(buildRow({
            model,
            key,
            context: params.context,
            allowProviderAvailabilityFallback: !params.context.discoveredKeys.has(key),
        }));
        params.seenKeys.add(key);
    }
}
function appendConfiguredRows(params) {
    for (const entry of params.entries) {
        if (params.context.filter.provider &&
            (0, provider_id_js_1.normalizeProviderId)(entry.ref.provider) !== params.context.filter.provider) {
            continue;
        }
        const model = (0, list_runtime_js_1.resolveModelWithRegistry)({
            provider: entry.ref.provider,
            modelId: entry.ref.model,
            modelRegistry: params.modelRegistry,
            cfg: params.context.cfg,
        });
        if (params.context.filter.local && model && !(0, shared_js_1.isLocalBaseUrl)(model.baseUrl ?? "")) {
            continue;
        }
        if (params.context.filter.local && !model) {
            continue;
        }
        if (model &&
            (0, model_suppression_js_1.shouldSuppressBuiltInModel)({
                provider: model.provider,
                id: model.id,
                baseUrl: model.baseUrl,
                config: params.context.cfg,
            })) {
            continue;
        }
        params.rows.push((0, list_registry_js_1.toModelRow)({
            model,
            key: entry.key,
            tags: Array.from(entry.tags),
            aliases: entry.aliases,
            availableKeys: params.context.availableKeys,
            cfg: params.context.cfg,
            authStore: params.context.authStore,
            allowProviderAvailabilityFallback: model
                ? !params.context.discoveredKeys.has((0, shared_js_1.modelKey)(model.provider, model.id))
                : false,
        }));
    }
}
