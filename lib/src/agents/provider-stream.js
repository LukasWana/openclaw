"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.registerProviderStreamForModel = registerProviderStreamForModel;
const provider_runtime_js_1 = require("../plugins/provider-runtime.js");
const custom_api_registry_js_1 = require("./custom-api-registry.js");
const provider_transport_stream_js_1 = require("./provider-transport-stream.js");
function registerProviderStreamForModel(params) {
    const streamFn = (0, provider_runtime_js_1.resolveProviderStreamFn)({
        provider: params.model.provider,
        config: params.cfg,
        workspaceDir: params.workspaceDir,
        env: params.env,
        context: {
            config: params.cfg,
            agentDir: params.agentDir,
            workspaceDir: params.workspaceDir,
            provider: params.model.provider,
            modelId: params.model.id,
            model: params.model,
        },
    }) ?? (0, provider_transport_stream_js_1.createTransportAwareStreamFnForModel)(params.model);
    if (!streamFn) {
        return undefined;
    }
    (0, custom_api_registry_js_1.ensureCustomApiRegistered)(params.model.api, streamFn);
    return streamFn;
}
