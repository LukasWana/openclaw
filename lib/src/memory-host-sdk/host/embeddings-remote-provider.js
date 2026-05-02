"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createRemoteEmbeddingProvider = createRemoteEmbeddingProvider;
exports.resolveRemoteEmbeddingClient = resolveRemoteEmbeddingClient;
const embeddings_remote_client_js_1 = require("./embeddings-remote-client.js");
const embeddings_remote_fetch_js_1 = require("./embeddings-remote-fetch.js");
function createRemoteEmbeddingProvider(params) {
    const { client } = params;
    const url = `${client.baseUrl.replace(/\/$/, "")}/embeddings`;
    const embed = async (input) => {
        if (input.length === 0) {
            return [];
        }
        return await (0, embeddings_remote_fetch_js_1.fetchRemoteEmbeddingVectors)({
            url,
            headers: client.headers,
            ssrfPolicy: client.ssrfPolicy,
            fetchImpl: client.fetchImpl,
            body: { model: client.model, input },
            errorPrefix: params.errorPrefix,
        });
    };
    return {
        id: params.id,
        model: client.model,
        ...(typeof params.maxInputTokens === "number" ? { maxInputTokens: params.maxInputTokens } : {}),
        embedQuery: async (text) => {
            const [vec] = await embed([text]);
            return vec ?? [];
        },
        embedBatch: embed,
    };
}
async function resolveRemoteEmbeddingClient(params) {
    const { baseUrl, headers, ssrfPolicy } = await (0, embeddings_remote_client_js_1.resolveRemoteEmbeddingBearerClient)({
        provider: params.provider,
        options: params.options,
        defaultBaseUrl: params.defaultBaseUrl,
    });
    const model = params.normalizeModel(params.options.model);
    return { baseUrl, headers, ssrfPolicy, model };
}
