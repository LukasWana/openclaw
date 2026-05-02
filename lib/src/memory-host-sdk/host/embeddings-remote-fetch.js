"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.fetchRemoteEmbeddingVectors = fetchRemoteEmbeddingVectors;
const post_json_js_1 = require("./post-json.js");
async function fetchRemoteEmbeddingVectors(params) {
    return await (0, post_json_js_1.postJson)({
        url: params.url,
        headers: params.headers,
        ssrfPolicy: params.ssrfPolicy,
        fetchImpl: params.fetchImpl,
        body: params.body,
        errorPrefix: params.errorPrefix,
        parse: (payload) => {
            const typedPayload = payload;
            const data = typedPayload.data ?? [];
            return data.map((entry) => entry.embedding ?? []);
        },
    });
}
