"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.toModelRow = toModelRow;
const model_ref_shared_js_1 = require("../../agents/model-ref-shared.js");
const list_local_url_js_1 = require("./list.local-url.js");
function authStoreHasProviderProfile(authStore, provider) {
    return Object.values(authStore.profiles ?? {}).some((credential) => credential.provider === provider);
}
function toModelRow(params) {
    const { model, key, tags, aliases = [], availableKeys, cfg, authStore, allowProviderAvailabilityFallback = false, } = params;
    if (!model) {
        return {
            key,
            name: key,
            input: "-",
            contextWindow: null,
            local: null,
            available: null,
            tags: [...tags, "missing"],
            missing: true,
        };
    }
    const input = model.input.join("+") || "text";
    const local = (0, list_local_url_js_1.isLocalBaseUrl)(model.baseUrl);
    const modelIsAvailable = availableKeys?.has((0, model_ref_shared_js_1.modelKey)(model.provider, model.id)) ?? false;
    // Prefer model-level registry availability when present.
    // Fall back to provider-level auth heuristics only if registry availability isn't available,
    // or if the caller marks this as a synthetic/forward-compat model that won't appear in getAvailable().
    const available = availableKeys !== undefined && !allowProviderAvailabilityFallback
        ? modelIsAvailable
        : modelIsAvailable ||
            (cfg && authStore
                ? (params.hasAuthForProvider ??
                    ((input) => authStoreHasProviderProfile(input.authStore, input.provider)))({
                    provider: model.provider,
                    cfg,
                    authStore,
                })
                : false);
    const aliasTags = aliases.length > 0 ? [`alias:${aliases.join(",")}`] : [];
    const mergedTags = new Set(tags);
    if (aliasTags.length > 0) {
        for (const tag of mergedTags) {
            if (tag === "alias" || tag.startsWith("alias:")) {
                mergedTags.delete(tag);
            }
        }
        for (const tag of aliasTags) {
            mergedTags.add(tag);
        }
    }
    return {
        key,
        name: model.name || model.id,
        input,
        contextWindow: model.contextWindow ?? null,
        local,
        available,
        tags: Array.from(mergedTags),
        missing: false,
    };
}
