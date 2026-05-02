"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.__testing = void 0;
exports.resolveBundledChannelThreadBindingDefaultPlacement = resolveBundledChannelThreadBindingDefaultPlacement;
exports.resolveBundledChannelThreadBindingInboundConversation = resolveBundledChannelThreadBindingInboundConversation;
const public_surface_loader_js_1 = require("../../plugins/public-surface-loader.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const THREAD_BINDING_API_ARTIFACT_BASENAME = "thread-binding-api.js";
const MISSING_PUBLIC_SURFACE_PREFIX = "Unable to resolve bundled plugin public surface ";
const threadBindingApiCache = new Map();
function loadBundledChannelThreadBindingApi(channelId) {
    const cacheKey = channelId.trim();
    if (threadBindingApiCache.has(cacheKey)) {
        return threadBindingApiCache.get(cacheKey);
    }
    try {
        const loaded = (0, public_surface_loader_js_1.loadBundledPluginPublicArtifactModuleSync)({
            dirName: cacheKey,
            artifactBasename: THREAD_BINDING_API_ARTIFACT_BASENAME,
        });
        threadBindingApiCache.set(cacheKey, loaded);
        return loaded;
    }
    catch (error) {
        if (error instanceof Error && error.message.startsWith(MISSING_PUBLIC_SURFACE_PREFIX)) {
            threadBindingApiCache.set(cacheKey, undefined);
            return undefined;
        }
        throw error;
    }
}
function normalizeThreadBindingPlacement(value) {
    const normalized = (0, string_coerce_js_1.normalizeOptionalString)(typeof value === "string" ? value : undefined);
    return normalized === "current" || normalized === "child" ? normalized : undefined;
}
function resolveBundledChannelThreadBindingDefaultPlacement(channelId) {
    return normalizeThreadBindingPlacement(loadBundledChannelThreadBindingApi(channelId)?.defaultTopLevelPlacement);
}
function resolveBundledChannelThreadBindingInboundConversation(params) {
    const api = loadBundledChannelThreadBindingApi(params.channelId);
    if (typeof api?.resolveInboundConversation !== "function") {
        return undefined;
    }
    return api.resolveInboundConversation({
        from: params.from,
        to: params.to,
        conversationId: params.conversationId,
        threadId: params.threadId,
        isGroup: params.isGroup,
    });
}
exports.__testing = {
    clearThreadBindingApiCache: () => threadBindingApiCache.clear(),
};
