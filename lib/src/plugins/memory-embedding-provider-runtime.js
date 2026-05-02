"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.listRegisteredMemoryEmbeddingProviders = void 0;
exports.listRegisteredMemoryEmbeddingProviderAdapters = listRegisteredMemoryEmbeddingProviderAdapters;
exports.listMemoryEmbeddingProviders = listMemoryEmbeddingProviders;
exports.getMemoryEmbeddingProvider = getMemoryEmbeddingProvider;
const capability_provider_runtime_js_1 = require("./capability-provider-runtime.js");
const memory_embedding_providers_js_1 = require("./memory-embedding-providers.js");
Object.defineProperty(exports, "listRegisteredMemoryEmbeddingProviders", { enumerable: true, get: function () { return memory_embedding_providers_js_1.listRegisteredMemoryEmbeddingProviders; } });
function listRegisteredMemoryEmbeddingProviderAdapters() {
    return (0, memory_embedding_providers_js_1.listRegisteredMemoryEmbeddingProviders)().map((entry) => entry.adapter);
}
function listMemoryEmbeddingProviders(cfg) {
    const registered = listRegisteredMemoryEmbeddingProviderAdapters();
    const merged = new Map(registered.map((adapter) => [adapter.id, adapter]));
    for (const adapter of (0, capability_provider_runtime_js_1.resolvePluginCapabilityProviders)({
        key: "memoryEmbeddingProviders",
        cfg,
    })) {
        if (!merged.has(adapter.id)) {
            merged.set(adapter.id, adapter);
        }
    }
    return [...merged.values()];
}
function getMemoryEmbeddingProvider(id, cfg) {
    const registered = (0, memory_embedding_providers_js_1.getRegisteredMemoryEmbeddingProvider)(id);
    if (registered) {
        return registered.adapter;
    }
    return (0, capability_provider_runtime_js_1.resolvePluginCapabilityProvider)({
        key: "memoryEmbeddingProviders",
        providerId: id,
        cfg,
    });
}
