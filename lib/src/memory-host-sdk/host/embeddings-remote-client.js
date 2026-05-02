"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveRemoteEmbeddingBearerClient = resolveRemoteEmbeddingBearerClient;
const model_auth_js_1 = require("../../agents/model-auth.js");
const string_coerce_js_1 = require("../../shared/string-coerce.js");
const remote_http_js_1 = require("./remote-http.js");
const secret_input_js_1 = require("./secret-input.js");
async function resolveRemoteEmbeddingBearerClient(params) {
    const remote = params.options.remote;
    const remoteApiKey = (0, secret_input_js_1.resolveMemorySecretInputString)({
        value: remote?.apiKey,
        path: "agents.*.memorySearch.remote.apiKey",
    });
    const remoteBaseUrl = (0, string_coerce_js_1.normalizeOptionalString)(remote?.baseUrl);
    const providerConfig = params.options.config.models?.providers?.[params.provider];
    const apiKey = remoteApiKey
        ? remoteApiKey
        : (0, model_auth_js_1.requireApiKey)(await (0, model_auth_js_1.resolveApiKeyForProvider)({
            provider: params.provider,
            cfg: params.options.config,
            agentDir: params.options.agentDir,
        }), params.provider);
    const baseUrl = remoteBaseUrl || (0, string_coerce_js_1.normalizeOptionalString)(providerConfig?.baseUrl) || params.defaultBaseUrl;
    const headerOverrides = Object.assign({}, providerConfig?.headers, remote?.headers);
    const headers = {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
        ...headerOverrides,
    };
    return { baseUrl, headers, ssrfPolicy: (0, remote_http_js_1.buildRemoteBaseUrlPolicy)(baseUrl) };
}
