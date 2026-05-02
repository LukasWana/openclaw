"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.postJsonWithRetry = postJsonWithRetry;
const retry_js_1 = require("../../infra/retry.js");
const post_json_js_1 = require("./post-json.js");
async function postJsonWithRetry(params) {
    return await (0, retry_js_1.retryAsync)(async () => {
        return await (0, post_json_js_1.postJson)({
            url: params.url,
            headers: params.headers,
            ssrfPolicy: params.ssrfPolicy,
            fetchImpl: params.fetchImpl,
            body: params.body,
            errorPrefix: params.errorPrefix,
            attachStatus: true,
            parse: async (payload) => payload,
        });
    }, {
        attempts: 3,
        minDelayMs: 300,
        maxDelayMs: 2000,
        jitter: 0.2,
        shouldRetry: (err) => {
            const status = err.status;
            return status === 429 || (typeof status === "number" && status >= 500);
        },
    });
}
