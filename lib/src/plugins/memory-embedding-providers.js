"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports._resetMemoryEmbeddingProviders = void 0;
exports.registerMemoryEmbeddingProvider = registerMemoryEmbeddingProvider;
exports.getRegisteredMemoryEmbeddingProvider = getRegisteredMemoryEmbeddingProvider;
exports.getMemoryEmbeddingProvider = getMemoryEmbeddingProvider;
exports.listRegisteredMemoryEmbeddingProviders = listRegisteredMemoryEmbeddingProviders;
exports.listMemoryEmbeddingProviders = listMemoryEmbeddingProviders;
exports.restoreMemoryEmbeddingProviders = restoreMemoryEmbeddingProviders;
exports.restoreRegisteredMemoryEmbeddingProviders = restoreRegisteredMemoryEmbeddingProviders;
exports.clearMemoryEmbeddingProviders = clearMemoryEmbeddingProviders;
const MEMORY_EMBEDDING_PROVIDERS_KEY = Symbol.for("openclaw.memoryEmbeddingProviders");
function getMemoryEmbeddingProviders() {
    const globalStore = globalThis;
    const existing = globalStore[MEMORY_EMBEDDING_PROVIDERS_KEY];
    if (existing instanceof Map) {
        return existing;
    }
    const created = new Map();
    globalStore[MEMORY_EMBEDDING_PROVIDERS_KEY] = created;
    return created;
}
function registerMemoryEmbeddingProvider(adapter, options) {
    getMemoryEmbeddingProviders().set(adapter.id, {
        adapter,
        ownerPluginId: options?.ownerPluginId,
    });
}
function getRegisteredMemoryEmbeddingProvider(id) {
    return getMemoryEmbeddingProviders().get(id);
}
function getMemoryEmbeddingProvider(id) {
    return getMemoryEmbeddingProviders().get(id)?.adapter;
}
function listRegisteredMemoryEmbeddingProviders() {
    return Array.from(getMemoryEmbeddingProviders().values());
}
function listMemoryEmbeddingProviders() {
    return listRegisteredMemoryEmbeddingProviders().map((entry) => entry.adapter);
}
function restoreMemoryEmbeddingProviders(adapters) {
    getMemoryEmbeddingProviders().clear();
    for (const adapter of adapters) {
        registerMemoryEmbeddingProvider(adapter);
    }
}
function restoreRegisteredMemoryEmbeddingProviders(entries) {
    getMemoryEmbeddingProviders().clear();
    for (const entry of entries) {
        registerMemoryEmbeddingProvider(entry.adapter, {
            ownerPluginId: entry.ownerPluginId,
        });
    }
}
function clearMemoryEmbeddingProviders() {
    getMemoryEmbeddingProviders().clear();
}
exports._resetMemoryEmbeddingProviders = clearMemoryEmbeddingProviders;
