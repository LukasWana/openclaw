"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveApiKeyForProvider = exports.getApiKeyForModel = void 0;
exports.getRuntimeAuthForModel = getRuntimeAuthForModel;
const model_auth_js_1 = require("../../agents/model-auth.js");
Object.defineProperty(exports, "getApiKeyForModel", { enumerable: true, get: function () { return model_auth_js_1.getApiKeyForModel; } });
Object.defineProperty(exports, "resolveApiKeyForProvider", { enumerable: true, get: function () { return model_auth_js_1.resolveApiKeyForProvider; } });
const provider_runtime_runtime_js_1 = require("../provider-runtime.runtime.js");
/**
 * Resolve request-ready auth for a runtime model, applying any provider-owned
 * `prepareRuntimeAuth` exchange on top of the standard credential lookup.
 */
async function getRuntimeAuthForModel(params) {
    const resolvedAuth = await (0, model_auth_js_1.getApiKeyForModel)({
        model: params.model,
        cfg: params.cfg,
    });
    if (!resolvedAuth.apiKey || resolvedAuth.mode === "aws-sdk") {
        return resolvedAuth;
    }
    const preparedAuth = await (0, provider_runtime_runtime_js_1.prepareProviderRuntimeAuth)({
        provider: params.model.provider,
        config: params.cfg,
        workspaceDir: params.workspaceDir,
        env: process.env,
        context: {
            config: params.cfg,
            workspaceDir: params.workspaceDir,
            env: process.env,
            provider: params.model.provider,
            modelId: params.model.id,
            model: params.model,
            apiKey: resolvedAuth.apiKey,
            authMode: resolvedAuth.mode,
            profileId: resolvedAuth.profileId,
        },
    });
    if (!preparedAuth) {
        return resolvedAuth;
    }
    return {
        ...resolvedAuth,
        ...preparedAuth,
        apiKey: preparedAuth.apiKey ?? resolvedAuth.apiKey,
    };
}
