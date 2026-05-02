"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.uploadBatchJsonlFile = uploadBatchJsonlFile;
const batch_utils_js_1 = require("./batch-utils.js");
const internal_js_1 = require("./internal.js");
const remote_http_js_1 = require("./remote-http.js");
async function uploadBatchJsonlFile(params) {
    const baseUrl = (0, batch_utils_js_1.normalizeBatchBaseUrl)(params.client);
    const jsonl = params.requests.map((request) => JSON.stringify(request)).join("\n");
    const form = new FormData();
    form.append("purpose", "batch");
    form.append("file", new Blob([jsonl], { type: "application/jsonl" }), `memory-embeddings.${(0, internal_js_1.hashText)(String(Date.now()))}.jsonl`);
    const filePayload = await (0, remote_http_js_1.withRemoteHttpResponse)({
        url: `${baseUrl}/files`,
        ssrfPolicy: params.client.ssrfPolicy,
        fetchImpl: params.client.fetchImpl,
        init: {
            method: "POST",
            headers: (0, batch_utils_js_1.buildBatchHeaders)(params.client, { json: false }),
            body: form,
        },
        onResponse: async (fileRes) => {
            if (!fileRes.ok) {
                const text = await fileRes.text();
                throw new Error(`${params.errorPrefix}: ${fileRes.status} ${text}`);
            }
            return (await fileRes.json());
        },
    });
    if (!filePayload.id) {
        throw new Error(`${params.errorPrefix}: missing file id`);
    }
    return filePayload.id;
}
