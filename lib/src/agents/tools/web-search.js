"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.__testing = void 0;
exports.createWebSearchTool = createWebSearchTool;
const manifest_registry_js_1 = require("../../plugins/manifest-registry.js");
const runtime_js_1 = require("../../web-search/runtime.js");
const common_js_1 = require("./common.js");
const web_search_provider_common_js_1 = require("./web-search-provider-common.js");
function createWebSearchTool(options) {
    const runtimeProviderId = options?.runtimeWebSearch?.selectedProvider ?? options?.runtimeWebSearch?.providerConfigured;
    const preferRuntimeProviders = Boolean(runtimeProviderId) &&
        !(0, manifest_registry_js_1.resolveManifestContractOwnerPluginId)({
            contract: "webSearchProviders",
            value: runtimeProviderId,
            origin: "bundled",
            config: options?.config,
        });
    const resolved = (0, runtime_js_1.resolveWebSearchDefinition)({
        ...options,
        preferRuntimeProviders,
    });
    if (!resolved) {
        return null;
    }
    return {
        label: "Web Search",
        name: "web_search",
        description: resolved.definition.description,
        parameters: resolved.definition.parameters,
        execute: async (_toolCallId, args) => {
            const result = await (0, runtime_js_1.runWebSearch)({
                config: options?.config,
                sandboxed: options?.sandboxed,
                runtimeWebSearch: options?.runtimeWebSearch,
                preferRuntimeProviders,
                args,
            });
            return (0, common_js_1.jsonResult)({
                ...result.result,
                provider: result.provider,
            });
        },
    };
}
exports.__testing = {
    SEARCH_CACHE: web_search_provider_common_js_1.SEARCH_CACHE,
    resolveSearchProvider: (search) => (0, runtime_js_1.resolveWebSearchProviderId)({ search }),
};
